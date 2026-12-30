import { BarChart3, Brain, CalendarDays, MessageSquare, MoreHorizontal, Pencil, RefreshCw, Target, UserMinus, Users } from 'lucide-react';

import { Crest } from '@/components/layout/TeamPicker';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { shownName } from '@/lib/playerNames';
import type { Player } from '@/types';

export type PlayerAction = 'edit' | 'parents' | 'attributes' | 'objectives' | 'comments' | 'stats' | 'history' | 'transfer' | 'leave';

const items: { action: PlayerAction; label: string; Icon: typeof Users }[] = [
  { action: 'parents', label: 'Parents', Icon: Users },
  { action: 'attributes', label: 'Attributes', Icon: Brain },
  { action: 'objectives', label: 'Objectives', Icon: Target },
  { action: 'comments', label: 'Comments', Icon: MessageSquare },
  { action: 'stats', label: 'Statistics', Icon: BarChart3 },
  { action: 'history', label: 'Match history', Icon: CalendarDays },
  { action: 'transfer', label: 'Move to another team', Icon: RefreshCw },
];

const places = (player: Player) => Object.entries(player.matchStats?.minutesByPosition ?? {}).filter(([place, minutes]) => place !== 'SUB' && place !== 'TBD' && Number(minutes) > 0).sort((a, b) => Number(b[1]) - Number(a[1])).slice(0, 3).map(([place]) => place);

/** The squad as the phone lists it, goalkeepers first, with the room a computer has for games, minutes and who is linked. */
export function SquadList({ players, parents, onAction }: { players: Player[]; parents: Record<string, number>; onAction: (action: PlayerAction, player: Player) => void }) {
  const byNumber = [...players].sort((a, b) => (a.squadNumber || 999) - (b.squadNumber || 999));
  const groups = [
    { title: 'Goalkeepers', players: byNumber.filter((player) => player.type === 'goalkeeper') },
    { title: 'Outfield players', players: byNumber.filter((player) => player.type !== 'goalkeeper') },
  ].filter((group) => group.players.length > 0);
  return (
    <div className="overflow-hidden rounded-lg bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-20 text-right">No.</TableHead>
            <TableHead>Player</TableHead>
            <TableHead>Plays</TableHead>
            <TableHead className="text-right">Games</TableHead>
            <TableHead className="text-right">Minutes</TableHead>
            <TableHead>Parents</TableHead>
            <TableHead className="w-32"><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        {groups.map((group) => (
          <TableBody key={group.title}>
            <TableRow className="border-0 hover:bg-transparent"><th scope="rowgroup" colSpan={7} className="px-4 pb-1 pt-4 text-left font-display text-base font-semibold uppercase text-muted-foreground">{group.title}</th></TableRow>
            {group.players.map((player) => {
              const name = shownName(player), linked = parents[player.id] ?? 0;
              return (
                <TableRow key={player.id}>
                  <TableCell className="py-2 text-right font-display text-[28px] font-bold leading-8 tabular-nums text-muted-foreground">{player.squadNumber || '–'}</TableCell>
                  <TableCell className="py-2">
                    <button type="button" onClick={() => onAction('edit', player)} className="flex items-center gap-3 rounded-lg text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
                      <Crest name={name} src={player.photoUrl} size={40} />
                      <span>
                        <span className="block text-[17px] font-semibold leading-[22px] underline-offset-4 hover:underline">{name}</span>
                        {player.subscriptionType === 'training' ? <span className="block text-[13px] leading-[18px] text-muted-foreground">Training only</span> : null}
                      </span>
                    </button>
                  </TableCell>
                  <TableCell className="py-2 text-[15px] text-muted-foreground">{places(player).join(', ') || '–'}</TableCell>
                  <TableCell className="py-2 text-right text-[15px] tabular-nums">{player.matchStats?.totalGames ?? 0}</TableCell>
                  <TableCell className="py-2 text-right text-[15px] tabular-nums">{player.matchStats?.totalMinutes ?? 0}</TableCell>
                  <TableCell className="py-2"><Button size="sm" variant="ghost" className={linked ? 'text-muted-foreground' : 'text-primary'} onClick={() => onAction('parents', player)}>{linked ? `${linked} linked` : 'Link a parent'}</Button></TableCell>
                  <TableCell className="py-2">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" className="w-9 px-0" aria-label={`Edit ${name}`} onClick={() => onAction('edit', player)}><Pencil /></Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button size="sm" variant="ghost" className="w-9 px-0" aria-label={`More for ${name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          {items.map(({ action, label, Icon }) => <DropdownMenuItem key={action} className="min-h-9 gap-2" onSelect={() => onAction(action, player)}><Icon className="h-4 w-4" />{label}</DropdownMenuItem>)}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="min-h-9 gap-2 text-destructive focus:text-destructive" onSelect={() => onAction('leave', player)}><UserMinus className="h-4 w-4" />Leaving the team</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        ))}
      </Table>
    </div>
  );
}
