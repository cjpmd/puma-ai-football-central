import { type Jobs, type Line, LINES } from '@/lib/tactics';

/** What each line of the team does. With `own`, the viewer's own player's part comes first and on its own. */
export function JobLines({ jobs, own = [] }: { jobs: Jobs; own?: { name: string | null; line: Line }[] }) {
  const mine = own.filter((one) => jobs[one.line]);
  const rest = LINES.filter(({ key }) => jobs[key] && !mine.some((one) => one.line === key));
  if (!mine.length && !rest.length) return null;
  return (
    <div className="space-y-3">
      {mine.map((one, index) => (
        <div key={index} className="rounded-lg bg-primary/15 p-3">
          <p className="text-[13px] text-muted-foreground">Your job{one.name ? `, ${one.name}` : ''}</p>
          <p className="text-[17px] font-semibold leading-6">{jobs[one.line]}</p>
        </div>
      ))}
      {rest.length ? (
        <dl className="space-y-2 text-[15px]">
          {rest.map(({ key, name }) => <div key={key}><dt className="font-semibold">{name}</dt><dd className="text-muted-foreground">{jobs[key]}</dd></div>)}
        </dl>
      ) : null}
    </div>
  );
}
