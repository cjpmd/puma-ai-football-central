import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GuestPlayers } from '@/components/academy/CallUp';
import { Empty, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Itinerary, TripFacts } from '@/components/trips/Itinerary';
import { Reply } from '@/components/trips/Reply';
import { TripFrame } from '@/components/trips/TripFrame';
import { CountSheet, ItemSheet, PlanSheet, PlayersSheet, RoomSheet, StaffSheet } from '@/components/trips/TripForms';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { dayText, localDay } from '@/lib/academy/rules';
import { setSquads, shownName } from '@/lib/playerNames';
import { Link, useParams } from '@/lib/router-compat';
import { alertFamilies, alertWords, changeTrip, loadTrip, loadTripSquad, readyToShare, tripGaps, type Trip as TripPlan, type TripAlert, type TripItem, type TripPerson } from '@/lib/trips';
import { cn } from '@/lib/utils';

type Open =
  | { kind: 'plan' | 'players' | 'count' | 'share' | 'cancel' }
  | { kind: 'item'; item: TripItem | null; day: string }
  | { kind: 'staff'; person: TripPlan['staff'][number] | null }
  | { kind: 'room'; playerId: string };

function Details({ person }: { person: TripPerson }) {
  const { details } = person;
  if (!details) return null;
  const contact = (name: string | null, phone: string | null) => (name || phone ? <li>{name} {phone ? <a className="underline underline-offset-4" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a> : null}</li> : null);
  return (
    <div className="mt-2 space-y-1 text-sm">
      {details.medical ? <p><span className="text-muted-foreground">Health: </span><span className="whitespace-pre-line">{details.medical}</span></p> : null}
      {details.dietary ? <p><span className="text-muted-foreground">Food: </span>{details.dietary}</p> : null}
      {details.treatmentOk === false ? <p className="text-amber-300">Staff may not agree to treatment. Keep calling the family.</p> : null}
      <ul className="flex flex-wrap gap-x-4">{contact(details.contactOneName, details.contactOnePhone)}{contact(details.contactTwoName, details.contactTwoPhone)}</ul>
    </div>
  );
}

