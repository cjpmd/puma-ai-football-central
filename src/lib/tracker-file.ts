/** Reads the spreadsheet a GPS vest supplier exports. Suppliers name and order their columns as they like, so staff confirm what each one is. */
export const suppliers = ['catapult', 'statsports', 'playerdata', 'other'] as const;
export type Supplier = (typeof suppliers)[number];
export const supplierLabel: Record<Supplier, string> = { catapult: 'Catapult or PlayerTek', statsports: 'STATSports', playerdata: 'PlayerData', other: 'Another' };

export const measures = ['minutes', 'distance', 'highSpeed', 'sprintDistance', 'sprints', 'topSpeed'] as const;
export type Measure = (typeof measures)[number];
export const measureLabel: Record<Measure, string> = { minutes: 'Minutes', distance: 'Distance', highSpeed: 'High-speed distance', sprintDistance: 'Sprint distance', sprints: 'Number of sprints', topSpeed: 'Top speed' };
export const units = { minutes: ['min', 'h:m:s', 'sec'], distance: ['m', 'km', 'yd', 'mi'], highSpeed: ['m', 'km', 'yd', 'mi'], sprintDistance: ['m', 'km', 'yd', 'mi'], sprints: [''], topSpeed: ['km/h', 'm/s', 'mph'] } as const satisfies Record<Measure, readonly string[]>;

export interface Column { index: number; unit: string }
export interface Layout { name: number | null; surname: number | null; columns: Partial<Record<Measure, Column>> }
export interface Row { name: string; values: Partial<Record<Measure, number>>; problems: string[] }

