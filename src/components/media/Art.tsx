import { useState } from 'react';
import type { Art as Drawn, Row } from '@/lib/academy/phone/screen';
import { ACROSS, BANDS, choiceOf, inPart, LINES, middle, mostIn, MOST, PITCH, shades, thirds, TINTS, UP, type Pair, type Shown } from '@/lib/ground';
import { kilometres } from '@/lib/media';
import { cn } from '@/lib/utils';

/** What the performance screens draw. The phone's is `expo/components/academy/Art.tsx`: a kind added here is added there. */
const huge = 'font-display font-bold tabular-nums tracking-tight';
const note = 'text-sm text-muted-foreground';

/** This time against a player's own usual. Never a colour for good or bad. */
export function Range({ at, from, to: upTo }: NonNullable<Row['range']>) {
  return (
    <span aria-hidden="true" className="relative block h-[18px]">
      <span className="absolute inset-x-0 top-[5px] h-2 rounded-full bg-secondary" />
      <span className="absolute top-[5px] h-2 rounded-full bg-primary/50" style={{ left: `${from * 100}%`, width: `${(upTo - from) * 100}%` }} />
      <span className="absolute top-0 h-[18px] w-[5px] -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${at * 100}%` }} />
    </span>
  );
}

const [WIDE, HIGH] = [PITCH.width / ACROSS, PITCH.length / UP];
const Lines = () => <path d={LINES} fill="none" stroke="hsl(var(--foreground))" strokeOpacity={0.55} strokeWidth={0.35} />;
function Grass({ words, children }: { words: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[420px]">
      <p aria-hidden="true" className="mb-1 text-center text-xs text-muted-foreground">Attacking this way ↑</p>
      <svg role="img" aria-label={words} viewBox={`-1.5 -1.5 ${PITCH.width + 3} ${PITCH.length + 3}`} className="block w-full rounded-lg bg-background">{children}<Lines /></svg>
    </div>
  );
}
const at = (square: number) => ({ x: (square % ACROSS) * WIDE + 0.12, y: Math.floor(square / ACROSS) * HIGH + 0.12, width: WIDE - 0.24, height: HIGH - 0.24, rx: 0.6 });

function Heat({ squares, words }: { squares: number[]; words: string }) {
  const share = thirds(squares);
  return (
    <div className="space-y-4">
      <Grass words={words}>{shades(squares).map((shade, square) => (shade ? <rect key={square} {...at(square)} fill="hsl(var(--primary))" opacity={shade} /> : null))}</Grass>
      <div aria-hidden="true" className="flex items-center justify-center gap-2 text-xs text-muted-foreground">Less time<span className="flex gap-0.5">{[0.2, 0.45, 0.7, 1].map((shade) => <span key={shade} className="h-2.5 w-5 bg-primary" style={{ opacity: shade }} />)}</span>More time</div>
      <dl className="mx-auto grid max-w-[420px] grid-cols-3 gap-3">{['Attacking', 'Middle', 'Defending'].map((name, part) => <div key={name}><dd className={cn(huge, 'text-[34px] leading-10')}>{share[part]}%</dd><dt className={note}>{name} third</dt></div>)}</dl>
    </div>
  );
}

