import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { encode as base64Encode, decode as base64Decode } from "https://deno.land/std@0.168.0/encoding/base64.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// What an alert opens when it is pressed.
interface About {
  eventId?: string;
  tripId?: string;
  // The joining form. The phone app opens at Home, where the way in is.
  joining?: boolean;
}
const aboutData = (about: About): Record<string, string> => ({
  eventId: about.eventId ?? '',
  // The website's alerts open the url they carry.
  ...(about.tripId ? { tripId: about.tripId, url: `/trips/${about.tripId}` } : {}),
  ...(about.joining ? { url: '/joining' } : {}),
});

type TripAlert = 'shared' | 'changed' | 'cancelled' | 'reminder';
const tripWords: Record<TripAlert, (name: string) => { title: string; body: string }> = {
  shared: (name) => ({ title: `Trip: ${name}`, body: 'The plan is ready. Please reply for your player.' }),
  changed: (name) => ({ title: `Trip changed: ${name}`, body: 'Open it to see the latest plan.' }),
  cancelled: (name) => ({ title: `Trip cancelled: ${name}`, body: 'Open it for details.' }),
  reminder: (name) => ({ title: `Reply needed: ${name}`, body: "We don't have your player's reply yet." }),
};

interface NotificationPayload {
  // A trip's alert. Its words and who gets it are decided here, never by the caller.
  tripId?: string;
  tripAlert?: TripAlert;
  // A squad whose families are asked to finish the joining form. Who is told, and the words, are decided here too.
  joiningTeamId?: string;
  eventId?: string;
  title: string;
  body: string;
  userIds?: string[];
  // The alert asks for a reply to its event: the phone app shows "Going" and "Can't make it" on it.
  askReply?: boolean;
  // A reminder of an event soon to start. The phone app sets its own, so it is left out.
  reminder?: boolean;
}

// Who may alert a team's people: those who run the team, or its club. The same roles as STAFF_TEAM_ROLES in src/lib/phone-rules.ts.
const TEAM_STAFF_ROLES = ['team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff', 'admin'];
const CLUB_RUNNER_ROLES = ['club_admin', 'club_chair'];

async function mayAlertTeam(supabase: any, callerId: string, teamId: string): Promise<boolean> {
  const [profile, memberships, team] = await Promise.all([
    supabase.from('profiles').select('roles').eq('id', callerId).maybeSingle(),
    supabase.from('user_teams').select('role').eq('user_id', callerId).eq('team_id', teamId),
    supabase.from('teams').select('club_id').eq('id', teamId).maybeSingle(),
  ]);
  if ((profile.data?.roles ?? []).includes('global_admin')) return true;
  if ((memberships.data ?? []).some((row: any) => TEAM_STAFF_ROLES.includes(row.role))) return true;
  if (!team.data?.club_id) return false;
  const club = await supabase.from('user_clubs').select('role').eq('user_id', callerId).eq('club_id', team.data.club_id);
  return (club.data ?? []).some((row: any) => CLUB_RUNNER_ROLES.includes(row.role));
}

// Of these accounts, the ones that belong to the team: its members, its players' families and its staff.
// Invitations are not proof, because whoever makes an event writes them.
async function onlyTeamPeople(supabase: any, teamId: string, userIds: string[]): Promise<string[]> {
  const [members, players, staff, guests] = await Promise.all([
    supabase.from('user_teams').select('user_id').eq('team_id', teamId).in('user_id', userIds),
    supabase.from('user_players').select('user_id, players!inner(team_id)').eq('players.team_id', teamId).in('user_id', userIds),
    supabase.from('user_staff').select('user_id, team_staff!inner(team_id)').eq('team_staff.team_id', teamId).in('user_id', userIds),
    // Families of players called up from another squad of the same academy, once their own coach has agreed.
    supabase.from('player_call_ups').select('player_id').eq('team_id', teamId).eq('status', 'agreed').limit(1000),
  ]);
  for (const found of [members, players, staff, guests]) if (found.error) throw new Error(`Could not check the team: ${found.error.message}`);
  const called = [...new Set(guests.data.map((row: any) => row.player_id))];
  const families = called.length > 0 ? await supabase.from('user_players').select('user_id').in('player_id', called).in('user_id', userIds) : { data: [], error: null };
  if (families.error) throw new Error(`Could not check the team: ${families.error.message}`);
  const known = new Set([...members.data, ...players.data, ...staff.data, ...families.data].map((row: any) => row.user_id));
  return [...new Set(userIds)].filter((id) => known.has(id));
}

interface WebPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

