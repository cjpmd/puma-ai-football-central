import { z } from 'zod/v4';

/**
 * How an academy screen is described to the phone app. The server fills it in and the phone draws it with its own controls,
 * so both apps follow one set of rules and an installed app shows new academy areas without an update.
 */

const text = z.string().nullable();
export const screenNames = [
  'overview', 'meeting', 'notices', 'training', 'report', 'teams', 'joining', 'fixtures', 'callups', 'yearmove', 'players', 'playing', 'video', 'mind', 'school', 'growth', 'late', 'tests', 'injuries', 'food', 'season', 'steps', 'recruitment', 'wellbeing', 'staff', 'coaches', 'checks', 'curriculum', 'standards', 'settings',
  // One person or thing, opened from a list.
  'player', 'review', 'injury', 'prospect', 'leaver', 'coach', 'passport',
  // One age group's list, from the curriculum.
  'agelist',
  // One notice, and who it has reached.
  'notice',
  // One player's joining answers.
  'joiner',
  // Recruitment, in parts.
  'visits', 'early', 'needs', 'scouts', 'balance',
  // One team, and choosing players from other squads for one match or session.
  'team', 'fixture', 'callup',
  // The phone's own screen for telling a wellbeing officer.
  'concern',
  // The phone's own screen for picking a match's team. An app from before it doesn't know the way.
  'selection',
] as const;
export type ScreenName = (typeof screenNames)[number];

const Option = z.object({ value: z.string(), label: z.string() });
export const Field = z.object({
  key: z.string(),
  label: z.string(),
  hint: text,
  kind: z.enum(['text', 'long', 'number', 'email', 'phone', 'link', 'date', 'time', 'choice', 'tick', 'people']),
  /** What it starts as. A tick is "yes" or empty, and people are ids with commas between. */
  value: z.string(),
  needed: z.boolean(),
  max: z.number().nullable(),
  options: z.array(Option),
  /** Shown only while another field holds one of these. */
  when: z.object({ key: z.string(), is: z.array(z.string()) }).nullable(),
});
export type Field = z.infer<typeof Field>;
export const Form = z.object({
  title: z.string(),
  note: text,
  submit: z.string(),
  action: z.string(),
  /** Sent back with the answers as they are. */
  fixed: z.record(z.string(), z.string()),
  fields: z.array(Field),
  /** Stay on the form and move on to the next person, for measuring a squad in one go. */
  next: text,
  /** A button that fills an empty field, such as a drafted review. */
  helper: z.object({ label: z.string(), note: z.string(), action: z.string(), into: z.string() }).nullable(),
});
export type Form = z.infer<typeof Form>;
export const Button = z.object({
  label: z.string(),
  tone: z.enum(['main', 'plain', 'danger']),
  /** A name, not a fixed list, so that an installed app can open an area added after it was built. */
  go: z.object({ screen: z.string(), id: text }).nullable(),
  form: Form.nullable(),
  act: z.object({ action: z.string(), fixed: z.record(z.string(), z.string()), /** Asked before it is done. */ confirm: text }).nullable(),
  link: text,
});
export type Button = z.infer<typeof Button>;
export const Row = z.object({
  key: z.string(),
  title: z.string(),
  lines: z.array(z.string()),
  tags: z.array(z.object({ text: z.string(), tone: z.enum(['plain', 'good', 'warn', 'bad']) })),
  /** From 0 to 1, with a mark to compare it with. */
  bar: z.object({ share: z.number(), mark: z.number().nullable() }).nullable(),
  buttons: z.array(Button),
  /** Which choice at the top of the section it belongs to. Always shown when it has none. */
  on: z.number().optional(),
  /** A number worth reading at a glance, drawn large at the end. */
  value: z.string().optional(),
  /** This time (`at`) against a player's own usual, each from 0 to 1 along a line. */
  range: z.object({ at: z.number(), from: z.number(), to: z.number() }).optional(),
});
export type Row = z.infer<typeof Row>;
const Squares = z.object({ part: z.number(), squares: z.array(z.number()) });
/**
 * Something drawn rather than listed. An app that doesn't know a `kind` leaves it out, so a new kind never breaks an old app.
 * `words` is read out in place of the drawing.
 */
