import { test } from './helpers/test.ts';
import { invoke } from './helpers/invoke.ts';
import { assertStatus } from './helpers/asserts.ts';
import { cfg } from './helpers/env.ts';
import { setupSuite } from './helpers/db.ts';
import { corsTest } from './helpers/shared.ts';

// verify_jwt = false: auth enforced in code via getClaims.
const FN = 'drill-video-url';
const ctx = await setupSuite('drillvid');

corsTest(FN);

test(`${FN}: rejects request with no Authorization header`, async () => {
  assertStatus(await invoke(FN), 401, 'no auth');
});

test(`${FN}: rejects garbage bearer token`, async () => {
  assertStatus(await invoke(FN, { token: 'not.a.jwt' }), 401, 'garbage token');
});

test(`${FN}: missing file_path returns 400`, async () => {
  const res = await invoke(FN, { token: ctx.user.token, body: {} });
  assertStatus(res, 400, 'missing file_path');
});

test(`${FN}: refuses a file that is not a library drill's video`, async () => {
  const res = await invoke(FN, { token: ctx.user.token, body: { file_path: 'edge-tests/nonexistent.mp4' } });
  assertStatus(res, 404, 'unknown file');
});

test(`${FN}: refuses the public key, which is not a person`, async () => {
  assertStatus(await invoke(FN, { token: cfg.anonKey, body: { file_path: 'edge-tests/nonexistent.mp4' } }), 401, 'public key');
});

test('teardown', () => ctx.cleanup());
