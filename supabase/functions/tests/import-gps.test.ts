import { test } from './helpers/test.ts';
import { invoke } from './helpers/invoke.ts';
import { assertStatus } from './helpers/asserts.ts';
import { corsTest } from './helpers/shared.ts';

const FN = 'import-gps';

corsTest(FN);

test(`${FN}: is closed`, async () => {
  assertStatus(await invoke(FN, { body: {} }), 410, 'closed');
});
