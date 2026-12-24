import { useState } from 'react';
import { shownName } from '@/lib/playerNames';
import type { AcademyPlayer } from '@/services/academyService';
import { Choice } from './parts';

/** One squad or all of them. Draws nothing when there is only one. */
export function useSquad(players: AcademyPlayer[], every = true) {
  const teams = [...new Map(players.map((player) => [player.team_id, player.teamName]))];
  const [chosen, setChosen] = useState('');
  const team = chosen || (every ? '' : (teams[0]?.[0] ?? ''));
  return {
    team,
    teamName: teams.find(([id]) => id === team)?.[1] ?? '',
    squad: players.filter((player) => !team || player.team_id === team),
    picker:
      teams.length > 1 ? (
        <div className="w-full max-w-xs">
          <label htmlFor="squad" className="sr-only">Squad</label>
          <Choice id="squad" value={team} onChange={setChosen} {...(every ? { placeholder: 'Every squad' } : {})} options={teams.map(([value, label]) => ({ value, label }))} />
        </div>
      ) : null,
  };
}

/** Tick the players who were there, or who are coming. */
export function PlayerTicks({ legend, players, chosen, onChange, note }: { legend: string; players: AcademyPlayer[]; chosen: string[]; onChange: (ids: string[]) => void; note?: (player: AcademyPlayer) => string }) {
  const all = players.length > 0 && players.every((player) => chosen.includes(player.id));
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{legend}, {chosen.length}</legend>
      <label className="flex min-h-11 items-center gap-3 border-b border-border text-sm font-medium"><input type="checkbox" className="h-5 w-5" checked={all} onChange={() => onChange(all ? [] : players.map((player) => player.id))} />Everyone</label>
      <div className="grid sm:grid-cols-2">
        {players.map((player) => (
          <label key={player.id} className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="h-5 w-5" checked={chosen.includes(player.id)} onChange={(event) => onChange(event.target.checked ? [...chosen, player.id] : chosen.filter((id) => id !== player.id))} />
            <span>{shownName(player)}{note ? <span className="block text-xs text-muted-foreground">{note(player)}</span> : null}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const playerOptions = (players: AcademyPlayer[]) => players.map((player) => ({ value: player.id, label: `${shownName(player)}, ${player.teamName}` }));
