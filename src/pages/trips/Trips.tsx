import { useState } from 'react';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { PlanForm } from '@/components/trips/TripForms';
import { TripFrame } from '@/components/trips/TripFrame';
import { Button } from '@/components/ui/button';
import { useTrips } from '@/hooks/useTrips';
import { supabase } from '@/integrations/supabase/client';
import { dayText, localDay } from '@/lib/academy/rules';
import { Link, useNavigate } from '@/lib/router-compat';
import { blankPlan, createTrip, type TripRow } from '@/lib/trips';

function NewTrip({ teams, onClose }: { teams: { id: string; name: string; club: string }[]; onClose: () => void }) {
  const navigate = useNavigate();
  const { save, saving } = useSave();
  const [team, setTeam] = useState(teams.length === 1 ? teams[0]!.id : '');
  return (
    <Sheet title="Plan a trip" detail="Families see nothing until you share it." onClose={onClose}>
      <Field id="trip-team" label="Team">
        <Choice id="trip-team" value={team} onChange={setTeam} {...(teams.length === 1 ? {} : { placeholder: 'Choose a team' })} options={teams.map((entry) => ({ value: entry.id, label: entry.club ? `${entry.name} (${entry.club})` : entry.name }))} />
      </Field>
      {team ? (
        <PlanForm
          start={blankPlan('')}
          saving={saving}
          button="Start planning"
          onSave={(plan) => {
            let id = '';
            void save(async () => { id = await createTrip(supabase, team, plan); }, 'Trip started', ['trips']).then((saved) => saved && navigate(`/trips/${id}`));
          }}
        />
      ) : null}
    </Sheet>
  );
}

function Row({ trip }: { trip: TripRow }) {
  return (
    <li>
      <Link to={`/trips/${trip.id}`} className="flex items-center justify-between gap-4 py-3">
        <span className="min-w-0">
          <span className="block font-medium">{trip.name}</span>
          <span className="block text-sm text-muted-foreground">
            {trip.destination}, {trip.starts_on === trip.ends_on ? dayText(trip.starts_on, true) : `${dayText(trip.starts_on)} to ${dayText(trip.ends_on, true)}`}
          </span>
          <span className="block text-sm text-muted-foreground">{trip.team_name}</span>
        </span>
        {trip.status === 'cancelled' ? <Tag tone="bad">Cancelled</Tag> : trip.status === 'draft' ? <Tag>Not shared yet</Tag> : trip.waiting > 0 && trip.ends_on >= localDay() ? <Tag tone="warn">{trip.runs ? `${trip.waiting} to reply` : 'Reply needed'}</Tag> : null}
      </Link>
    </li>
  );
}

export default function Trips() {
  const read = useTrips();
  const [adding, setAdding] = useState(false);
  const today = localDay();
  return (
    <TripFrame>
      <Loaded read={read}>
        {({ trips, teams }) => {
          const ahead = trips.filter((trip) => trip.ends_on >= today).reverse();
          const past = trips.filter((trip) => trip.ends_on < today);
          return (
            <>
              <PageTitle title="Trips away" {...(teams.length > 0 ? { action: <Button onClick={() => setAdding(true)}>Plan a trip</Button> } : {})} />
              <Panel>
                {ahead.length === 0 ? <Empty>{teams.length > 0 ? 'No trips coming up. Plan one and families get the itinerary once you share it.' : 'No trips coming up.'}</Empty> : <ul className="divide-y divide-border">{ahead.map((trip) => <Row key={trip.id} trip={trip} />)}</ul>}
              </Panel>
              {past.length > 0 ? <Panel title="Past trips"><ul className="divide-y divide-border">{past.map((trip) => <Row key={trip.id} trip={trip} />)}</ul></Panel> : null}
              {adding ? <NewTrip teams={teams} onClose={() => setAdding(false)} /> : null}
            </>
          );
        }}
      </Loaded>
    </TripFrame>
  );
}
