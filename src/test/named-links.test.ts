import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The live database links each of these to the other twice, and refuses a join that doesn't say which link it means.
const twice: Record<string, string> = { teams: 'clubs', user_clubs: 'clubs', user_teams: 'teams', club_officials: 'clubs' };
const unnamed = (code: string) =>
  [...code.matchAll(/\.from\(\s*["'`](\w+)["'`]\s*\)\s*\.select\(\s*(["'`])([\s\S]*?)\2/g)]
    .filter(([, table, , asked]) => twice[table!] && new RegExp(`(^|[\\s,(:])${twice[table!]}\\s*\\(`).test(asked!))
    .map(([, table]) => table);

describe('joins to a table that is linked twice', () => {
  it('are recognised', () => {
    expect(unnamed("supabase.from('user_clubs').select('role, clubs(name)')")).toEqual(['user_clubs']);
    expect(unnamed("supabase\n  .from('teams')\n  .select(`id, club:clubs (name)`)")).toEqual(['teams']);
    expect(unnamed("supabase.from('user_clubs').select('role, clubs!user_clubs_club_id_fkey(name)')")).toEqual([]);
    expect(unnamed("supabase.from('club_teams').select('team_id, teams(id)')")).toEqual([]);
  });
  it('always name the link', () => {
    const root = path.resolve(__dirname, '..');
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((file) => /\.tsx?$/.test(file) && !file.startsWith('test'));
    expect(files.flatMap((file) => unnamed(readFileSync(path.join(root, file), 'utf8')).map((table) => `${file}: ${table}`))).toEqual([]);
  });
});
