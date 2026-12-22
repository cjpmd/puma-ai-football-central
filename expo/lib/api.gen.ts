// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

export interface DeleteAccountOutput {
  deleted: boolean;
}
/** Deletes the signed-in person's account. Club records stay, without naming them. */
export function deleteAccount(): Promise<DeleteAccountOutput> {
  return api.delete<DeleteAccountOutput>(`/api/public/account`);
}

export interface FindTeamByCodeInput {
  code: string;
}
export interface FindTeamByCodeOutput {
  teamId: string;
  teamName: string;
  clubName: string | null;
  expired: boolean;
}
/** The team a join code belongs to, so the person can check it before joining */
export function findTeamByCode(input: FindTeamByCodeInput): Promise<FindTeamByCodeOutput> {
  return api.get<FindTeamByCodeOutput>(`/api/public/join` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetAppLinksOutput {
  resetPasswordUrl: string;
  privacyUrl: string;
  siteUrl: string;
}
/** Pages of the Origin Sports website the phone app sends people to */
export function getAppLinks(): Promise<GetAppLinksOutput> {
  return api.get<GetAppLinksOutput>(`/api/public/links`);
}

export interface GetFixtureInput {
  id: string;
}
export interface GetFixtureOutput {
  fixture: {
    id: string;
    teamId: string;
    isMatch: boolean;
    typeLabel: string;
    title: string;
    opponent: string | null;
    date: string;
    startTime: string | null;
    endTime: string | null;
    meetTime: string | null;
    home: boolean | null;
    place: string | null;
    kit: string | null;
    notes: string | null;
    replies: {
      key: string;
      playerId: string | null;
      name: string;
      going: boolean | null;
    }[];
    scores: {
      label: string | null;
      scored: number;
      conceded: number;
    }[];
  };
  squadReplies: {
    going: number;
    out: number;
    waiting: number;
  } | null;
}
/** One event, with how the squad has replied when the caller is staff of its team */
export function getFixture(input: GetFixtureInput): Promise<GetFixtureOutput> {
  const { id, ...rest } = input;
  return api.get<GetFixtureOutput>(`/api/public/fixtures/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetMeOutput {
  id: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  teams: {
    id: string;
    name: string;
    logoUrl: string | null;
    role: string;
    isStaff: boolean;
  }[];
  players: {
    id: string;
    name: string;
    squadNumber: number;
    teamId: string;
  }[];
}
/** The signed-in person, their teams and the players linked to their account */
export function getMe(): Promise<GetMeOutput> {
  return api.get<GetMeOutput>(`/api/public/me`);
}

export interface GetPrivacyPolicyOutput {
  updated: string;
  url: string;
  sections: {
    heading: string;
    paragraphs: string[];
  }[];
}
/** The Origin Sports privacy policy, the same text the website shows at /privacy */
export function getPrivacyPolicy(): Promise<GetPrivacyPolicyOutput> {
  return api.get<GetPrivacyPolicyOutput>(`/api/public/privacy`);
}

export interface GetSquadInput {
  teamId: string;
}
export interface GetSquadOutput {
  players: {
    id: string;
    name: string;
    squadNumber: number;
    goalkeeper: boolean;
    photoUrl: string | null;
  }[];
  record: {
    played: number;
    won: number;
    drawn: number;
    lost: number;
    scored: number;
    conceded: number;
  } | null;
}
/** A team's current players and its record this season */
export function getSquad(input: GetSquadInput): Promise<GetSquadOutput> {
  return api.get<GetSquadOutput>(`/api/public/squad` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface JoinTeamInput {
  teamCode: string;
  as: "parent" | "player" | "staff";
  playerCode?: string;
}
export interface JoinTeamOutput {
  teamName: string;
  pending: boolean;
  playerName: string | null;
}
/** Joins a team with its code: a parent or player links to a player with that player's code, staff ask the team to approve them */
export function joinTeam(input: JoinTeamInput): Promise<JoinTeamOutput> {
  return api.post<JoinTeamOutput>(`/api/public/join`, input);
}

export interface ListFixturesInput {
  teamId: string;
}
export interface ListFixturesOutput {
  upcoming: {
    id: string;
    teamId: string;
    isMatch: boolean;
    typeLabel: string;
    title: string;
    opponent: string | null;
    date: string;
    startTime: string | null;
    endTime: string | null;
    meetTime: string | null;
    home: boolean | null;
    place: string | null;
    kit: string | null;
    notes: string | null;
    replies: {
      key: string;
      playerId: string | null;
      name: string;
      going: boolean | null;
    }[];
    scores: {
      label: string | null;
      scored: number;
      conceded: number;
    }[];
  }[];
  recent: {
    id: string;
    teamId: string;
    isMatch: boolean;
    typeLabel: string;
    title: string;
    opponent: string | null;
    date: string;
    startTime: string | null;
    endTime: string | null;
    meetTime: string | null;
    home: boolean | null;
    place: string | null;
    kit: string | null;
    notes: string | null;
    replies: {
      key: string;
      playerId: string | null;
      name: string;
      going: boolean | null;
    }[];
    scores: {
      label: string | null;
      scored: number;
      conceded: number;
    }[];
  }[];
}
/** A team's coming events with the caller's availability replies, and its recent matches */
export function listFixtures(input: ListFixturesInput): Promise<ListFixturesOutput> {
  return api.get<ListFixturesOutput>(`/api/public/fixtures` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface RegisterPushDeviceInput {
  token: string;
  platform: "ios" | "android";
  appId?: string;
  deviceName?: string;
}
export interface RegisterPushDeviceOutput {
  registered: boolean;
}
/** Saves this phone's notification address against the signed-in account */
export function registerPushDevice(input: RegisterPushDeviceInput): Promise<RegisterPushDeviceOutput> {
  return api.post<RegisterPushDeviceOutput>(`/api/public/devices`, input);
}

export interface SetAvailabilityInput {
  eventId: string;
  playerId?: string | null;
  going: boolean | null;
}
export interface SetAvailabilityOutput {
  going: boolean | null;
}
/** Saves whether a linked player, or the caller as staff, is going to an event */
export function setAvailability(input: SetAvailabilityInput): Promise<SetAvailabilityOutput> {
  return api.post<SetAvailabilityOutput>(`/api/public/availability`, input);
}

export interface UnregisterPushDeviceInput {
  token: string;
}
export interface UnregisterPushDeviceOutput {
  registered: boolean;
}
/** Stops notifications to this phone for the signed-in account */
export function unregisterPushDevice(input: UnregisterPushDeviceInput): Promise<UnregisterPushDeviceOutput> {
  return api.delete<UnregisterPushDeviceOutput>(`/api/public/devices` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}
