import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useSave } from '@/components/academy/parts';
import type { Family } from '@/lib/api-schemas/family';
import { changeFamily } from '@/services/familyService';

const KEY = 'origin.not-same-child';
function remembered(): string[] {
  try {
    return (localStorage.getItem(KEY) ?? '').split(',').filter(Boolean);
  } catch {
    return [];
  }
}

/** Asks a parent whether two players with one name and birthday are the same child. A no is remembered in this browser. */
export function SameChild({ family }: { family: Family }) {
  const { save, saving } = useSave();
  const [no, setNo] = useState(remembered);
  const pair = family.alike.find((entry) => !no.includes(`${entry.first}/${entry.second}`));
  if (!pair) return null;
  const first = family.players.find((entry) => entry.id === pair.first);
  const second = family.players.find((entry) => entry.id === pair.second);
  const where = (id: string | undefined) => family.teams.find((team) => team.id === id)?.name ?? 'another team';
  const different = () => {
    const next = [...no, `${pair.first}/${pair.second}`];
    setNo(next);
    try {
      localStorage.setItem(KEY, next.join(','));
    } catch {
      // It is asked again next time.
    }
  };
  return (
    <div className="rounded-xl bg-card p-4 text-card-foreground sm:p-6">
      <h2 className="text-lg font-semibold">Is {first ? `${first.name}` : 'this'} one child in two teams?</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {where(first?.teamId)} and {where(second?.teamId)} each have a player with this name and birthday. Together, they show as one child for you. Each team still keeps its own records.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button className="min-h-11" disabled={saving} onClick={() => void save(() => changeFamily({ kind: 'join', first: pair.first, second: pair.second }), 'They now show as one child', ['family'])}>Yes, same child</Button>
        <Button variant="outline" className="min-h-11" disabled={saving} onClick={different}>No</Button>
      </div>
    </div>
  );
}