// Bytes backed by a plain ArrayBuffer, which is what Web Crypto and fetch accept.
type Bytes = Uint8Array<ArrayBuffer>;

// Base64URL encoding/decoding utilities
function base64UrlEncode(data: Bytes): string {
  return base64Encode(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(str: string): Bytes {
  // Add padding if needed
  let padded = str.replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4) {
    padded += '=';
  }
  return new Uint8Array(base64Decode(padded));
}

// Convert string to Uint8Array
function stringToUint8Array(str: string): Bytes {
  return new Uint8Array(new TextEncoder().encode(str));
}

// Concatenate Uint8Arrays
function concatUint8Arrays(...arrays: Bytes[]): Bytes {
  const totalLength = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const arr of arrays) {
    result.set(arr, offset);
    offset += arr.length;
  }
  return result;
}

// Create VAPID JWT token - RFC 8291 compliant
async function createVapidJwt(
  audience: string,
  subject: string,
  vapidPrivateKey: string,
  vapidPublicKey: string
): Promise<string> {
  const header = { typ: 'JWT', alg: 'ES256' };
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    aud: audience,
    exp: now + 12 * 60 * 60, // 12 hours
    sub: subject
  };

  const headerB64 = base64UrlEncode(stringToUint8Array(JSON.stringify(header)));
  const payloadB64 = base64UrlEncode(stringToUint8Array(JSON.stringify(payload)));
  const unsignedToken = `${headerB64}.${payloadB64}`;

  // Get public key bytes to extract x, y coordinates
  const publicKeyBytes = base64UrlDecode(vapidPublicKey);
  
  // Import the private key for signing
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      d: vapidPrivateKey,
      x: base64UrlEncode(publicKeyBytes.slice(1, 33)),
      y: base64UrlEncode(publicKeyBytes.slice(33, 65)),
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  // Sign the token
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    stringToUint8Array(unsignedToken)
  );

  const signatureB64 = base64UrlEncode(new Uint8Array(signature));
  
  console.log('[Push] VAPID JWT created successfully');
  return `${unsignedToken}.${signatureB64}`;
}

// RFC 5869 HKDF - Extract then Expand (critical for iOS compatibility)
async function hkdf(
  salt: Bytes,
  ikm: Bytes,
  info: Bytes,
  length: number
): Promise<Bytes> {
  // Step 1: Extract - PRK = HMAC(salt, IKM)
  const saltKeyBytes = salt.length > 0 ? salt : new Uint8Array(32);
  const saltKey = await crypto.subtle.importKey(
    'raw',
    saltKeyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const prk = new Uint8Array(
    await crypto.subtle.sign('HMAC', saltKey, ikm)
  );

  // Step 2: Expand - OKM = T(1) || T(2) || ...
  const prkKey = await crypto.subtle.importKey(
    'raw',
    prk,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const hashLen = 32;
  const n = Math.ceil(length / hashLen);
  let t = new Uint8Array(0);
  const okm = new Uint8Array(n * hashLen);

  for (let i = 0; i < n; i++) {
    const input = new Uint8Array(t.length + info.length + 1);
    input.set(t, 0);
    input.set(info, t.length);
    input[input.length - 1] = i + 1;

    t = new Uint8Array(await crypto.subtle.sign('HMAC', prkKey, input));
    okm.set(t, i * hashLen);
  }

  return okm.slice(0, length);
}

// RFC 8291 compliant encryption for Web Push
async function encryptPayload(
  payload: string,
  p256dhBase64: string,
  authBase64: string
): Promise<{ encrypted: Bytes; salt: Bytes; localPublicKey: Bytes }> {
  // Decode subscriber's public key and auth secret
  const subscriberPublicKeyBytes = base64UrlDecode(p256dhBase64);
  const authSecret = base64UrlDecode(authBase64);

  // Generate local (server) key pair for ECDH
  const localKeyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );

  // Export local public key in uncompressed format (65 bytes)
  const localPublicKeyRaw = await crypto.subtle.exportKey('raw', localKeyPair.publicKey);
  const localPublicKey = new Uint8Array(localPublicKeyRaw);

  // Import subscriber's public key
  const subscriberPublicKey = await crypto.subtle.importKey(
    'raw',
    subscriberPublicKeyBytes,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  // Derive shared secret using ECDH
  const sharedSecretBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: subscriberPublicKey },
    localKeyPair.privateKey,
    256
  );
  const sharedSecret = new Uint8Array(sharedSecretBits);

  // Generate random salt (16 bytes)
  const salt = crypto.getRandomValues(new Uint8Array(16));

  // RFC 8291: IKM derivation
  // key_info = "WebPush: info" || 0x00 || ua_public || as_public
  const webPushInfo = stringToUint8Array('WebPush: info\0');
  const keyInfo = concatUint8Arrays(
    webPushInfo,
    subscriberPublicKeyBytes,
    localPublicKey
  );

  // Derive IKM using auth secret as salt
  const ikm = await hkdf(authSecret, sharedSecret, keyInfo, 32);

  // RFC 8291: CEK and nonce derivation (simple info, NO context for aes128gcm)
  const cekInfo = stringToUint8Array('Content-Encoding: aes128gcm\0');
  const contentEncryptionKey = await hkdf(salt, ikm, cekInfo, 16);

  const nonceInfo = stringToUint8Array('Content-Encoding: nonce\0');
  const nonce = await hkdf(salt, ikm, nonceInfo, 12);

  // Pad the payload: payload || 0x02 (delimiter)
  const payloadBytes = stringToUint8Array(payload);
  const paddedPayload = concatUint8Arrays(payloadBytes, new Uint8Array([2]));

  // Import CEK for AES-GCM
  const aesKey = await crypto.subtle.importKey(
    'raw',
    contentEncryptionKey,
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );

  // Encrypt with AES-128-GCM
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce },
    aesKey,
    paddedPayload
  );

  return {
    encrypted: new Uint8Array(ciphertext),
    salt,
    localPublicKey
  };
}

