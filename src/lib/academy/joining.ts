import type { PermissionKind, PermissionState } from '@/lib/media';

/** The joining form: what a family tells an academy when a player joins, and checks each season. The database decides who reads what. */
export const joiningParts = ['details', 'contacts', 'health', 'permission', 'kit', 'documents'] as const;
export type JoiningPart = (typeof joiningParts)[number];
export type PartState = 'todo' | 'check' | 'done';
export const partLabel: Record<JoiningPart, string> = {
  details: 'Name and birthday', contacts: 'Who to call', health: 'Health and food', permission: 'Permission', kit: 'Kit sizes', documents: 'To read and agree',
};
export const PRIVACY = {
  contacts: 'Only staff who look after players can read this: coaches, the physio, the wellbeing officer and the head of academy. It is deleted 28 days after a player leaves.',
  // Conditions and treatment are the player's medical notes, kept with the player and shown to the same staff wherever they are read.
  health: "Only staff who look after players can read this: coaches, the physio, the wellbeing officer and the head of academy. Conditions and medicines stay with your child's record at the club. The rest is deleted 28 days after they leave.",
} as const;

export interface JoiningAnswers {
  born: string | null; wrong: string | null;
  oneName: string | null; oneWho: string | null; onePhone: string | null; twoName: string | null; twoWho: string | null; twoPhone: string | null;
  conditions: string | null; treatment: string | null; dietary: string | null; treatmentOk: boolean | null;
  myName: string | null; myPhone: string | null;
  permissions: { kind: PermissionKind; state: PermissionState; mine: boolean | null }[];
  kit: { name: string; sizes: string[]; size: string | null }[];
  documents: { id: string; title: string; body: string; link: string | null; agreed: boolean }[];
}
export interface Joiner {
  player: string; name: string; teamId: string; team: string; academy: string; self: boolean; mayAnswer: boolean;
  parts: { part: JoiningPart; state: PartState }[];
  answers: JoiningAnswers | null;
}
/** What one player's family still has to do. A player under 18, and the parent of an adult, have nothing to do. */
export const leftOf = (joiner: Pick<Joiner, 'mayAnswer' | 'parts'>): JoiningPart[] => (joiner.mayAnswer ? joiner.parts.filter((entry) => entry.state !== 'done').map((entry) => entry.part) : []);
/** Nothing was missed last season, so one press can say that nothing has changed. */
export const onlyToCheck = (joiner: Pick<Joiner, 'parts'>): boolean => joiner.parts.some((entry) => entry.state === 'check') && !joiner.parts.some((entry) => entry.state === 'todo');
export const stateText: Record<PartState, string> = { todo: 'To do', check: 'Check for this season', done: 'Done' };
export const leftText = (left: number): string => (left === 0 ? 'All done' : `${left} ${left === 1 ? 'thing' : 'things'} to do`);

/** One player on the staff's list. */
export interface JoiningRow {
  player: string; name: string; teamId: string; team: string; linked: boolean; missing: JoiningPart[]; toCheck: JoiningPart[]; wrong: string | null; remindedAt: string | null; mayOpen: boolean;
}
export const finished = (row: Pick<JoiningRow, 'missing' | 'toCheck'>): boolean => row.missing.length + row.toCheck.length === 0;
export const listText = (parts: JoiningPart[]): string => parts.map((part) => partLabel[part].toLowerCase()).join(', ');
/** Players nobody can be rung about come first, then the least finished. */
export function mostUrgent(rows: JoiningRow[]): JoiningRow[] {
  const weight = (row: JoiningRow) => (row.missing.includes('contacts') ? 100 : 0) + row.missing.length * 10 + row.toCheck.length + (row.wrong ? 1 : 0);
  return [...rows].sort((a, b) => weight(b) - weight(a) || a.name.localeCompare(b.name));
}
export const joiningSummary = (rows: JoiningRow[]) => ({
  finished: rows.filter(finished).length, people: rows.length,
  noContact: rows.filter((row) => row.missing.includes('contacts')).length,
  unlinked: rows.filter((row) => !row.linked).length,
  canRemind: rows.filter((row) => row.linked && !finished(row)).length,
});

/** One player's answers, as staff who look after them read them. */
export interface JoiningCard {
  player: string; contactsAt: string | null; oneName: string | null; oneWho: string | null; onePhone: string | null; twoName: string | null; twoWho: string | null; twoPhone: string | null;
  healthAt: string | null; conditions: string | null; treatment: string | null; dietary: string | null; treatmentOk: boolean | null;
  permissions: { kind: PermissionKind; state: PermissionState }[];
  adults: { name: string; email: string | null; phone: string | null }[];
}
export const contactsOf = (card: Pick<JoiningCard, 'oneName' | 'oneWho' | 'onePhone' | 'twoName' | 'twoWho' | 'twoPhone'>): { name: string; who: string | null; phone: string }[] =>
  [{ name: card.oneName, who: card.oneWho, phone: card.onePhone }, { name: card.twoName, who: card.twoWho, phone: card.twoPhone }].filter((entry): entry is { name: string; who: string | null; phone: string } => !!entry.name && !!entry.phone);
/** An empty health note means "nothing" only when a family has said so. */
export const healthText = (card: Pick<JoiningCard, 'conditions' | 'healthAt'>): string => card.conditions ?? (card.healthAt ? 'The family say there is nothing to tell you.' : 'Not answered yet, so ask them.');
export const treatmentText = (card: Pick<JoiningCard, 'treatmentOk'>): string =>
  card.treatmentOk === null ? 'Urgent treatment: not answered yet.' : card.treatmentOk ? 'Staff may agree to urgent treatment if nobody can be reached.' : "Staff may not agree to urgent treatment. Keep trying the family.";
export const telLink = (phone: string): string => `tel:${phone.replace(/[^\d+]/g, '')}`;