function People({ trip, open }: { trip: TripPlan; open: (what: Open) => void }) {
  const people = trip.people ?? [];
  const nameOf = (person: TripPerson) => shownName({ id: person.playerId, name: person.name, team_id: trip.teamId });
  const groups = [
    { title: 'Not replied', list: people.filter((person) => person.going === null) },
    { title: 'Going', list: people.filter((person) => person.going === true) },
    { title: 'Not going', list: people.filter((person) => person.going === false) },
  ];
  return (
    <>
      <Panel title="Players" action={<Button variant="outline" size="sm" onClick={() => open({ kind: 'players' })}>Choose players</Button>}>
        {people.length === 0 ? <Empty>Nobody is on this trip yet.</Empty> : null}
        {!trip.cares && people.some((person) => person.going) ? <p className="mb-4 text-sm text-muted-foreground">Health and contact details are only shown to the staff looking after players.</p> : null}
        <div className="space-y-6">
          {groups.filter((group) => group.list.length > 0).map((group) => (
            <div key={group.title}>
              <h3 className="text-sm font-semibold">{group.title}, {group.list.length}</h3>
              <ul className="mt-1 divide-y divide-border">
                {group.list.map((person) => (
                  <li key={person.playerId} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="font-medium">{nameOf(person)}</p>
                      {person.going && trip.abroad && person.passportOk !== true ? <Tag tone="bad">{person.passportOk === false ? 'Passport runs out too soon' : 'No passport date'}</Tag> : null}
                      <Details person={person} />
                    </div>
                    {person.going !== false ? (
                      <Button variant="ghost" size="sm" className="shrink-0" aria-label={`Room for ${nameOf(person)}`} onClick={() => open({ kind: 'room', playerId: person.playerId })}>
                        {person.room ? `Room ${person.room}` : 'Add room'}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Staff" action={<Button variant="outline" size="sm" onClick={() => open({ kind: 'staff', person: null })}>Add someone</Button>}>
        {trip.staff.length === 0 ? <Empty>Add every adult who is going.</Empty> : null}
        <ul className="divide-y divide-border">
          {trip.staff.map((person) => (
            <li key={person.id} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{person.name}</p>
                <p className="text-sm text-muted-foreground">{[person.job, person.phone].filter(Boolean).join(', ')}</p>
                {person.firstAider ? <Tag tone="good">First aider</Tag> : null}
              </div>
              <Button variant="ghost" size="sm" aria-label={`Change ${person.name}`} onClick={() => open({ kind: 'staff', person })}>Change</Button>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

function Counts({ trip, open }: { trip: TripPlan; open: (what: Open) => void }) {
  const names = new Map((trip.people ?? []).map((person) => [person.playerId, shownName({ id: person.playerId, name: person.name, team_id: trip.teamId })]));
  const going = (trip.people ?? []).some((person) => person.going);
  return (
    <Panel title="Head counts" action={<Button size="sm" disabled={!going} onClick={() => open({ kind: 'count' })}>Count now</Button>}>
      {(trip.counts ?? []).length === 0 ? <Empty>{going ? 'Count everyone each time you get on or off the bus, and at every stop.' : 'You can count once somebody has said they are going.'}</Empty> : null}
      <ul className="divide-y divide-border">
        {(trip.counts ?? []).map((count) => (
          <li key={count.id} className="py-3">
            <div className="flex items-center justify-between gap-3">
              <p className="font-medium">{count.label}</p>
              <Tag tone={count.present === count.expected ? 'good' : 'bad'}>{count.present} of {count.expected}</Tag>
            </div>
            <p className="text-sm text-muted-foreground">{dayText(count.at)} at {new Date(count.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}, {count.by}</p>
            {count.missing.length > 0 ? <p className="mt-1 text-sm">Missing: {count.missing.map((id) => names.get(id) ?? 'a player since removed').join(', ')}</p> : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const tabs = { plan: 'Plan', people: 'People', counts: 'Head counts' } as const;

function StaffView({ trip, squad }: { trip: TripPlan; squad: { playerId: string; name: string }[] }) {
  const [tab, setTab] = useState<keyof typeof tabs>('plan');
  const [sheet, setSheet] = useState<Open | null>(null);
  const [untold, setUntold] = useState(false);
  const { save, saving } = useSave();
  const { toast } = useToast();
  const client = useQueryClient();
  const close = () => setSheet(null);
  const saved = (told: boolean) => () => {
    close();
    if (told && trip.status === 'shared') setUntold(true);
  };
  const tell = async (alert: TripAlert) => {
    const sent = await alertFamilies(supabase, trip.id, alert);
    toast({ title: alertWords(sent), ...(sent ? {} : { variant: 'destructive' as const }) });
    if (sent) setUntold(false);
  };
  const setStatus = async (status: 'shared' | 'cancelled') => {
    if (await save(() => changeTrip(supabase, trip.id, { kind: 'status', status }), status === 'shared' ? 'Trip shared' : 'Trip cancelled', ['trips'])) {
      close();
      await tell(status);
    }
  };
  const gaps = tripGaps(trip);
  const over = trip.endsOn < localDay();
  const waiting = (trip.people ?? []).filter((person) => person.going === null).length;
  return (
    <>
      {trip.status === 'draft' ? (
        <Panel title="Families can't see this yet" action={<Button disabled={!readyToShare(trip)} onClick={() => setSheet({ kind: 'share' })}>Share with families</Button>}>
          <p className="text-sm text-muted-foreground">{readyToShare(trip) ? 'Sharing shows them the plan and asks for a reply.' : 'Choose the players and name the two people to call, then you can share it.'}</p>
        </Panel>
      ) : null}
      {untold ? (
        <Panel className="sticky top-2 z-20 shadow-2xl ring-1 ring-primary" title="Tell families it changed?" action={<div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setUntold(false)}>Not now</Button><Button size="sm" onClick={() => void tell('changed')}>Send alert</Button></div>}>
          <p className="text-sm text-muted-foreground">They can already see the new plan. An alert asks them to look.</p>
        </Panel>
      ) : null}
      {trip.status !== 'cancelled' && !over && gaps.length > 0 ? (
        <Panel title="Still to do" {...(trip.status === 'shared' && waiting > 0 ? { action: <Button variant="outline" size="sm" onClick={() => void tell('reminder')}>Remind families</Button> } : {})}>
          <ul className="list-disc space-y-1 pl-5 text-sm">{gaps.map((gap) => <li key={gap}>{gap}</li>)}</ul>
        </Panel>
      ) : null}
      <nav aria-label="Trip" className="flex gap-1">
        {(Object.keys(tabs) as (keyof typeof tabs)[]).map((key) => (
          <button key={key} type="button" {...(key === tab ? { 'aria-current': 'page' as const } : {})} onClick={() => setTab(key)} className={cn('min-h-11 rounded-lg px-3 text-sm font-medium', key === tab ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent')}>
            {tabs[key]}
          </button>
        ))}
      </nav>
      {tab === 'plan' ? (
        <>
          <TripFacts trip={trip} onEdit={() => setSheet({ kind: 'plan' })} />
          <Itinerary trip={trip} onAdd={(day) => setSheet({ kind: 'item', item: null, day })} onEdit={(item) => setSheet({ kind: 'item', item, day: item.day })} />
        </>
      ) : tab === 'people' ? (
        <>
          {trip.status !== 'cancelled' && !over ? <GuestPlayers event={{ occasion: { tripId: trip.id }, title: trip.name, teamId: trip.teamId, date: trip.startsOn, type: 'trip', startTime: null, endTime: null }} onChanged={() => void client.invalidateQueries({ queryKey: ['trips'] })} /> : null}
          <People trip={trip} open={setSheet} />
        </>
      ) : <Counts trip={trip} open={setSheet} />}
      <div className="flex flex-wrap gap-2">
        <Link to={`/trips/${trip.id}/pack`} className="inline-flex min-h-11 items-center rounded-md bg-secondary px-4 text-sm font-medium text-secondary-foreground">Trip pack to print</Link>
        {trip.status === 'shared' && !over ? <Button variant="ghost" className="min-h-11 text-destructive" onClick={() => setSheet({ kind: 'cancel' })}>Cancel this trip</Button> : null}
      </div>

      {sheet?.kind === 'plan' ? <PlanSheet trip={trip} onClose={close} onSaved={saved(true)} /> : null}
      {sheet?.kind === 'item' ? <ItemSheet trip={trip} item={sheet.item} day={sheet.day} onClose={close} onSaved={saved(true)} /> : null}
      {sheet?.kind === 'staff' ? <StaffSheet trip={trip} person={sheet.person} onClose={close} onSaved={saved(false)} /> : null}
      {sheet?.kind === 'players' ? <PlayersSheet trip={trip} squad={squad} onClose={close} onSaved={saved(false)} /> : null}
      {sheet?.kind === 'room' ? <RoomSheet trip={trip} playerId={sheet.playerId} onClose={close} onSaved={saved(false)} /> : null}
      {sheet?.kind === 'count' ? <CountSheet trip={trip} onClose={close} /> : null}
      {sheet?.kind === 'share' ? (
        <Sheet title="Share with families?" detail={`The families of ${(trip.people ?? []).length} ${(trip.people ?? []).length === 1 ? 'player' : 'players'} will see the plan and get an alert. You can still change it afterwards.`} onClose={close}>
          <Button className="w-full" disabled={saving} onClick={() => void setStatus('shared')}>Share and alert them</Button>
        </Sheet>
      ) : null}
      {sheet?.kind === 'cancel' ? (
        <Sheet title="Cancel this trip?" detail="Families are alerted, and it can't be brought back." onClose={close}>
          <Button variant="destructive" className="w-full" disabled={saving} onClick={() => void setStatus('cancelled')}>Cancel the trip</Button>
          <Button variant="outline" className="w-full" onClick={close}>Keep it</Button>
        </Sheet>
      ) : null}
    </>
  );
}

export function useTrip(id: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['trips', id, user?.id],
    queryFn: async () => {
      const trip = await loadTrip(supabase, id);
      const squad = trip.runs ? await loadTripSquad(supabase, trip.teamId, trip.id) : [];
      setSquads(squad.map((player) => ({ id: player.playerId, name: player.name, team_id: trip.teamId })));
      return { trip, squad };
    },
    enabled: !!id && !!user?.id,
  });
}

export default function Trip() {
  const { id = '' } = useParams<{ id: string }>();
  const read = useTrip(id);
  return (
    <TripFrame>
      <Link to="/trips" className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4">All trips</Link>
      <Loaded read={read}>
        {({ trip, squad }) => (
          <>
            <PageTitle
              title={trip.name}
              detail={`${trip.teamName}. ${trip.destination}, ${trip.startsOn === trip.endsOn ? dayText(trip.startsOn, true) : `${dayText(trip.startsOn)} to ${dayText(trip.endsOn, true)}`}.${trip.replyBy && trip.status === 'shared' ? ` Reply by ${dayText(trip.replyBy)}.` : ''}`}
            />
            {trip.status === 'cancelled' ? <Panel title="This trip is cancelled"><p className="text-sm text-muted-foreground">The plan is kept below so you can see what was arranged.</p></Panel> : null}
            {trip.endsOn >= localDay() ? trip.own.map((own) => <Reply key={own.playerId} trip={trip} own={own} />) : null}
            {trip.runs ? <StaffView trip={trip} squad={squad} /> : (
              <>
                <TripFacts trip={trip} />
                <Itinerary trip={trip} />
                {trip.staff.length > 0 ? <Panel title="Staff going"><ul className="space-y-2">{trip.staff.map((person) => <li key={person.id}>{person.name}{person.job ? <span className="text-muted-foreground">, {person.job}</span> : null}</li>)}</ul></Panel> : null}
              </>
            )}
          </>
        )}
      </Loaded>
    </TripFrame>
  );
}