// Build aes128gcm encrypted body (RFC 8188)
function buildEncryptedBody(
  encrypted: Bytes,
  salt: Bytes,
  localPublicKey: Bytes
): Bytes {
  // aes128gcm format:
  // salt (16 bytes) || rs (4 bytes, record size) || idlen (1 byte) || keyid (idlen bytes) || encrypted data
  const recordSize = 4096;
  const result = new Uint8Array(16 + 4 + 1 + localPublicKey.length + encrypted.length);
  let offset = 0;

  // Salt (16 bytes)
  result.set(salt, offset);
  offset += 16;

  // Record size (4 bytes, big-endian)
  result[offset++] = (recordSize >>> 24) & 0xff;
  result[offset++] = (recordSize >>> 16) & 0xff;
  result[offset++] = (recordSize >>> 8) & 0xff;
  result[offset++] = recordSize & 0xff;

  // Key ID length (1 byte) + Key ID (server public key)
  result[offset++] = localPublicKey.length;
  result.set(localPublicKey, offset);
  offset += localPublicKey.length;

  // Encrypted data
  result.set(encrypted, offset);

  return result;
}

// Import APNs .p8 EC private key (PKCS#8 PEM)
async function importAPNsKey(pemKey: string): Promise<CryptoKey> {
  const pem = pemKey
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binaryDer = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  return await crypto.subtle.importKey(
    'pkcs8',
    binaryDer.buffer,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
}

// APNs JWT valid for 1 hour (Apple max is 1 hour)
async function createAPNsJwt(teamId: string, keyId: string, privateKey: CryptoKey): Promise<string> {
  const header = base64UrlEncode(stringToUint8Array(JSON.stringify({ alg: 'ES256', kid: keyId })));
  const payload = base64UrlEncode(stringToUint8Array(JSON.stringify({ iss: teamId, iat: Math.floor(Date.now() / 1000) })));
  const unsigned = `${header}.${payload}`;
  const signatureBytes = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    stringToUint8Array(unsigned)
  );
  return `${unsigned}.${base64UrlEncode(new Uint8Array(signatureBytes))}`;
}