/** The words in a file. Excel also saves UTF-16 and, for a CSV on Windows, an older alphabet that would spoil a name like Seán. */
export function readText(bytes: ArrayBuffer): string {
  const [first, second] = new Uint8Array(bytes);
  if (first === 0xff && second === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (first === 0xfe && second === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Comma, semicolon or tab, with quoted cells. Lines above the headings are kept: `headingLine` finds the headings. */
export function readTable(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const first = clean.split(/\r?\n/).slice(0, 20).join('\n');
  const count = (mark: string) => first.split(mark).length;
  const mark = [',', ';', '\t'].reduce((best, next) => (count(next) > count(best) ? next : best));
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let at = 0; at < clean.length; at++) {
    const c = clean[at]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (clean[at + 1] === '"') { cell += '"'; at++; }
      else quoted = false;
    } else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; }
    else if (c === mark) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && clean[at + 1] === '\n') at++;
      row.push(cell.trim()); cell = '';
      if (row.some((entry) => entry !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some((entry) => entry !== '')) rows.push(row);
  return rows;
}

const plain = (heading: string) => heading.toLowerCase().replace(/[_\-/().[\]#]+/g, ' ').replace(/\s+/g, ' ').trim();
const patterns: [Measure, RegExp][] = [
  ['sprintDistance', /^(total )?sprint(ing)? dist/],
  ['sprints', /^(number of |no |total )?sprints?( count| efforts?| number)?$|^sprint efforts/],
  ['highSpeed', /^(total )?high ?(speed|intensity)( run(ning)?)?( dist(ance)?)?( (m|km|yd|yds|mi|miles|metres|meters))?$|^hs[rd]( dist(ance)?)?( (m|km|yd|yds|mi|miles|metres|meters))?$/],
  ['topSpeed', /(top|max(imum)?|peak) (speed|vel)/],
  ['distance', /^(total |overall )?distance( total| covered)?( (m|km|yd|yds|mi|miles|metres|meters))?$/],
  ['minutes', /^(total )?(duration|minutes|mins|time on pitch|playing time|total time|session time)( |$)|^time (h+:m+|mins?$|minutes$)/],
];
const unitIn = (measure: Measure, heading: string): string => {
  const text = heading.toLowerCase();
  if (measure === 'topSpeed') return /m\s?\/\s?s|ms-1|m s-1/.test(text) ? 'm/s' : /mph|mi\/h/.test(text) ? 'mph' : 'km/h';
  if (measure === 'minutes') return /\bsec|\(s\)/.test(text) ? 'sec' : /h+:m+/.test(text) ? 'h:m:s' : 'min';
  if (measure === 'sprints') return '';
  return /\bkm\b/.test(text) ? 'km' : /\byds?\b|yards/.test(text) ? 'yd' : /\bmi\b|miles/.test(text) ? 'mi' : 'm';
};

/** The line that looks most like headings, among the first twenty: some suppliers put the session's details above it. */
export function headingLine(table: string[][]): number {
  const score = (row: string[]) => row.filter((cell) => patterns.some(([, pattern]) => pattern.test(plain(cell))) || /\b(name|player|athlete)\b/.test(plain(cell))).length;
  let best = 0;
  table.slice(0, 20).forEach((row, at) => { if (score(row) > score(table[best] ?? [])) best = at; });
  return best;
}

/** A first guess at what each column is. Staff see it and change it before anything is read. */
export function guessLayout(headings: string[]): Layout {
  const texts = headings.map(plain);
  const find = (pattern: RegExp) => { const at = texts.findIndex((text) => pattern.test(text)); return at < 0 ? null : at; };
  const surname = find(/^(last|sur|family) ?name$/);
  const name = find(/^(player|athlete)( name)?$|^(full |display )?name$/) ?? find(/^(first|given) ?name$/) ?? find(/\b(player|athlete|name)\b/);
  const columns: Layout['columns'] = {};
  for (const [measure, pattern] of patterns) {
    const at = texts.findIndex((text, index) => pattern.test(text) && !Object.values(columns).some((column) => column.index === index) && !/per min|\/ ?min|%|percent|rate/.test(headings[index]!.toLowerCase()));
    if (at >= 0) columns[measure] = { index: at, unit: unitIn(measure, headings[at]!) };
  }
  return { name, surname: surname !== name ? surname : null, columns };
}

const limits: Record<Measure, number> = { minutes: 300, distance: 30_000, highSpeed: 30_000, sprintDistance: 30_000, sprints: 500, topSpeed: 45 };
const factor: Record<string, number> = { m: 1, km: 1000, yd: 0.9144, mi: 1609.344, 'km/h': 1, 'm/s': 3.6, mph: 1.609344, min: 1, sec: 1 / 60, '': 1 };

export function readNumber(cell: string, unit: string): number | null {
  const text = cell.trim();
  if (unit === 'h:m:s' || /^\d+:\d{2}(:\d{2})?$/.test(text)) {
    const parts = text.split(':').map(Number);
    if (parts.length < 2 || parts.some((part) => !Number.isFinite(part))) return null;
    const [hours, minutes, seconds] = parts.length === 3 ? (parts as [number, number, number]) : [0, parts[0]!, parts[1]!];
    return hours * 60 + minutes + seconds / 60;
  }
  // "4,512.6" and "4.512,6" are both written; a lone comma with one or two figures after it is a decimal point.
  const figures = /,\d{1,2}$/.test(text) ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(figures)) return null;
  return Number(figures) * (factor[unit] ?? 1);
}

const skipped = /^(total|totals|average|averages|avg|mean|team( average| total)?|squad( average| total)?|min|max|std ?dev.*)$/i;

/** Every player's line, with anything odd said beside it. Lines that sum up the squad are left out. */
export function readRows(table: string[][], heading: number, layout: Layout): Row[] {
  if (layout.name === null) return [];
  const read = table.slice(heading + 1).flatMap((cells) => {
    const name = [cells[layout.name!], layout.surname === null ? '' : cells[layout.surname]].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (!name || skipped.test(name)) return [];
    const values: Row['values'] = {};
    const problems: string[] = [];
    for (const measure of measures) {
      const column = layout.columns[measure];
      const cell = column && cells[column.index];
      if (!column || !cell || /^(-|n\/?a|null)$/i.test(cell)) continue;
      const value = readNumber(cell, column.unit);
      if (value === null) problems.push(`${measureLabel[measure]} isn't a number: "${cell.slice(0, 20)}"`);
      else if (value < 0 || value > limits[measure]) problems.push(`${measureLabel[measure]} looks wrong. Check the unit.`);
      else if (measure !== 'minutes' || value > 0) values[measure] = measure === 'sprints' ? Math.round(value) : Math.round(value * 10) / 10;
    }
    const { distance = Infinity, highSpeed = 0, sprintDistance = 0 } = values;
    if (highSpeed > distance || sprintDistance > distance) problems.push('Sprint or high-speed distance is more than the total.');
    if (!measures.some((measure) => measure !== 'minutes' && values[measure] !== undefined) && problems.length === 0) problems.push('Nothing was recorded.');
    return [{ name, values, problems }];
  });
  const times = (name: string) => read.filter((row) => row.name === name).length;
  return read.map((row) => (times(row.name) > 1 ? { ...row, problems: [...row.problems, 'This name is in the file more than once. Export one line for each player.'] } : row));
}

const bare = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').split(' ').filter(Boolean).sort().join(' ');
/** A value with its unit, as Origin keeps it. */
export function measured(measure: Measure, value: number): string {
  const name = measureLabel[measure].toLowerCase();
  return `${name} ${value}${measure === 'topSpeed' ? ' km/h' : measure === 'minutes' || measure === 'sprints' ? '' : ' m'}`;
}

/** Whether more than one player goes by a file's name, so staff have to say which. */
export const sharesName = (name: string, players: readonly { name: string }[]): boolean => players.filter((player) => bare(player.name) === bare(name)).length > 1;

/** Who a name in the file probably is: whoever staff matched it to before, or the one player with that whole name. Staff check either. */
export function suggestPlayer(name: string, players: readonly { id: string; name: string }[], known: readonly { name: string; player: string }[]): { id: string; sure: boolean } | null {
  const before = known.find((entry) => entry.name === name);
  if (before && players.some((player) => player.id === before.player)) return { id: before.player, sure: true };
  const same = players.filter((player) => bare(player.name) === bare(name));
  return same.length === 1 ? { id: same[0]!.id, sure: false } : null;
}
