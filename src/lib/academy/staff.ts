import { dayText, roleLabel } from './rules';
import { teamRoleLabel } from './squads';

/** Who works with each team, and everyone at the academy: the words, free of any screen, for the website and the phone alike. */

export interface TeamPerson { teamId: string; id: string; name: string; roles: string[] }
interface Squad { id: string; name: string }
export interface StaffPerson {
  id: string;
  name: string;
  photo: string | null;
  /** Only for whoever leads the academy, and for the person themselves. */
  email: string | null;
  phone: string | null;
  /** Squads is null for a role that covers every squad. */
  roles: { role: string; until: string | null; squads: Squad[] | null }[];
  /** Jobs held with one team, given on that team's own page. */
  jobs: (Squad & { role: string })[];
}

/** Most senior first. Roles not here come last, in the order they arrive. */
const order = ['head_of_academy', 'academy_admin', 'team_manager', 'manager', 'team_assistant_manager', 'assistant_manager', 'academy_coach', 'team_coach', 'coach', 'assistant_coach', 'physio', 'academy_welfare_officer', 'welfare_officer',
  'education_officer', 'psychologist', 'nutritionist', 'analyst', 'scout', 'academy_staff', 'staff', 'team_helper', 'helper'];
const place = (role: string) => (order.indexOf(role) + 1 || order.length + 1);
const plain: Record<string, string> = { manager: 'Manager', assistant_manager: 'Assistant manager', coach: 'Coach', assistant_coach: 'Assistant coach', staff: 'Other staff', team_helper: 'Helper', helper: 'Helper' };
export const staffRoleLabel = (role: string): string => roleLabel[role] ?? teamRoleLabel[role] ?? plain[role] ?? (role.charAt(0).toUpperCase() + role.slice(1)).replace(/_/g, ' ');

/** Someone's roles in words, most senior first, with two names for one thing said once. */
export const roleWords = (roles: readonly string[]): string => [...new Set([...roles].sort((a, b) => place(a) - place(b)).map(staffRoleLabel))].join(', ');
const senior = (roles: readonly string[]) => Math.min(order.length + 1, ...roles.map(place));
/** The people who work with one team, most senior first. */
export const peopleWith = (people: readonly TeamPerson[], teamId: string): TeamPerson[] =>
  people.filter((person) => person.teamId === teamId).sort((a, b) => senior(a.roles) - senior(b.roles) || a.name.localeCompare(b.name));

export interface Duty { what: string; where: string }
/** Each thing a person does and for which squads: an academy role, or a job with a team. */
export function duties(person: Pick<StaffPerson, 'roles' | 'jobs'>): Duty[] {
  const found = new Map<string, { role: string; what: string; where: string[] }>();
  const add = (role: string, until: string | null, where: string[]) => {
    const what = `${staffRoleLabel(role)}${until ? `, until ${dayText(until, true)}` : ''}`;
    const entry = found.get(what) ?? { role, what, where: [] };
    found.set(what, { ...entry, where: [...new Set([...entry.where, ...where])] });
  };
  for (const { role, until, squads } of person.roles) add(role, until, squads ? squads.map((squad) => squad.name) : [role === 'scout' ? '' : 'Every squad']);
  for (const job of person.jobs) add(job.role, null, [job.name]);
  return [...found.values()].sort((a, b) => place(a.role) - place(b.role)).map(({ what, where }) => ({ what, where: where.includes('Every squad') ? 'Every squad' : where.filter(Boolean).join(', ') }));
}
export const worksWith = (person: Pick<StaffPerson, 'roles' | 'jobs'>, teamId: string): boolean =>
  person.jobs.some((job) => job.id === teamId) || person.roles.some((role) => role.role !== 'scout' && (role.squads === null || role.squads.some((squad) => squad.id === teamId)));
/** The whole list, most senior first. */
export const inOrder = (people: readonly StaffPerson[]): StaffPerson[] => {
  const first = (person: StaffPerson) => senior([...person.roles, ...person.jobs].map((entry) => entry.role));
  return [...people].sort((a, b) => first(a) - first(b) || a.name.localeCompare(b.name));
};
export const initials = (name: string): string => name.split(/\s+/).filter(Boolean).map((word) => word.charAt(0)).filter((_, at, all) => at === 0 || at === all.length - 1).join('').toUpperCase();
export const staffNote = (head: boolean): string =>
  head ? 'Phone numbers come from each person\'s own details in Origin. Only the academy leaders see phone numbers and emails.' : 'Ask the head of academy or the administrator for contact details.';
