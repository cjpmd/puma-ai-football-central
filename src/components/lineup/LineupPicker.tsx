import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { GuestPlayers } from '@/components/academy/CallUp';
import { PlayDownNotice } from '@/components/academy/PlayDownNotice';
import { EventStaffAssignmentSection } from '@/components/events/EventStaffAssignmentSection';
import { LineupSharing, useLineupSeenBy } from '@/components/events/LineupSharing';
import { Chip, ChoiceMenu, Heading, SquadRow, Stepper } from '@/components/lineup/chips';
import { Bench, type BenchPlayer, DragArea, type Held, Movable, PickPitch } from '@/components/lineup/LineupBoard';
import { PitchBoard, type PitchPlayer } from '@/components/lineup/Pitch';
import { PeriodBar } from '@/components/lineup/PeriodBar';
import { KitShirt } from '@/components/shared/KitShirt';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useEffectiveRole } from '@/hooks/useEffectiveRole';
import { useSize } from '@/hooks/useSize';
import { supabase } from '@/integrations/supabase/client';
import { eventName } from '@/lib/academy/squads';
import { emptyPeriod, pickedFor, type TeamPick } from '@/lib/line-up';
import { logger } from '@/lib/logger';
import { positionShort } from '@/lib/phone-rules';
import { PITCH_HEIGHT, PITCH_WIDTH, replacedBy } from '@/lib/pitch';
import { plainError } from '@/lib/plain-error';
import { pickedName } from '@/lib/playerNames';
import { type Drop, dropPlayer, minutesOf, type PickedPeriod, placeOf, toggleBench, withFormation, withoutPeriod, withPeriod } from '@/lib/selection';
import { cn } from '@/lib/utils';
import { type LineUp, loadLineUp, loadPickable, saveLineUp, type SquadMember } from '@/services/lineUpService';
import type { DatabaseEvent } from '@/types/event';

interface LineupPickerProps {
  event: DatabaseEvent;
  teamId: string;
  isOpen: boolean;
  onClose: () => void;
  initialTeamIndex?: number;
}

/** Room for the pitch beside everything else, from this width. */
const BESIDE = 900;
const WIDEST = 560;
/** One way back at a time, and none once the picker is closed. */
const UNDO = 'period-removed';