// Send APNs notification directly via HTTP/2 (no FCM relay)
async function sendAPNsOnce(
  deviceToken: string,
  title: string,
  body: string,
  about: About,
  apnsKeyId: string,
  apnsTeamId: string,
  apnsAuthKey: string,
  apnsBundleId: string,
  sandbox: boolean,
  askReply = false
): Promise<{ success: boolean; error?: string; statusCode?: number }> {
  try {
    const privateKey = await importAPNsKey(apnsAuthKey);
    const jwt = await createAPNsJwt(apnsTeamId, apnsKeyId, privateKey);
    const host = sandbox ? 'api.sandbox.push.apple.com' : 'api.push.apple.com';
    const url = `https://${host}/3/device/${deviceToken}`;
    const apnsPayload = JSON.stringify({
      aps: { alert: { title, body }, sound: 'default', badge: 1, ...(askReply ? { category: 'reply' } : {}) },
      ...aboutData(about),
      // The iPhone app is only handed what is under "body", so a tap can open the event.
      body: aboutData(about)
    });
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `bearer ${jwt}`,
        'apns-topic': apnsBundleId,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'Content-Type': 'application/json'
      },
      body: apnsPayload
    });
    const statusCode = response.status;
    if (statusCode === 200) {
      console.log('[APNs] Sent successfully to token:', deviceToken.substring(0, 10) + '...');
      return { success: true, statusCode };
    } else {
      const errorText = await response.text();
      console.error('[APNs] Error:', statusCode, errorText);
      return { success: false, error: `APNs ${statusCode}: ${errorText}`, statusCode };
    }
  } catch (error) {
    console.error('[APNs] Exception:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

// A phone build made for testing registers with Apple's sandbox, a store build with production. The token
// does not say which, so a token the configured service does not know is tried once on the other.
async function sendAPNsNotification(
  deviceToken: string,
  title: string,
  body: string,
  about: About,
  apnsKeyId: string,
  apnsTeamId: string,
  apnsAuthKey: string,
  apnsBundleId: string,
  sandbox: boolean,
  askReply = false
): Promise<{ success: boolean; error?: string; statusCode?: number }> {
  const first = await sendAPNsOnce(deviceToken, title, body, about, apnsKeyId, apnsTeamId, apnsAuthKey, apnsBundleId, sandbox, askReply);
  if (first.success || first.statusCode !== 400 || !(first.error ?? '').includes('BadDeviceToken')) return first;
  return await sendAPNsOnce(deviceToken, title, body, about, apnsKeyId, apnsTeamId, apnsAuthKey, apnsBundleId, !sandbox, askReply);
}

// Google's current sending service (HTTP v1), used when FIREBASE_SERVICE_ACCOUNT holds a service account JSON.
let fcmAccess: { token: string; expires: number } | null = null;

async function fcmAccessToken(account: { client_email: string; private_key: string }): Promise<string> {
  if (fcmAccess && fcmAccess.expires > Date.now() + 60_000) return fcmAccess.token;
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(stringToUint8Array(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = base64UrlEncode(stringToUint8Array(JSON.stringify({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  })));
  const pem = account.private_key.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
  const key = await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(atob(pem), c => c.charCodeAt(0)).buffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, stringToUint8Array(`${header}.${claims}`));
  const assertion = `${header}.${claims}.${base64UrlEncode(new Uint8Array(signature))}`;
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${assertion}`
  });
  if (!response.ok) throw new Error(`Google token ${response.status}: ${await response.text()}`);
  const data = await response.json();
  fcmAccess = { token: data.access_token, expires: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return fcmAccess.token;
}

async function sendFCMv1(
  pushToken: string,
  title: string,
  body: string,
  about: About,
  serviceAccountJson: string,
  phone: { app: boolean; askReply?: boolean }
): Promise<{ success: boolean; error?: string }> {
  try {
    const account = JSON.parse(serviceAccountJson);
    const accessToken = await fcmAccessToken(account);
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          token: pushToken,
          // The phone app draws the alert itself, which is what puts the reply buttons on it; Android would draw one
          // sent as a "notification" without them.
          ...(phone.app
            ? {
                data: {
                  title,
                  message: body,
                  body: JSON.stringify(aboutData(about)),
                  channelId: phone.askReply ? 'reply' : 'fixture',
                  ...(phone.askReply ? { categoryId: 'reply' } : {})
                }
              }
            : { notification: { title, body }, data: { ...aboutData(about), type: 'availability_request' } }),
          android: { priority: 'high' }
        }
      })
    });
    if (!response.ok) {
      const errorText = await response.text();
      console.error('FCM v1 error:', response.status, errorText);
      return { success: false, error: `FCM ${response.status}: ${errorText}` };
    }
    return { success: true };
  } catch (error) {
    console.error('FCM v1 exception:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

// Send FCM notification
async function sendFCMNotification(
  pushToken: string, 
  title: string, 
  body: string, 
  about: About,
  fcmServerKey: string,
  phone: { app: boolean; askReply?: boolean } = { app: false }
): Promise<{ success: boolean; error?: string }> {
  const serviceAccount = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
  if (serviceAccount) return await sendFCMv1(pushToken, title, body, about, serviceAccount, phone);
  try {
    const payload = {
      to: pushToken,
      notification: {
        title: title,
        body: body
      },
      data: {
        ...aboutData(about),
        type: 'availability_request'
      }
    };

    const response = await fetch('https://fcm.googleapis.com/fcm/send', {
      method: 'POST',
      headers: {
        'Authorization': `key=${fcmServerKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('FCM error:', response.status, errorText);
      return { success: false, error: `FCM ${response.status}: ${errorText}` };
    }

    return { success: true };
  } catch (error) {
    console.error('FCM exception:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

// Send Web Push notification with RFC 8291 compliant encryption
async function sendWebPushNotification(
  subscription: WebPushSubscription,
  title: string,
  body: string,
  about: About,
  vapidPrivateKey: string,
  vapidPublicKey: string
): Promise<{ success: boolean; error?: string; statusCode?: number }> {
  try {
    console.log('[Push] Sending Web Push to:', subscription.endpoint);
    
    const payload = JSON.stringify({
      title: title,
      body: body,
      icon: '/pwa-icons/icon-192x192.png',
      badge: '/pwa-icons/badge-72x72.png',
      data: {
        ...aboutData(about),
        type: 'availability_request'
      }
    });

    // Encrypt the payload using RFC 8291 compliant encryption
    const { encrypted, salt, localPublicKey } = await encryptPayload(
      payload,
      subscription.keys.p256dh,
      subscription.keys.auth
    );
    
    const encryptedBody = buildEncryptedBody(encrypted, salt, localPublicKey);
    console.log('[Push] Encrypted body size:', encryptedBody.length);

    // Create VAPID JWT
    const audience = new URL(subscription.endpoint).origin;
    const subject = 'mailto:admin@puma-ai.com';
    
    let jwt: string;
    try {
      jwt = await createVapidJwt(audience, subject, vapidPrivateKey, vapidPublicKey);
      console.log('[Push] VAPID JWT created successfully');
    } catch (jwtError) {
      console.error('[Push] VAPID JWT creation failed:', jwtError);
      return { success: false, error: `JWT creation failed: ${jwtError}` };
    }

    // Convert to ArrayBuffer properly for fetch body
    const bodyBuffer = encryptedBody.buffer.slice(
      encryptedBody.byteOffset,
      encryptedBody.byteOffset + encryptedBody.byteLength
    );

    // Prepare headers
    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      'Content-Length': encryptedBody.length.toString(),
      'TTL': '86400',
      'Authorization': `vapid t=${jwt}, k=${vapidPublicKey}`,
    };

    console.log('[Push] Sending to push service...');

    const response = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: headers,
      body: bodyBuffer
    });

    const statusCode = response.status;
    console.log('[Push] Push service response:', statusCode);

    if (statusCode === 201) {
      console.log('[Push] Web Push sent successfully');
      return { success: true, statusCode };
    } else {
      const errorText = await response.text();
      console.error('[Push] Push service error:', statusCode, errorText);
      return { success: false, error: `Push service ${statusCode}: ${errorText}`, statusCode };
    }
  } catch (error) {
    console.error('[Push] Web Push exception:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    console.log('[Push] Push notification function invoked');
    
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // Per-caller rate limit — verify_jwt guarantees a bearer token is present.
    // Internal callers (enhanced-notification-scheduler) authenticate with the
    // service role key and are trusted, so they bypass the per-user quota.
    const callerToken = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const isServiceRoleCaller = callerToken === (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')

    let callerId: string | null = null
    if (!isServiceRoleCaller) {
      const { data: callerData, error: callerError } = await supabaseClient.auth.getUser(callerToken)
      callerId = callerData?.user?.id ?? null
      if (callerError || !callerId) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      const { data: rateLimit, error: rateLimitError } = await supabaseClient.rpc('check_rate_limit_enhanced', {
        p_action_type: 'push_notification_send',
        p_user_id: callerId,
      })
      if (rateLimitError) {
        // Fail open: a limiter outage should not block notifications entirely
        console.error('[Push] Rate limit check failed:', rateLimitError)
      } else if (rateLimit?.is_blocked) {
        return new Response(
          JSON.stringify({
            error: 'Too many push notifications sent. Please try again later.',
            blocked_until: rateLimit.blocked_until,
          }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
    }

    const payload: NotificationPayload = await req.json()
    const { eventId, userIds, askReply, reminder, tripId, tripAlert, joiningTeamId } = payload
    let { title, body } = payload
    const about: About = joiningTeamId ? { joining: true } : tripId ? { tripId } : eventId ? { eventId } : {}
    console.log('[Push] Notification request:', { eventId, title, userIds: userIds?.length || 0 });

    let targetUserIds = userIds
    let teamId: string | null = null

    if (tripId) {
      const respond = (status: number, error: string) =>
        new Response(JSON.stringify({ error }), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      if (eventId || !tripAlert || !Object.hasOwn(tripWords, tripAlert)) return respond(400, 'Say which alert this is')
      // The database decides who runs the trip, asked as the caller and not with this function's own authority.
      const asCaller = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
        global: { headers: { Authorization: `Bearer ${callerToken}` } },
      })
      const allowed = await asCaller.rpc('runs_trip', { p_trip: tripId })
      if (allowed.error || allowed.data !== true) return respond(403, "Only the trip's staff can alert its families")
      const [trip, people] = await Promise.all([
        supabaseClient.from('team_trips').select('name, status').eq('id', tripId).single(),
        supabaseClient.rpc('trip_alert_people', { p_trip: tripId, p_waiting_only: tripAlert === 'reminder' }),
      ])
      if (trip.error || people.error) throw new Error('The trip could not be read')
      if ((tripAlert === 'cancelled') !== (trip.data.status === 'cancelled')) return respond(409, "That doesn't match the trip")
      const words = tripWords[tripAlert](trip.data.name)
      title = words.title
      body = words.body
      targetUserIds = (people.data as { user_id: string }[]).map((row) => row.user_id)
    }

    if (joiningTeamId) {
      const respond = (status: number, error: string) =>
        new Response(JSON.stringify({ error }), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      if (eventId || tripId) return respond(400, 'Say which alert this is')
      // As with a trip, the database decides, asked as the caller.
      const asCaller = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
        global: { headers: { Authorization: `Bearer ${callerToken}` } },
      })
      const allowed = await asCaller.rpc('follows_joining', { p_team: joiningTeamId })
      if (allowed.error || allowed.data !== true) return respond(403, "Only the squad's staff can remind its families")
      const people = await supabaseClient.rpc('joining_alert_people', { p_team: joiningTeamId })
      if (people.error) throw new Error('The families could not be read')
      // No child's name and nothing about health: an alert shows on a locked phone.
      title = 'Joining form'
      body = 'There are a few things to finish or check for your player.'
      targetUserIds = (people.data as { user_id: string }[]).map((row) => row.user_id)
    }

    // An alert about an event comes from the people who run its team. Any other alert a person sends goes to
    // themselves alone, which is what the test buttons do.
    if (eventId) {
      const owner = await supabaseClient.from('events').select('team_id').eq('id', eventId).maybeSingle()
      if (owner.error) throw new Error(`Event not found: ${owner.error.message}`)
      teamId = owner.data?.team_id ?? null
    }
    const refused =
      callerId !== null && !tripId && !joiningTeamId &&
      (eventId ? !teamId || !(await mayAlertTeam(supabaseClient, callerId, teamId)) : (userIds ?? []).some((id) => id !== callerId))
    if (refused) {
      return new Response(JSON.stringify({ error: "Only the team's staff can send alerts to its people" }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // If eventId provided and no specific users, get users from event
    if (eventId && (!targetUserIds || targetUserIds.length === 0)) {
      // Get event details
      const { data: event, error: eventError } = await supabaseClient
        .from('events')
        .select('*, teams!inner(*)')
        .eq('id', eventId)
        .single()

      if (eventError) {
        throw new Error(`Event not found: ${eventError.message}`)
      }

      // Get event selections to find players/staff
      const { data: selections } = await supabaseClient
        .from('event_selections')
        .select('player_positions, staff_selection')
        .eq('event_id', eventId)

      const allUserIds = new Set<string>()

      for (const selection of selections || []) {
        // Get player user IDs
        if (selection.player_positions) {
          const playerIds = selection.player_positions.map((p: any) => p.playerId || p.player_id).filter(Boolean)
          
          const { data: userPlayers } = await supabaseClient
            .from('user_players')
            .select('user_id')
            .in('player_id', playerIds)

          userPlayers?.forEach(up => allUserIds.add(up.user_id))
        }

        // Get staff user IDs
        if (selection.staff_selection) {
          const staffIds = selection.staff_selection.map((s: any) => s.staffId).filter(Boolean)
          
          const { data: userStaff } = await supabaseClient
            .from('user_staff')
            .select('user_id')
            .in('staff_id', staffIds)

          userStaff?.forEach(us => allUserIds.add(us.user_id))
        }
      }

      targetUserIds = Array.from(allUserIds)
    }

    // Whoever asked, and whatever was queued, an event's alert reaches only that team's people.
    if (teamId && targetUserIds && targetUserIds.length > 0) {
      targetUserIds = await onlyTeamPeople(supabaseClient, teamId, targetUserIds)
    }

    if (!targetUserIds || targetUserIds.length === 0) {
      console.log('[Push] No users to notify');
      return new Response(
        JSON.stringify({ success: true, sent: 0, message: 'No users to notify' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    console.log('[Push] Target user IDs:', targetUserIds);

    // Get environment variables
    const fcmServerKey = Deno.env.get('FCM_SERVER_KEY') ?? (Deno.env.get('FIREBASE_SERVICE_ACCOUNT') ? 'v1' : undefined)
    const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY')
    const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY')
    const apnsKeyId = Deno.env.get('APNS_KEY_ID')
    const apnsTeamId = Deno.env.get('APNS_TEAM_ID')
    const apnsAuthKey = Deno.env.get('APNS_AUTH_KEY')
    const apnsBundleId = Deno.env.get('APNS_BUNDLE_ID')
    const apnsSandbox = Deno.env.get('APNS_SANDBOX') === 'true'

    console.log('[Push] VAPID keys configured:', !!vapidPublicKey && !!vapidPrivateKey);
    console.log('[Push] FCM key configured:', !!fcmServerKey);
    console.log('[Push] APNs configured:', !!(apnsKeyId && apnsTeamId && apnsAuthKey && apnsBundleId));

    // Fetch web push subscriptions from profiles (legacy native tokens also kept here for fallback)
    const { data: profiles, error: profilesError } = await supabaseClient
      .from('profiles')
      .select('id, push_token, name')
      .in('id', targetUserIds)
      .not('push_token', 'is', null)

    if (profilesError) {
      console.error('[Push] Error fetching profiles:', profilesError);
    }

    // Fetch native device tokens from device_tokens table (multi-device, primary for iOS/Android)
    const { data: deviceTokenRows, error: deviceTokensError } = await supabaseClient
      .from('device_tokens')
      .select('user_id, token, platform, app_id')
      .in('user_id', targetUserIds)

    if (deviceTokensError) {
      console.error('[Push] Error fetching device tokens:', deviceTokensError);
    }

    console.log('[Push] Profiles with push_token:', profiles?.length ?? 0);
    console.log('[Push] Native device tokens:', deviceTokenRows?.length ?? 0);

    // Build unified work list: native device tokens first, then web push from profiles
    type NotificationJob =
      | { source: 'device_tokens'; userId: string; token: string; platform: 'ios' | 'android'; appId?: string | null }
      | { source: 'profiles'; userId: string; pushToken: string };

    const jobs: NotificationJob[] = [];

    // Track which user+platform combos are covered by device_tokens so we don't double-send
    const coveredNative = new Set<string>();

    for (const row of deviceTokenRows ?? []) {
      // Counted as reached, so the older address of the same phone is not used in its place.
      if (reminder && row.app_id) {
        coveredNative.add(`${row.user_id}:${row.platform}`);
        continue;
      }
      jobs.push({ source: 'device_tokens', userId: row.user_id, token: row.token, platform: row.platform, appId: row.app_id });
      coveredNative.add(`${row.user_id}:${row.platform}`);
    }

    for (const profile of profiles ?? []) {
      const pt = profile.push_token as string;
      if (pt.startsWith('webpush:')) {
        // Always include web push subscriptions
        jobs.push({ source: 'profiles', userId: profile.id, pushToken: pt });
      } else if (pt.startsWith('native_ios:') && !coveredNative.has(`${profile.id}:ios`)) {
        // Legacy native iOS token in profiles (no entry in device_tokens yet)
        jobs.push({ source: 'profiles', userId: profile.id, pushToken: pt });
      } else if (pt.startsWith('native_android:') && !coveredNative.has(`${profile.id}:android`)) {
        jobs.push({ source: 'profiles', userId: profile.id, pushToken: pt });
      } else if (!pt.startsWith('native_') && !pt.startsWith('webpush:')) {
        // Legacy raw FCM token
        jobs.push({ source: 'profiles', userId: profile.id, pushToken: pt });
      }
    }

    if (jobs.length === 0) {
      console.log('[Push] No push tokens found for users');
      return new Response(
        JSON.stringify({ success: true, sent: 0, message: 'No push tokens found' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    console.log('[Push] Total notification jobs:', jobs.length);

    const notifications = jobs.map(async (job) => {
      let success = false;
      let method = 'unknown';
      let errorMessage: string | undefined;
      let statusCode: number | undefined;
      let userId: string;

      if (job.source === 'device_tokens') {
        userId = job.userId;
        if (job.platform === 'ios') {
          method = 'apns';
          console.log('[Push] APNs → user:', userId);
          // A phone says which app it registered from; older rows fall back to the configured app.
          const apnsTopic = job.appId || apnsBundleId;
          if (apnsKeyId && apnsTeamId && apnsAuthKey && apnsTopic) {
            const result = await sendAPNsNotification(job.token, title, body, about, apnsKeyId, apnsTeamId, apnsAuthKey, apnsTopic, apnsSandbox, askReply);
            success = result.success;
            errorMessage = result.error;
            statusCode = result.statusCode;
          } else {
            errorMessage = 'APNs credentials not configured (need APNS_KEY_ID, APNS_TEAM_ID, APNS_AUTH_KEY)';
          }
        } else {
          method = 'fcm_android';
          console.log('[Push] FCM Android → user:', userId);
          if (fcmServerKey) {
            const result = await sendFCMNotification(job.token, title, body, about, fcmServerKey, { app: !!job.appId, askReply });
            success = result.success;
            errorMessage = result.error;
          } else {
            errorMessage = 'FCM_SERVER_KEY not configured';
          }
        }
      } else {
        // profiles source — web push or legacy native tokens
        userId = job.userId;
        const pushToken = job.pushToken;
        console.log(`[Push] Profiles token for user ${userId}:`, pushToken.substring(0, 30) + '...');

        if (pushToken.startsWith('webpush:')) {
          method = 'web_push';
          if (vapidPublicKey && vapidPrivateKey) {
            try {
              const subscriptionJson = pushToken.substring(8);
              const subscription: WebPushSubscription = JSON.parse(subscriptionJson);
              const result = await sendWebPushNotification(subscription, title, body, about, vapidPrivateKey, vapidPublicKey);
              success = result.success;
              errorMessage = result.error;
              statusCode = result.statusCode;
            } catch (e) {
              console.error('[Push] Failed to parse Web Push subscription:', e);
              errorMessage = `Parse error: ${e}`;
            }
          } else {
            errorMessage = 'VAPID keys not configured';
          }
        } else if (pushToken.startsWith('native_ios:')) {
          // Legacy iOS token in profiles — use APNs if available, fall back to FCM
          const deviceToken = pushToken.substring(11);
          if (apnsKeyId && apnsTeamId && apnsAuthKey && apnsBundleId) {
            method = 'apns';
            const result = await sendAPNsNotification(deviceToken, title, body, about, apnsKeyId, apnsTeamId, apnsAuthKey, apnsBundleId, apnsSandbox);
            success = result.success;
            errorMessage = result.error;
            statusCode = result.statusCode;
          } else if (fcmServerKey) {
            method = 'fcm_ios_legacy';
            const result = await sendFCMNotification(deviceToken, title, body, about, fcmServerKey);
            success = result.success;
            errorMessage = result.error;
          } else {
            method = 'apns';
            errorMessage = 'APNs credentials not configured';
          }
        } else if (pushToken.startsWith('native_android:')) {
          method = 'fcm_android';
          const deviceToken = pushToken.substring(15);
          if (fcmServerKey) {
            const result = await sendFCMNotification(deviceToken, title, body, about, fcmServerKey);
            success = result.success;
            errorMessage = result.error;
          } else {
            errorMessage = 'FCM_SERVER_KEY not configured';
          }
        } else if (fcmServerKey) {
          method = 'fcm_legacy';
          const result = await sendFCMNotification(pushToken, title, body, about, fcmServerKey);
          success = result.success;
          errorMessage = result.error;
        } else {
          errorMessage = 'Unknown token format';
        }
      }

      // Log notification attempt
      const logged = await supabaseClient
        .from('notification_logs')
        .insert({
          user_id: userId,
          event_id: eventId || null,
          notification_type: reminder ? 'event_reminder' : askReply ? 'availability_request' : 'event_update',
          method: 'push',
          status: success ? 'sent' : 'failed',
          metadata: { through: method, ...(errorMessage ? { error: errorMessage.slice(0, 300) } : {}), ...(statusCode ? { status_code: statusCode } : {}) }
        });
      if (logged.error) console.error('[Push] Failed to log notification:', logged.error.message);

      return { userId, success, method, error: errorMessage, statusCode };
    })

    const results = await Promise.allSettled(notifications)
    const fulfilled = results.filter(r => r.status === 'fulfilled') as PromiseFulfilledResult<any>[];
    const successCount = fulfilled.filter(r => r.value.success).length;

    console.log(`[Push] Push notifications sent: ${successCount}/${jobs.length}`);
    console.log('[Push] Results:', fulfilled.map(r => r.value));

    return new Response(
      JSON.stringify({
        success: true,
        sent: successCount,
        total: jobs.length,
        results: fulfilled.map(r => r.value)
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error: unknown) {
    console.error('[Push] Error sending push notifications:', error)
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
})