export const Art = z.object({
  kind: z.string(),
  words: z.string(),
  on: z.number().optional(),
  /** kind `big`: one large number, and how it sits in the usual range. */
  big: z.object({ value: z.string(), unit: z.string(), label: z.string(), said: z.string() }).optional(),
  range: z.object({ at: z.number(), from: z.number(), to: z.number() }).optional(),
  note: z.string().optional(),
  /** kind `facts`: a few numbers side by side. */
  facts: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
  /** kind `bars`: groups of bars, each `share` from 0 to 1 high. */
  groups: z.array(z.object({ label: z.string(), bars: z.array(z.object({ share: z.number(), text: z.string(), label: z.string() })) })).optional(),
  /** kind `line`: one number over time, from 0 to 1, with the usual band behind it. */
  line: z.object({ points: z.array(z.number()), low: z.number().nullable(), high: z.number().nullable(), from: z.string(), to: z.string() }).optional(),
  /** kind `split`: one whole in parts, slowest first. */
  split: z.array(z.object({ share: z.number(), label: z.string(), text: z.string() })).optional(),
  /** kind `heat`: seconds in each square, as `ground.ts` lays them out. */
  heat: z.object({ squares: z.array(z.number()), thirds: z.boolean() }).optional(),
  /** kind `together`: everybody's squares, for choosing who to put on the pitch. `sides` is two to compare two choices. */
  together: z.object({
    sides: z.number(), parts: z.array(z.string()), start: z.array(z.array(z.string())),
    players: z.array(z.object({ id: z.string(), shown: z.string(), number: z.string(), detail: z.string(), distance: z.number().nullable(), highSpeed: z.number().nullable(), sprints: z.number().nullable(), topSpeed: z.number().nullable(), ground: z.array(Squares) })),
    pairs: z.array(z.object({ one: z.string(), two: z.string(), part: z.number(), seconds: z.number(), apart: z.number() })),
  }).optional(),
});
export type Art = z.infer<typeof Art>;
export const Section = z.object({
  title: text, note: text, empty: text, rows: z.array(Row), buttons: z.array(Button),
  /** Choices that change what the section shows, such as first half or second. */
  tabs: z.array(z.string()).optional(),
  art: z.array(Art).optional(),
});
export type Section = z.infer<typeof Section>;
export const Screen = z.object({
  title: z.string(),
  detail: text,
  /** Offered when there is more than one, with the one on show. Empty is every squad. */
  squads: z.array(Option),
  squad: z.string(),
  buttons: z.array(Button),
  sections: z.array(Section),
  /** Done once, unseen, when the screen opens; then it is read again. For something that takes a moment to fetch. */
  then: z.object({ action: z.string(), fixed: z.record(z.string(), z.string()) }).optional(),
});
export type Screen = z.infer<typeof Screen>;
export const Done = z.object({
  message: z.string(),
  /** Words to read before going back, such as a concern. */
  show: z.object({ title: z.string(), lines: z.array(z.string()), body: z.string() }).nullable(),
  /** Words for the field a helper fills. */
  fill: text,
  /** Where to go next, when it isn't back. */
  go: z.object({ screen: z.string(), id: z.string() }).nullable(),
  /** A table to send on. */
  table: z.object({ title: z.string(), csv: z.string() }).nullable(),
});
export type Done = z.infer<typeof Done>;
export const Answers = z.record(z.string().max(80), z.string().max(8000));

