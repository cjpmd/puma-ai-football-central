import { NameDisplayOption } from '@/types/team';

/** How players read everywhere, and what a team that has never chosen shows when picking a team: first names only. */
export const DEFAULT_NAME_DISPLAY: NameDisplayOption = 'firstName';

const NAME_DISPLAYS: readonly NameDisplayOption[] = ['firstName', 'surname', 'fullName', 'initials'];

/** A stored setting as one of the four choices; anything else, or nothing, is the default. */
export const nameDisplayOf = (stored: unknown): NameDisplayOption =>
  NAME_DISPLAYS.find((option) => option === stored) ?? DEFAULT_NAME_DISPLAY;

export const formatPlayerName = (fullName: string, displayOption: NameDisplayOption = DEFAULT_NAME_DISPLAY): string => {
  const nameParts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (nameParts.length === 0) return 'Unknown Player';

  const first = nameParts[0]!;
  const last = nameParts[nameParts.length - 1]!;
  switch (displayOption) {
    case 'surname':
      return last;
    case 'fullName':
      return nameParts.join(' ');
    case 'initials':
      return nameParts.length === 1 ? `${first.charAt(0).toUpperCase()}.` : `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
    default:
      return first;
  }
};

/**
 * How each player of one squad is shown, by id. Two players who would read the same are told apart by one more initial:
 * "Rory S" and "Rory M" where first names are shown, "Smith R" and "Smith J" where surnames are.
 */
export const squadNames = (players: readonly { id: string; name: string }[], displayOption: NameDisplayOption): Map<string, string> => {
  const plain = players.map((player) => ({ player, shown: formatPlayerName(player.name, displayOption) }));
  const count = new Map<string, number>();
  for (const { shown } of plain) count.set(shown.toLowerCase(), (count.get(shown.toLowerCase()) ?? 0) + 1);
  return new Map(
    plain.map(({ player, shown }) => {
      const parts = player.name.trim().split(/\s+/).filter(Boolean);
      const other = displayOption === 'firstName' ? parts[parts.length - 1] : displayOption === 'surname' ? parts[0] : undefined;
      const twin = (count.get(shown.toLowerCase()) ?? 0) > 1 && parts.length > 1 && other;
      return [player.id, twin ? `${shown} ${other.charAt(0).toUpperCase()}` : shown];
    }),
  );
};

/**
 * Utility function to get the first name from a full name
 * @param fullName - The complete name string
 * @returns The first name only
 */
export const getFirstName = (fullName: string): string => {
  if (!fullName) return '';
  
  const nameParts = fullName.trim().split(' ');
  return nameParts[0] || '';
};

/**
 * Get a personalized greeting for the user
 * @param profile - User profile containing name
 * @param userEmail - Fallback email if name is not available
 * @param defaultGreeting - Default greeting if neither name nor email is available
 * @returns Personalized greeting string
 */
export const getPersonalizedGreeting = (
  profile: { name?: string } | null, 
  userEmail?: string, 
  defaultGreeting: string = 'there'
): string => {
  if (profile?.name) {
    const firstName = getFirstName(profile.name);
    return firstName || defaultGreeting;
  }
  
  if (userEmail) {
    // Extract name from email if no profile name (e.g., "john.doe@email.com" -> "John")
    const emailName = userEmail.split('@')[0]!;
    const firstName = emailName.split('.')[0]!;
    return firstName.charAt(0).toUpperCase() + firstName.slice(1);
  }
  
  return defaultGreeting;
};