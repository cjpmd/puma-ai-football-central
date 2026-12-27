import { test } from './helpers/test.ts';
import { invoke } from './helpers/invoke.ts';
import { assertStatus } from './helpers/asserts.ts';
import { setupSuite } from './helpers/db.ts';
import { authRejectionTests, corsTest, rateLimitBurnTest } from './helpers/shared.ts';

const FN = 'send-invitation-email';
const ctx = await setupSuite('invite');

corsTest(FN);
authRejectionTests(FN, { codeLevelUserCheck: true });

test(`${FN}: sends nothing for words and an address that come in the request`, async () => {
  const res = await invoke(FN, { token: ctx.user.token, body: { email: 'someone@example.com', name: 'x', invitationCode: 'X', role: 'staff' } });
  assertStatus(res, 400, 'an email made up by the caller');
});

test(`${FN}: sends nothing for an invitation the caller did not make`, async () => {
  const res = await invoke(FN, { token: ctx.user.token, body: { kind: 'invitation', invitationId: crypto.randomUUID() } });
  assertStatus(res, 404, 'an unknown invitation');
});

test(`${FN}: the test email is for system administrators`, async () => {
  const res = await invoke(FN, { token: ctx.user.token, body: { kind: 'test' } });
  assertStatus(res, 403, 'an ordinary account');
});

rateLimitBurnTest(FN, {
  quota: 10, // rate_limiting_config: invitation_send 10/hour
  body: { kind: 'invitation', invitationId: '00000000-0000-4000-8000-000000000000' },
  userId: () => ctx.user.id,
  token: () => ctx.user.token,
});

test('teardown', () => ctx.cleanup());
