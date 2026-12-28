import { describe, expect, it } from 'vitest';
import { plainError } from './plain-error';

describe('plainError', () => {
  it('never shows the database\'s own words', () => {
    for (const raw of ['invalid input syntax for type uuid: "temp"', 'Could not query the database for the schema cache. Retrying.', 'null value in column "x" of relation "y" violates not-null constraint'])
      expect(plainError(raw)).toBe('Something went wrong at our end. Try again in a moment.');
    expect(plainError('duplicate key value violates unique constraint "players_team_id_squad_number_key"')).toBe('That is already there.');
    expect(plainError('new row violates row-level security policy for table "events"')).toBe("You don't have access to do that.");
    expect(plainError('TypeError: Failed to fetch')).toContain('connection');
  });
  it('leaves plain words alone', () => {
    for (const said of ['Test A: not going', 'Choose at least one player.', 'Player profile saved for the season.']) expect(plainError(said)).toBe(said);
  });
});
