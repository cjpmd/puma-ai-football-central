export type KitPattern =
  | 'solid' | 'stripes' | 'hoops' | 'halves' | 'sash'
  | 'pinstripes' | 'band' | 'chevron' | 'shoulders' | 'fade';
export type KitCollar = 'crew' | 'v';

export interface KitDesign {
  shirtColor: string;
  sleeveColor: string;
  /** @deprecated Use `pattern === 'stripes'` instead. Retained for backwards compatibility on legacy records. */
  hasStripes: boolean;
  stripeColor: string;
  shortsColor: string;
  socksColor: string;
  collarColor?: string;
  pattern?: KitPattern;
  /** Unset on kits saved before it could be chosen: black or white, whichever reads best on the shirt. */
  numberColor?: string;
  collarStyle?: KitCollar;
  /** Unset on kits saved before it could be chosen: a goalkeeper kit is then long-sleeved. */
  longSleeves?: boolean;
}

/**
 * Normalize a stored KitDesign so legacy records (which only have `hasStripes`)
 * map to the new `pattern` field. Always returns a fully-populated object.
 */
export const normalizeKitDesign = (design?: Partial<KitDesign> | null): KitDesign => {
  const shirtColor = design?.shirtColor || '#3b82f6';
  const sleeveColor = design?.sleeveColor || shirtColor;
  const stripeColor = design?.stripeColor || '#ffffff';
  const explicitPattern = design?.pattern;
  const pattern: KitPattern = explicitPattern
    ? explicitPattern
    : design?.hasStripes
    ? 'stripes'
    : 'solid';

  return {
    shirtColor,
    sleeveColor,
    hasStripes: pattern === 'stripes',
    stripeColor,
    shortsColor: design?.shortsColor || '#1e40af',
    socksColor: design?.socksColor || '#1e40af',
    collarColor: design?.collarColor || '#ffffff',
    pattern,
    collarStyle: design?.collarStyle ?? 'crew',
    // Left unset when they were never chosen, so that each place can fall back in its own way.
    ...(design?.numberColor ? { numberColor: design.numberColor } : {}),
    ...(design?.longSleeves !== undefined ? { longSleeves: design.longSleeves } : {}),
  };
};

export interface KitDesigns {
  home: KitDesign;
  away: KitDesign;
  training: KitDesign;
  goalkeeper: KitDesign;
}

export interface KitIcons {
  home: string;
  away: string;
  training: string;
  goalkeeper: string;
}

export interface FAConnection {
  provider: string;
  isConnected: boolean;
  syncEnabled: boolean;
  lastSync?: string;
}

export type NameDisplayOption = 'firstName' | 'surname' | 'fullName' | 'initials';

export type HeaderDisplayType = 'logo_and_name' | 'logo_only' | 'none' | 'custom_image';

export interface Team {
  id: string;
  name: string;
  ageGroup: string;
  seasonStart: string;
  seasonEnd: string;
  clubId?: string;
  yearGroupId?: string; // Year group this team belongs to
  subscriptionType: string;
  gameFormat: string;
  gameDuration?: number; // Added game duration in minutes
  kitIcons: KitIcons;
  logoUrl?: string | null;
  performanceCategories: string[];
  managerName?: string;
  managerEmail?: string;
  managerPhone?: string;
  homeLocation?: string; // Added home location
  homeLatitude?: number; // Added home coordinates
  homeLongitude?: number; // Added home coordinates
  privacySettings?: {
    showScoresToParents: boolean;
    showScoresToPlayers: boolean;
    showPlayerStatsToParents: boolean;
    showPlayerStatsToPlayers: boolean;
  };
  isReadOnly?: boolean;
  kitDesigns?: KitDesigns;
  playerAttributes?: Record<PlayerAttributeGroup, PlayerAttribute[]>;
  faConnection?: FAConnection;
  staff?: TeamStaff[];
  nameDisplayOption?: NameDisplayOption;
  headerDisplayType?: HeaderDisplayType;
  headerImageUrl?: string;
  userRole?: string; // User's primary role in this team (backward compatibility)
  userRoles?: string[]; // All user roles in this team
  createdAt: string;
  updatedAt: string;
}

export interface TeamStaff {
  id: string;
  name: string;
  email: string;
  role: string;
  phone?: string;
  user_id?: string;
  linkingCode?: string;
  pvgChecked?: boolean;
  pvgCheckedBy?: string;
  pvgCheckedAt?: string;
  coachingBadges?: any[];
  certificates?: any[];
  createdAt: string;
  updatedAt: string;
}

export type PlayerAttributeGroup = "goalkeeping" | "mental" | "physical" | "technical";

export interface PlayerAttribute {
  id: string;
  name: string;
  group: PlayerAttributeGroup;
  value: number;
  enabled: boolean;
}

export const DEFAULT_PLAYER_ATTRIBUTES: PlayerAttribute[] = [
  // Goalkeeping
  { id: 'shot_stopping', name: 'Shot Stopping', group: 'goalkeeping', value: 5, enabled: true },
  { id: 'distribution', name: 'Distribution', group: 'goalkeeping', value: 5, enabled: true },
  { id: 'positioning', name: 'Positioning', group: 'goalkeeping', value: 5, enabled: true },
  { id: 'communication', name: 'Communication', group: 'goalkeeping', value: 5, enabled: true },
  
  // Technical
  { id: 'first_touch', name: 'First Touch', group: 'technical', value: 5, enabled: true },
  { id: 'passing', name: 'Passing', group: 'technical', value: 5, enabled: true },
  { id: 'shooting', name: 'Shooting', group: 'technical', value: 5, enabled: true },
  { id: 'dribbling', name: 'Dribbling', group: 'technical', value: 5, enabled: true },
  { id: 'crossing', name: 'Crossing', group: 'technical', value: 5, enabled: true },
  { id: 'tackling', name: 'Tackling', group: 'technical', value: 5, enabled: true },
  { id: 'heading', name: 'Heading', group: 'technical', value: 5, enabled: true },
  
  // Physical
  { id: 'pace', name: 'Pace', group: 'physical', value: 5, enabled: true },
  { id: 'strength', name: 'Strength', group: 'physical', value: 5, enabled: true },
  { id: 'stamina', name: 'Stamina', group: 'physical', value: 5, enabled: true },
  { id: 'agility', name: 'Agility', group: 'physical', value: 5, enabled: true },
  { id: 'balance', name: 'Balance', group: 'physical', value: 5, enabled: true },
  
  // Mental
  { id: 'decision_making', name: 'Decision Making', group: 'mental', value: 5, enabled: true },
  { id: 'concentration', name: 'Concentration', group: 'mental', value: 5, enabled: true },
  { id: 'teamwork', name: 'Teamwork', group: 'mental', value: 5, enabled: true },
  { id: 'leadership', name: 'Leadership', group: 'mental', value: 5, enabled: true },
  { id: 'creativity', name: 'Creativity', group: 'mental', value: 5, enabled: true }
];
