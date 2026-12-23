import type { ReactNode } from 'react';
import { Loaded } from '@/components/academy/parts';
import { times, weekday } from '@/components/trips/Itinerary';
import { Button } from '@/components/ui/button';
import { dayText } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { Link, useParams } from '@/lib/router-compat';
import { tripDays, type Trip } from '@/lib/trips';
import { useTrip } from './Trip';

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-6 break-inside-avoid-page">
    <h2 className="mb-2 text-lg font-bold">{title}</h2>
    {children}
  </section>
);
const cell = 'border border-neutral-400 px-2 py-1.5 text-left align-top';

function Pack({ trip }: { trip: Trip }) {
  const going = (trip.people ?? []).filter((person) => person.going === true);
  const nameOf = (person: { playerId: string; name: string }) => shownName({ id: person.playerId, name: person.name, team_id: trip.teamId });
  const rooms = new Map<string, string[]>();
  for (const person of going) if (person.room) rooms.set(person.room, [...(rooms.get(person.room) ?? []), nameOf(person)]);
  const roomless = going.filter((person) => !person.room);
  return (
    <>
      <h1 className="text-2xl font-bold">{trip.name}</h1>
      <p>{trip.teamName}. {trip.destination}, {dayText(trip.startsOn, true)}{trip.endsOn === trip.startsOn ? '' : ` to ${dayText(trip.endsOn, true)}`}</p>
      {trip.status === 'cancelled' ? <p className="mt-2 font-bold">This trip is cancelled.</p> : null}
      <Part title="Who to call">
        <ul>
          <li>Wellbeing officer: {trip.officerName ?? 'not named'} {trip.officerPhone}</li>
          <li>Contact at home: {trip.homeContactName ?? 'not named'} {trip.homeContactPhone}</li>
          {trip.stayName ? <li>Staying at: {[trip.stayName, trip.stayAddress, trip.stayPhone].filter(Boolean).join(', ')}</li> : null}
          {trip.staff.map((person) => <li key={person.id}>{[person.name, person.job, person.phone, person.firstAider ? 'first aider' : null].filter(Boolean).join(', ')}</li>)}
        </ul>
      </Part>
      {tripDays(trip).map(({ day, items }) => (
        <Part key={day} title={`${weekday(day)} ${dayText(day)}`}>
          {items.length === 0 ? <p>Nothing planned.</p> : (
            <table className="w-full border-collapse text-sm">
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="break-inside-avoid">
                    <td className={`${cell} w-32 whitespace-nowrap tabular-nums`}>{times(item)}</td>
                    <td className={cell}><strong>{item.title}</strong>{item.place ? <div>{item.place}</div> : null}{item.detail ? <div className="whitespace-pre-line">{item.detail}</div> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Part>
      ))}
      {rooms.size > 0 ? (
        <Part title="Rooms">
          <ul>{[...rooms].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([room, names]) => <li key={room}><strong>{room}:</strong> {names.join(', ')}</li>)}</ul>
          {roomless.length > 0 ? <p>No room yet: {roomless.map(nameOf).join(', ')}</p> : null}
        </Part>
      ) : null}
      <Part title={`Players going, ${going.length}`}>
        {trip.cares ? null : <p className="mb-2 text-sm">Health and contact details are left out, because only the staff looking after players can see them.</p>}
        <table className="w-full border-collapse text-sm">
          <thead><tr><th className={cell}>Player</th>{trip.cares ? <><th className={cell}>Health and food</th><th className={cell}>Call</th><th className={cell}>Urgent treatment</th></> : null}</tr></thead>
          <tbody>
            {going.map((person) => (
              <tr key={person.playerId} className="break-inside-avoid">
                <td className={cell}>{nameOf(person)}</td>
                {trip.cares ? (
                  <>
                    <td className={`${cell} whitespace-pre-line`}>{[person.details?.medical, person.details?.dietary].filter(Boolean).join('\n') || 'None given'}</td>
                    <td className={cell}>
                      <div>{person.details?.contactOneName} {person.details?.contactOnePhone}</div>
                      <div>{person.details?.contactTwoName} {person.details?.contactTwoPhone}</div>
                    </td>
                    <td className={cell}>{person.details?.treatmentOk === true ? 'Staff may agree' : person.details?.treatmentOk === false ? 'Keep calling family' : 'Not answered'}</td>
                  </>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </Part>
      {trip.kitList ? <Part title="What to bring"><p className="whitespace-pre-line">{trip.kitList}</p></Part> : null}
    </>
  );
}

/** A plain page of everything a trip needs, to print or save as a PDF for when there is no signal. */
export default function TripPack() {
  const { id = '' } = useParams<{ id: string }>();
  const read = useTrip(id);
  return (
    <div className="min-h-dvh bg-white text-black">
      <div className="mx-auto max-w-4xl p-6 print:max-w-none print:p-0">
        <div className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
          <Link to={`/trips/${id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">Back to the trip</Link>
          <Button onClick={() => window.print()}>Print or save as PDF</Button>
          {read.data?.trip.cares ? <p className="basis-full text-sm">This holds children's health details. Keep it with you, and shred or delete it when you get home.</p> : null}
        </div>
        <Loaded read={read}>{({ trip }) => (trip.runs ? <Pack trip={trip} /> : <p>Only the staff running this trip can open its pack.</p>)}</Loaded>
      </div>
    </div>
  );
}
