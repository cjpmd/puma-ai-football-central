import { test } from './helpers/test.ts';
import { invoke } from './helpers/invoke.ts';
import { assertStatus } from './helpers/asserts.ts';
import { corsTest } from './helpers/shared.ts';

const FN = 'sync-performance-summary';

corsTest(FN);

test(`${FN}: refuses anyone who isn't a global admin`, async () => {
  assertStatus(await invoke(FN, { body: {} }), [401, 403], 'no admin');
});