/** Picking the team for a match: the pitch, the bench and the squad together, as on the phone. */
export function LineupPicker({ event, teamId, isOpen, onClose, initialTeamIndex }: LineupPickerProps) {
  const { user } = useAuth();
  const { isRestrictedParent, isRestrictedPlayer } = useEffectiveRole();
  const readOnly = isRestrictedParent || isRestrictedPlayer;
  const seenBy = useLineupSeenBy(event.id, teamId);
  const keptBack = (isRestrictedParent && !seenBy.parents) || (isRestrictedPlayer && !seenBy.players);
  const [body, size] = useSize();

  const [lineUp, setLineUp] = useState<LineUp | null>(null);
  const [teams, setTeams] = useState<TeamPick[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [teamIndex, setTeamIndex] = useState(0);
  const [periodIndex, setPeriodIndex] = useState(0);
  const [held, setHeld] = useState<Held | null>(null);
  const [page, setPage] = useState<'team' | 'staff'>('team');
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [version, setVersion] = useState(0);

  // Read once each time it opens. The coach's changes are never read over.
  const latestEvent = useRef(event);
  latestEvent.current = event;
  useEffect(() => {
    if (!isOpen) return;
    let live = true;
    setLineUp(null);
    setFailed(false);
    setHeld(null);
    setPage('team');
    setPeriodIndex(0);
    loadLineUp(latestEvent.current, teamId)
      .then((found) => {
        if (!live) return;
        setLineUp(found);
        setTeams(found.teams);
        setTeamIndex(Math.min(Math.max(initialTeamIndex ?? 0, 0), found.teams.length - 1));
      })
      .catch((error: unknown) => {
        logger.error('The line-up could not be loaded:', error);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
      toast.dismiss(UNDO);
    };
  }, [isOpen, event.id, teamId, attempt, initialTeamIndex]);

  const savedPicks = useMemo(() => (lineUp ? [...new Set(lineUp.teams.flatMap(pickedFor))] : []), [lineUp]);
  const squadRead = useQuery({
    queryKey: ['line-up-squad', event.id, teamId, savedPicks, version],
    queryFn: () => loadPickable(teamId, event.id, savedPicks),
    enabled: isOpen && lineUp !== null,
    placeholderData: (before) => before,
    staleTime: 0,
  });
  const squad = useMemo(() => squadRead.data ?? [], [squadRead.data]);

  // Someone replied, or was called up: read the squad again and leave the picks alone.
  useEffect(() => {
    if (!isOpen) return;
    const channel = supabase
      .channel(`line-up-replies-${event.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_availability', filter: `event_id=eq.${event.id}` }, () => setVersion((before) => before + 1))
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isOpen, event.id]);

  const byId = useMemo(() => new Map(squad.map((player) => [player.id, player])), [squad]);
  const nameOf = (id: string) => {
    const player = byId.get(id);
    return player ? `${pickedName(player)}${player.fromTeam ? ` (${player.fromTeam})` : ''}` : 'Player';
  };
  const changed = lineUp !== null && JSON.stringify(teams) !== JSON.stringify(lineUp.teams);
  const close = () => (changed && !readOnly ? setLeaving(true) : onClose());

  const team = teams[Math.min(teamIndex, teams.length - 1)];
  const period = team?.periods[Math.min(periodIndex, team.periods.length - 1)];
  const formation = lineUp?.formations.find((option) => option.id === period?.formation) ?? lineUp?.formations[0];

  const save = async () => {
    if (!lineUp || !user) return;
    setSaving(true);
    try {
      await saveLineUp({ event, teamId, userId: user.id, lineUp, teams, answers: new Map(squad.map((player) => [player.id, player.answer])) });
      toast.success('Team saved');
      onClose();
    } catch (error) {
      logger.error('The line-up was not saved:', error);
      toast.error(`The team wasn't saved. Your changes are still here. ${plainError((error as { message?: string }).message ?? '')}`);
    } finally {
      setSaving(false);
    }
  };

  const beside = size.width >= BESIDE;
  const pitchWidth = beside ? Math.max(320, Math.min(WIDEST, size.width * 0.46, ((size.height - 40) * PITCH_WIDTH) / PITCH_HEIGHT)) : Math.min(size.width, 480);

  const inside = () => {
    if (failed) {
      return (
        <div role="alert" className="m-auto space-y-4 p-6 text-center">
          <p className="text-[17px] font-semibold">The team couldn't be opened</p>
          <p className="text-[15px] text-muted-foreground">Nothing has been changed. Check your connection and try again.</p>
          <Button onClick={() => setAttempt((before) => before + 1)}>Try again</Button>
        </div>
      );
    }
    if (!lineUp || !team || !period || !formation || size.width === 0 || (squadRead.isPending && !squadRead.isError)) {
      return <div className="m-auto p-10" role="status" aria-label="Loading"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
    }
    if (squadRead.isError) {
      return (
        <div role="alert" className="m-auto space-y-4 p-6 text-center">
          <p className="text-[17px] font-semibold">The squad couldn't be loaded</p>
          <Button onClick={() => void squadRead.refetch()}>Try again</Button>
        </div>
      );
    }
    if (keptBack) return <p className="m-auto p-6 text-center text-[17px] text-muted-foreground">The staff are keeping the line-up to themselves for now.</p>;

    const teamName = (one: TeamPick) => lineUp.categories.find((category) => category.id === one.categoryId)?.name ?? `Team ${one.number}`;
    const editTeam = (patch: (current: TeamPick) => TeamPick) =>
      setTeams((before) =>
        before.map((entry) => {
          if (entry.number !== team.number) return entry;
          const next = patch(entry);
          // Someone who is out of the team can't lead it.
          return next.captainId && !pickedFor(next).includes(next.captainId) ? { ...next, captainId: null } : next;
        }),
      );
    const editPeriod = (patch: (current: PickedPeriod) => PickedPeriod) => editTeam((current) => ({ ...current, periods: current.periods.map((entry) => (entry.number === period.number ? patch(entry) : entry)) }));
    const show = (nextTeam: number, nextPeriod: number) => {
      setTeamIndex(nextTeam);
      setPeriodIndex(nextPeriod);
      setHeld(null);
    };

    const holders = formation.positions.map((_, index) => period.starters.find((entry) => entry.slot === index)?.playerId ?? null);
    /** Where everyone stands in a period, to tell who has come on since the one before. */
    const standing = (one: PickedPeriod | undefined) => {
      const positions = lineUp.formations.find((option) => option.id === one?.formation)?.positions ?? [];
      return (one?.starters ?? []).flatMap(({ slot, playerId }) => (positions[slot] ? [{ playerId, x: positions[slot].x, y: positions[slot].y }] : []));
    };
    const earlier = team.periods[team.periods.indexOf(period) - 1];
    const replaced = earlier ? replacedBy(standing(earlier), standing(period)) : new Map<string, string>();
    const players: PitchPlayer[] = formation.positions.map((position, index) => {
      const holder = holders[index];
      return {
        key: `${formation.id}-${index}`,
        x: position.x,
        y: position.y,
        position: positionShort(position.position),
        keeper: /goalkeeper/i.test(position.position),
        player: holder ? { name: nameOf(holder), number: byId.get(holder)?.squadNumber ?? null, captain: team.captainId === holder, replaced: replaced.has(holder) ? nameOf(replaced.get(holder)!) : null } : null,
      };
    });
    const bench: BenchPlayer[] = period.substitutes.map((id) => ({ id, shown: nameOf(id), number: byId.get(id)?.squadNumber ?? null, goalkeeper: byId.get(id)?.goalkeeper ?? false }));

    const whoIs = (one: Held) => ('slot' in one ? (holders[one.slot] ?? undefined) : one.benchPlayer);
    const move = (playerId: string, to: Drop) => {
      editPeriod((current) => dropPlayer(current, playerId, to));
      setHeld(null);
    };
    /** The first press picks up, the second puts down; the same shirt again lets go of it. */
    const tapped = (one: Held) => {
      if (!held) return setHeld(one);
      const before = whoIs(held);
      const now = whoIs(one);
      if (before && before === now) return setHeld(null);
      if (before && ('slot' in held || 'slot' in one)) return move(before, one);
      // An empty position was waiting for someone.
      if (now && 'slot' in held) return move(now, held);
      setHeld(one);
    };

    const teamChips = (
      <div className="flex flex-wrap gap-2">
        {teams.length > 1 || !readOnly ? teams.map((option, index) => <Chip key={option.number} on={option === team} onClick={() => show(index, 0)}>{teamName(option)}</Chip>) : null}
        {!readOnly && teams.length < 8 ? (
          <Chip
            quiet
            onClick={() => {
              const number = Math.max(...teams.map((entry) => entry.number)) + 1;
              setTeams((before) => [...before, { number, categoryId: null, captainId: null, staff: [], periods: [emptyPeriod(formation.id, lineUp.minutes)] }]);
              show(teams.length, 0);
            }}
          >
            Add team
          </Chip>
        ) : null}
      </div>
    );
    /** Whatever comes next takes its place, so the same spot stays chosen; Undo puts it back. */
    const removePeriod = () => {
      const at = team.periods.indexOf(period);
      if (at < 1) return;
      const { number, captainId } = team;
      const change = (patch: (current: TeamPick) => TeamPick) => setTeams((before) => before.map((entry) => (entry.number === number ? patch(entry) : entry)));
      editTeam((current) => ({ ...current, periods: withoutPeriod(current.periods, at) }));
      show(teamIndex, Math.min(at, team.periods.length - 2));
      toast(`Period ${period.number} removed`, {
        id: UNDO,
        duration: 6000,
        // The open window turns off presses on everything outside it.
        style: { pointerEvents: 'auto' },
        action: {
          label: 'Undo',
          onClick: () => {
            // The captain may have gone with the period.
            change((current) => ({ ...current, captainId: current.captainId ?? captainId, periods: withPeriod(current.periods, at, period) }));
            show(teams.indexOf(team), at);
          },
        },
      });
    };
    const periods = (
      <PeriodBar
        periods={team.periods}
        index={team.periods.indexOf(period)}
        onChange={(index) => show(teamIndex, index)}
        onRemove={readOnly ? undefined : removePeriod}
        onAdd={
          readOnly || team.periods.length >= 12
            ? undefined
            : () => {
                const last = team.periods[team.periods.length - 1] ?? period;
                // The next period starts as a copy of the last one: most of the team stays where it was.
                editTeam((current) => ({ ...current, periods: [...current.periods, { ...last, number: last.number + 1 }] }));
                show(teamIndex, team.periods.length);
              }
        }
      />
    );

    const minutes = minutesOf(team);
    const length = team.periods.reduce((sum, entry) => sum + entry.minutes, 0);
    const time = minutes.length > 0 ? (
      <section>
        <Heading className="mb-2">Time on the pitch · {length} min</Heading>
        <ul className="flex flex-wrap gap-2">
          {minutes.map((entry) => (
            <li key={entry.playerId} className={cn('flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-[13px]', entry.minutes === 0 ? 'border-destructive' : entry.minutes >= length ? 'border-primary bg-primary/20' : 'border-border bg-secondary')}>
              <span className="font-semibold">{nameOf(entry.playerId)}</span>
              <span className={cn('tabular-nums', entry.minutes === 0 ? 'text-destructive' : 'text-muted-foreground')}>{entry.minutes}<span aria-hidden="true">'</span><span className="sr-only"> minutes</span></span>
            </li>
          ))}
        </ul>
      </section>
    ) : null;

    if (readOnly) {
      return (
        <div className={cn('flex min-h-0 flex-1 overflow-y-auto', beside ? 'gap-8 px-6 py-5' : 'flex-col gap-5 pb-8')}>
          <PitchBoard look={lineUp.look} players={players} width={pitchWidth} />
          <div className={cn('min-w-0 flex-1 space-y-6', !beside && 'px-4')}>
            {teams.length > 1 ? teamChips : null}
            {team.periods.length > 1 ? periods : null}
            <section>
              <Heading className="mb-2">Substitutes</Heading>
              {bench.length === 0 ? <p className="text-[15px] text-muted-foreground">Nobody.</p> : null}
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-y-3">
                {bench.map((player) => (
                  <li key={player.id} className="flex flex-col items-center">
                    <KitShirt design={player.goalkeeper ? lineUp.look.keeperKit : lineUp.look.kit} width={56} side="back" {...(player.number !== null ? { squadNumber: player.number } : {})} />
                    <span className="max-w-full truncate text-[13px] font-semibold">{player.shown}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      );
    }

    // A player picked for another team in this match is marked, so nobody is picked twice by accident.
    const elsewhere = new Map(teams.filter((other) => other.number !== team.number).flatMap((other) => pickedFor(other).map((id) => [id, teamName(other)] as const)));
    const row = (player: SquadMember) => {
      const place = placeOf(period, player.id);
      const where = place === 'bench' ? 'Bench' : place ? (players[place.slot]?.position ?? '') : (elsewhere.get(player.id) ?? '');
      const reply = player.answer === 'available' ? 'Going' : player.answer === 'unavailable' ? "Can't make it" : 'No reply';
      const fit = player.fitness === 'red' ? 'Not available' : player.fitness === 'amber' ? 'Doubtful' : null;
      const notes = [reply, fit, player.goalkeeper ? 'Goalkeeper' : null].filter((note): note is string => note !== null);
      return (
        <Movable key={player.id} id={`q${player.id}`} playerId={player.id}>
          {() => (
            <SquadRow
              number={player.squadNumber}
              name={nameOf(player.id)}
              notes={notes}
              going={player.answer === 'available'}
              where={where}
              picked={place !== null}
              label={`${nameOf(player.id)}, number ${player.squadNumber}, ${notes.join(', ')}, ${where || 'not picked'}`}
              onPress={() => (held && 'slot' in held ? move(player.id, held) : (setHeld(null), editPeriod((current) => toggleBench(current, player.id))))}
            />
          )}
        </Movable>
      );
    };
    const captainChoices = pickedFor(team);
    const heldPlayer = held ? whoIs(held) : undefined;

    const controls = (
      <div className="space-y-3">
        {teamChips}
        {beside ? periods : null}
        <div className="flex flex-wrap gap-2">
          <ChoiceMenu title="Formation" value={formation.name} choices={lineUp.formations.map((option) => ({ key: option.id, label: option.name, onPick: () => { editPeriod((current) => withFormation(current, option.id, option.positions.length)); setHeld(null); } }))} />
          <ChoiceMenu
            title="Captain"
            value={team.captainId ? nameOf(team.captainId) : 'Choose'}
            choices={[...captainChoices.map((id) => ({ key: id, label: nameOf(id), onPick: () => editTeam((current) => ({ ...current, captainId: id })) })), { key: 'none', label: 'No captain', onPick: () => editTeam((current) => ({ ...current, captainId: null })) }]}
          />
          {lineUp.categories.length > 0 ? (
            <ChoiceMenu
              title="Category"
              value={lineUp.categories.find((category) => category.id === team.categoryId)?.name ?? 'None'}
              choices={[...lineUp.categories.map((category) => ({ key: category.id, label: category.name, onPick: () => editTeam((current) => ({ ...current, categoryId: category.id })) })), { key: 'none', label: 'No category', onPick: () => editTeam((current) => ({ ...current, categoryId: null })) }]}
            />
          ) : null}
          <Stepper label="Minutes" value={period.minutes} min={1} max={200} step={5} onChange={(value) => editPeriod((current) => ({ ...current, minutes: value }))} />
        </div>
      </div>
    );
    const pitch = <PickPitch look={lineUp.look} players={players} holders={holders} width={pitchWidth} chosen={held} onTap={tapped} />;
    const hint = (
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <p aria-live="polite" className="min-w-0 flex-1 basis-60 text-[15px] leading-5 text-muted-foreground">
          {held && 'slot' in held
            ? `Now press who plays ${formation.positions[held.slot]?.position ?? 'here'}: someone on the pitch, the bench or the squad.`
            : held
              ? `Now press where ${nameOf(held.benchPlayer)} plays.`
              : 'Drag a shirt to swap it. Or press one, then press where it goes.'}
        </p>
        {held && 'slot' in held && heldPlayer ? <Button variant="outline" onClick={() => move(heldPlayer, 'bench')}>Move to the bench</Button> : null}
      </div>
    );
    const squadList = (
      <section>
        <Heading className="mb-1">Squad · {squad.filter((player) => placeOf(period, player.id) !== null).length} of {squad.length} picked</Heading>
        {squad.length === 0 ? <p className="text-[15px] text-muted-foreground">Nobody in the squad yet. Add players on the Squad page.</p> : null}
        <div className="grid gap-x-4 sm:grid-cols-2">{squad.map(row)}</div>
      </section>
    );
    const after = (
      <>
        {time}
        <GuestPlayers
          event={{ occasion: { eventId: event.id }, title: eventName({ type: event.event_type, title: event.title, opponent: event.opponent ?? null }), teamId, date: event.date.slice(0, 10), type: event.event_type, startTime: event.start_time?.slice(0, 5) ?? null, endTime: event.end_time?.slice(0, 5) ?? null }}
          onChanged={() => setVersion((before) => before + 1)}
        />
        <LineupSharing eventId={event.id} teamId={teamId} />
        {teams.length > 1 ? (
          <div className="flex flex-wrap gap-2">
            {teams.length > 1 ? <Button variant="ghost" onClick={() => { setTeams((before) => before.filter((entry) => entry.number !== team.number)); show(0, 0); }}>Remove {teamName(team)}</Button> : null}
          </div>
        ) : null}
      </>
    );
    const notice = <PlayDownNotice players={pickedFor(team).flatMap((id) => byId.get(id) ?? [])} day={event.date.slice(0, 10)} />;

    if (page === 'staff') {
      return (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-6">
          <div className="mx-auto max-w-3xl space-y-5">
            {teams.length > 1 ? teamChips : null}
            <EventStaffAssignmentSection eventId={event.id} teamId={teamId} selectedStaff={team.staff} onStaffChange={(staff) => editTeam((current) => ({ ...current, staff }))} />
          </div>
        </div>
      );
    }
    return (
      <DragArea
        onMove={move}
        shirt={(id) => <KitShirt design={byId.get(id)?.goalkeeper ? lineUp.look.keeperKit : lineUp.look.kit} width={64} side="back" {...(byId.get(id) ? { squadNumber: byId.get(id)!.squadNumber } : {})} />}
      >
        {beside ? (
          <div className="flex min-h-0 flex-1">
            <div className="shrink-0 overflow-y-auto py-5 pl-6">{pitch}</div>
            <div className="min-w-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {controls}
              {notice}
              <div className="space-y-2">
                <Bench look={lineUp.look} bench={bench} chosen={held} onTap={tapped} />
                {hint}
              </div>
              {squadList}
              {after}
            </div>
          </div>
        ) : (
          <>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pb-8 pt-4">
            <div className="px-4">{controls}</div>
            <div className="flex flex-col items-center">
              {pitch}
              <div style={{ width: pitchWidth }}><Bench look={lineUp.look} bench={bench} chosen={held} onTap={tapped} className="rounded-t-none" /></div>
            </div>
            <div className="space-y-6 px-4">
              {hint}
              {notice}
              {squadList}
              {after}
            </div>
          </div>
          {/* By the thumb, and always there: the pitch stays on screen while the periods are looked through. */}
          <div className="shrink-0 border-t border-border bg-card px-4 py-2">{periods}</div>
          </>
        )}
      </DragArea>
    );
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => (open ? undefined : close())}>
        <DialogContent
          onInteractOutside={(press) => {
            // Undo floats over the page, outside this window.
            if ((press.target as Element | null)?.closest('[data-sonner-toaster]')) press.preventDefault();
          }}
          onEscapeKeyDown={(press) => {
            if (!held) return;
            press.preventDefault();
            setHeld(null);
          }}
          className="flex h-[100dvh] max-h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 bg-background p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:h-[94vh] md:w-[96vw] md:max-w-[1320px] md:rounded-[22px] md:border [&>button:last-child]:hidden"
        >
          <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3 md:px-6">
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate font-display text-[30px] font-bold uppercase leading-9 md:text-[38px] md:leading-[44px]">{readOnly ? 'The team' : 'Pick the team'}</DialogTitle>
              <DialogDescription className="truncate text-[15px] text-muted-foreground">
                {[event.opponent ? `v ${event.opponent}` : event.title, lineUp?.look.teamName, lineUp?.gameFormat].filter(Boolean).join(' · ')}
              </DialogDescription>
            </div>
            <button type="button" aria-label="Close" onClick={close} className="order-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground md:order-4"><X className="h-5 w-5" /></button>
            {!readOnly ? (
              <div className="order-3 flex w-full gap-2 md:w-auto">
                <Chip on={page === 'team'} onClick={() => setPage('team')}>Line-up</Chip>
                <Chip on={page === 'staff'} onClick={() => { setPage('staff'); setHeld(null); }}>Staff</Chip>
                <Button className="ml-auto h-11 px-6 md:ml-4" disabled={saving || !lineUp || squadRead.isPending} onClick={() => void save()}>{saving ? 'Saving…' : 'Save team'}</Button>
              </div>
            ) : null}
          </header>
          <div ref={body} className="flex min-h-0 flex-1 flex-col">{inside()}</div>
        </DialogContent>
      </Dialog>
      <AlertDialog open={leaving} onOpenChange={setLeaving}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>The changes you made to the team will be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep picking</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setLeaving(false); onClose(); }}>Leave</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