/** Up to four players on one pitch, each in a colour of their own. */
function Side({ title, players, pairs, parts, part, places, chosen, onChoose }: { title: string; players: Shown[]; pairs: Pair[]; parts: number; part: number; places: boolean; chosen: string[]; onChoose: (next: string[]) => void }) {
  const on = chosen.flatMap((id) => players.find((player) => player.id === id) ?? []);
  const grids = on.map((player) => inPart(player, part));
  const names = on.map((player) => player.shown).join(', ') || 'nobody';
  return (
    <div className="min-w-0 space-y-4">
      {title ? <h3 className="font-display text-xl font-bold uppercase">{title}</h3> : null}
      <div role="group" aria-label={`${title || 'Players'}: choose up to ${MOST}`} className="flex flex-wrap gap-2">
        {players.map((player) => {
          const place = chosen.indexOf(player.id);
          return (
            <button key={player.id} type="button" aria-pressed={place >= 0} disabled={place < 0 && chosen.length >= MOST} onClick={() => onChoose(place >= 0 ? chosen.filter((id) => id !== player.id) : [...chosen, player.id])}
              className="flex min-h-11 items-center gap-2 rounded-lg border-2 bg-secondary px-3 text-sm font-medium disabled:opacity-40" style={{ borderColor: place >= 0 ? TINTS[place] : 'transparent' }}>
              <span aria-hidden="true" className="font-display text-lg font-bold" style={{ color: place >= 0 ? TINTS[place] : undefined }}>{player.number}</span>{player.shown}
            </button>
          );
        })}
      </div>
      <Grass words={`Where ${names} spent the match.`}>
        {mostIn(grids).map(({ who, shade, both }, square) => (shade ? <g key={square}><rect {...at(square)} fill={TINTS[who]} opacity={places ? shade * 0.35 : shade * 0.85} />{both && !places ? <circle cx={at(square).x + WIDE / 2 - 0.12} cy={at(square).y + HIGH / 2 - 0.12} r={0.55} fill="hsl(var(--foreground))" /> : null}</g> : null))}
        {places ? on.map((player, place) => { const spot = middle(grids[place]!); return spot ? <g key={player.id}><circle cx={spot.x * PITCH.width} cy={spot.y * PITCH.length} r={4} fill={TINTS[place]} /><text x={spot.x * PITCH.width} y={spot.y * PITCH.length + 1.6} textAnchor="middle" fontSize={4.4} fontWeight={700} fill="hsl(var(--background))">{player.number}</text></g> : null; }) : null}
      </Grass>
    </div>
  );
}
function Together({ data }: { data: NonNullable<Drawn['together']> }) {
  const [sides, setSides] = useState(data.start);
  const [part, setPart] = useState(0);
  const [places, setPlaces] = useState(false);
  const found = sides.map((side) => choiceOf(data.players.filter((player) => side.includes(player.id)), data.pairs, part, data.parts.length));
  const text = { percent: (value: number | null) => (value === null ? '–' : `${value}%`), metres: (value: number | null) => (value === null ? '–' : `${Math.round(value).toLocaleString('en-GB')} m`), plain: (value: number | null) => (value === null ? '–' : String(value)) };
  const facts: [string, (one: (typeof found)[number]) => string][] = [
    ['Of the pitch covered', (one) => text.percent(one.covered)], ['Shared by two or more', (one) => text.percent(one.shared)], ['Apart on average', (one) => text.metres(one.apart)],
    ['Distance, added up', (one) => (one.distance === null ? '–' : kilometres(one.distance))], ['High speed, added up', (one) => text.metres(one.highSpeed)], ['Sprints, added up', (one) => text.plain(one.sprints)], ['Fastest', (one) => (one.topSpeed === null ? '–' : `${one.topSpeed.toFixed(1)} km/h`)],
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <Choices label="Part of the match" options={['Whole match', ...data.parts]} value={part} onChange={setPart} />
        <Choices label="What to show" options={['Where they played', 'Average place']} value={places ? 1 : 0} onChange={(next) => setPlaces(next === 1)} />
      </div>
      <div className={cn('grid gap-8', data.sides === 2 ? 'md:grid-cols-2' : 'lg:grid-cols-2')}>
        {sides.map((side, index) => <Side key={index} title={data.sides === 2 ? ['First', 'Second'][index]! : ''} players={data.players} pairs={data.pairs} parts={data.parts.length} part={part} places={places} chosen={side} onChoose={(next) => setSides(sides.map((one, other) => (other === index ? next : one)))} />)}
        {data.sides === 1 ? (
          <div className="space-y-6">
            <dl className="grid grid-cols-3 gap-3">{facts.slice(0, 3).map(([name, value]) => <div key={name}><dd className={cn(huge, 'text-[34px] leading-10')}>{value(found[0]!)}</dd><dt className={note}>{name}</dt></div>)}</dl>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="mb-2 text-left font-display text-xl font-bold uppercase">What each brought</caption>
                <thead><tr className="text-right text-muted-foreground"><th scope="col" className="py-2 text-left font-medium">Player</th><th scope="col" className="px-2 font-medium">Distance</th><th scope="col" className="px-2 font-medium">High speed</th><th scope="col" className="pl-2 font-medium">Sprints</th></tr></thead>
                <tbody>{data.players.filter((player) => sides[0]!.includes(player.id)).map((player) => <tr key={player.id} className="border-t border-border text-right tabular-nums"><th scope="row" className="py-2 text-left font-medium"><span aria-hidden="true" className="mr-2 inline-block h-3 w-3 rounded-sm" style={{ background: TINTS[sides[0]!.indexOf(player.id)] }} />{player.shown}<span className="block text-xs font-normal text-muted-foreground">{player.detail}</span></th><td className="px-2">{player.distance === null ? '' : kilometres(player.distance)}</td><td className="px-2">{text.metres(player.highSpeed)}</td><td className="pl-2">{player.sprints}</td></tr>)}</tbody>
              </table>
            </div>
          </div>
        ) : null}
      </div>
      {places ? null : <p className="flex items-center gap-2 text-xs text-muted-foreground"><span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-foreground" />Each square has the colour of whoever spent most time there. A dot means another of them used it too.</p>}
      {data.sides === 2 ? (
        <table className="w-full text-sm">
          <thead><tr className="text-right text-muted-foreground"><th scope="col" className="py-2 text-left font-medium">Added up</th><th scope="col" className="px-2 font-medium">First</th><th scope="col" className="pl-2 font-medium">Second</th></tr></thead>
          <tbody>{facts.map(([name, value]) => <tr key={name} className="border-t border-border text-right text-base tabular-nums"><th scope="row" className="py-2.5 text-left text-sm font-normal">{name}</th><td className="px-2 font-semibold">{value(found[0]!)}</td><td className="pl-2 font-semibold">{value(found[1]!)}</td></tr>)}</tbody>
        </table>
      ) : null}
    </div>
  );
}

export function Choices({ label, options, value, onChange }: { label: string; options: string[]; value: number; onChange: (next: number) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1 rounded-lg bg-secondary p-1">
      {options.map((option, place) => <button key={option} type="button" aria-pressed={place === value} onClick={() => onChange(place)} className={cn('min-h-11 rounded-md px-3 text-sm font-semibold', place === value ? 'bg-primary text-primary-foreground' : 'text-foreground')}>{option}</button>)}
    </div>
  );
}

export function Art({ art }: { art: Drawn }) {
  if (art.kind === 'big' && art.big) {
    return (
      <div className="space-y-2">
        <div className="flex items-end justify-between gap-4"><p><span className="block text-sm text-muted-foreground">{art.big.label}</span><span className={cn(huge, 'text-[72px] leading-[68px]')}>{art.big.value}<span className="text-3xl text-muted-foreground"> {art.big.unit}</span></span></p><p className="pb-2 font-semibold">{art.big.said}</p></div>
        {art.range ? <Range {...art.range} /> : null}
        {art.note ? <p className={note}>{art.note}</p> : null}
      </div>
    );
  }
  if (art.kind === 'facts' && art.facts) return <dl className="grid grid-cols-3 gap-3 border-t border-border pt-4">{art.facts.map((fact) => <div key={fact.label}><dd className={cn(huge, 'text-[30px] leading-9')}>{fact.value}</dd><dt className={note}>{fact.label}</dt></div>)}</dl>;
  if (art.kind === 'bars' && art.groups) {
    return (
      <div role="img" aria-label={art.words} className="flex gap-4">
        {art.groups.map((group) => (
          <div key={group.label} className="min-w-0 flex-1">
            <div className="flex h-36 items-end gap-1.5">{group.bars.map((bar, place) => <div key={place} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"><span className="text-xs tabular-nums">{bar.text}</span><span className="w-full max-w-14 rounded-t bg-primary" style={{ height: `${bar.share * 82}%` }} /></div>)}</div>
            <div className="flex gap-1.5 border-t border-border pt-1.5 text-xs text-muted-foreground">{group.label ? group.label : group.bars.map((bar, place) => <span key={place} className="min-w-0 flex-1 text-center">{bar.label}</span>)}</div>
          </div>
        ))}
      </div>
    );
  }
  if (art.kind === 'line' && art.line) {
    const { points, low, high, from, to: upTo } = art.line;
    const spots = points.map((point, place) => [8 + (place * 334) / Math.max(1, points.length - 1), 92 - point * 84] as const);
    return (
      <div>
        <svg role="img" aria-label={art.words} viewBox="0 0 350 100" className="w-full max-w-xl">
          {low !== null && high !== null ? <rect x={0} y={92 - high * 84} width={350} height={Math.max(2, (high - low) * 84)} rx={6} fill="hsl(var(--primary))" opacity={0.22} /> : null}
          <polyline points={spots.map((spot) => spot.join(',')).join(' ')} fill="none" stroke="hsl(var(--primary))" strokeWidth={2.5} strokeLinejoin="round" />
          {spots.map(([x, y], place) => <circle key={place} cx={x} cy={y} r={place === spots.length - 1 ? 6 : 4} fill={place === spots.length - 1 ? 'hsl(var(--foreground))' : 'hsl(var(--primary))'} />)}
        </svg>
        <div className="flex max-w-xl justify-between text-xs text-muted-foreground"><span>{from}</span><span>{upTo}</span></div>
      </div>
    );
  }
  if (art.kind === 'split' && art.split) {
    return (
      <div className="space-y-3">
        <div aria-hidden="true" className="flex h-7 gap-0.5 overflow-hidden rounded-lg">{art.split.map((part, place) => <span key={part.label} style={{ flex: `${part.share} 1 0`, background: BANDS[place] }} />)}</div>
        <dl>{art.split.map((part, place) => <div key={part.label} className="flex min-h-8 items-center gap-3 text-sm"><span aria-hidden="true" className="h-3.5 w-3.5 rounded border border-primary/50" style={{ background: BANDS[place] }} /><dt className="flex-1">{part.label}</dt><dd className="tabular-nums">{part.text}</dd></div>)}</dl>
      </div>
    );
  }
  if (art.kind === 'heat' && art.heat) return <Heat squares={art.heat.squares} words={art.words} />;
  if (art.kind === 'together' && art.together) return <Together data={art.together} />;
  return null;
}