// Short ways to write the above.
/** What a condition leaves behind when a part isn't wanted. */
type Off = null | false | undefined | '' | 0;
type Tone = Row['tags'][number]['tone'];
export const tag = (words: string, tone: Tone = 'plain') => ({ text: words, tone });
type FieldExtras = Partial<Pick<Field, 'hint' | 'value' | 'needed' | 'max' | 'when'>>;
/** Needed unless it says otherwise. */
export const ask = (kind: Field['kind'], key: string, label: string, extras: FieldExtras & { options?: Field['options'] } = {}): Field => ({ key, label, kind, hint: null, value: '', needed: true, max: null, options: [], when: null, ...extras });
export const maybe = (kind: Field['kind'], key: string, label: string, extras: FieldExtras & { options?: Field['options'] } = {}): Field => ask(kind, key, label, { needed: false, ...extras });
export const pick = (key: string, label: string, options: Field['options'], extras: FieldExtras = {}): Field => ask('choice', key, label, { options, ...extras });
/** Options from a set of labels. */
export const from = (labels: Record<string, string>, keys: readonly string[] = Object.keys(labels)): Field['options'] => keys.map((value) => ({ value, label: labels[value] ?? value }));

const button = (label: string, tone: Button['tone'], part: Partial<Button>): Button => ({ label, tone, go: null, form: null, act: null, link: null, ...part });
export const go = (label: string, screen: ScreenName, id: string | null = null, tone: Button['tone'] = 'plain') => button(label, tone, { go: { screen, id } });
export const press = (label: string, action: string, fixed: Record<string, string>, extras: { tone?: Button['tone']; confirm?: string } = {}) => button(label, extras.tone ?? 'plain', { act: { action, fixed, confirm: extras.confirm ?? null } });
export const visit = (label: string, link: string) => button(label, 'plain', { link });
export const form = (label: string, action: string, title: string, fields: Field[], extras: { tone?: Button['tone']; note?: string; submit?: string; fixed?: Record<string, string>; next?: string; helper?: Form['helper'] } = {}) =>
  button(label, extras.tone ?? 'plain', { form: { title, note: extras.note ?? null, submit: extras.submit ?? 'Save', action, fixed: extras.fixed ?? {}, fields, next: extras.next ?? null, helper: extras.helper ?? null } });

export const row = (key: string, title: string, part: Partial<Omit<Row, 'key' | 'title' | 'lines' | 'tags' | 'buttons'>> & { lines?: (string | Off)[]; tags?: (Row['tags'][number] | Off)[]; buttons?: (Button | Off)[] } = {}): Row => ({
  key, title, bar: part.bar ?? null, ...(part.on === undefined ? {} : { on: part.on }), ...(part.value === undefined ? {} : { value: part.value }), ...(part.range ? { range: part.range } : {}),
  lines: (part.lines ?? []).filter((line): line is string => !!line),
  tags: (part.tags ?? []).filter((entry) => !!entry),
  buttons: (part.buttons ?? []).filter((entry) => !!entry),
});
export const section = (title: string | null, rows: Row[], extras: { note?: string | null; empty?: string; buttons?: (Button | Off)[]; tabs?: string[]; art?: (Art | Off)[] } = {}): Section => ({
  title, rows, ...(extras.tabs ? { tabs: extras.tabs } : {}), ...(extras.art ? { art: extras.art.filter((entry) => !!entry) } : {}), note: extras.note ?? null, empty: extras.empty ?? null, buttons: (extras.buttons ?? []).filter((entry) => !!entry),
});
export const screen = (title: string, sections: (Section | Off)[], extras: { detail?: string | null; buttons?: (Button | Off)[]; squads?: Pick<Screen, 'squads' | 'squad'>; then?: Screen['then'] | null } = {}): Screen => ({
  ...(extras.then ? { then: extras.then } : {}),
  title, detail: extras.detail ?? null, squads: extras.squads?.squads ?? [], squad: extras.squads?.squad ?? '',
  buttons: (extras.buttons ?? []).filter((entry) => !!entry), sections: sections.filter((entry) => !!entry),
});
/** A list joined the way it is said, leaving out what isn't there. */
export const words = (...parts: (string | Off)[]): string => parts.filter(Boolean).join(', ');
