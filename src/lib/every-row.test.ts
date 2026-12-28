import { expect, it } from 'vitest';
import { everyRow } from './every-row';

it('reads on until a page comes back short', async () => {
  const all = Array.from({ length: 2300 }, (_, index) => index);
  const asked: number[] = [];
  const read = (from: number, to: number) => { asked.push(from); return Promise.resolve({ data: all.slice(from, to + 1), error: null }); };
  expect(await everyRow(read)).toEqual(all);
  expect(asked).toEqual([0, 1000, 2000]);
});
it('says so when a later page fails, not half a list', async () => {
  const read = (from: number) => Promise.resolve(from === 0 ? { data: Array(1000).fill(1), error: null } : { data: null, error: { message: 'gone' } });
  await expect(everyRow(read)).rejects.toMatchObject({ message: 'gone' });
});
