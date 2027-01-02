// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

// An enum value in a response that this build was not generated with reaches screens as this literal.
export const UNKNOWN_ENUM_VALUE = "__unknown__";

interface EnumShape {
  enum?: unknown[];
  props?: Record<string, EnumShape>;
  items?: EnumShape;
  anyOf?: Record<string, EnumShape>;
}

function _knownEnums(value: unknown, shape: EnumShape): unknown {
  if (shape.enum) return shape.enum.includes(value) ? value : UNKNOWN_ENUM_VALUE;
  if (shape.anyOf) {
    const branch = shape.anyOf[value === null ? "null" : Array.isArray(value) ? "array" : typeof value];
    return branch ? _knownEnums(value, branch) : value;
  }
  if (Array.isArray(value)) {
    const items = shape.items;
    return items ? value.map((item) => _knownEnums(item, items)) : value;
  }
  if (value !== null && typeof value === "object" && shape.props) {
    const record = value as Record<string, unknown>;
    for (const [key, prop] of Object.entries(shape.props)) {
      if (Object.prototype.hasOwnProperty.call(record, key)) record[key] = _knownEnums(record[key], prop);
    }
  }
  return value;
}

export interface AddAcademyNoteInput {
  playerId: string;
  body: string;
  audience: "family" | "staff";
  goalId: string | null;
}
export interface AddAcademyNoteOutput {
  saved: boolean;
}
/** A coach's note on an academy player, kept with the staff or shared with the family */
export function addAcademyNote(input: AddAcademyNoteInput): Promise<AddAcademyNoteOutput> {
  return api.post<AddAcademyNoteOutput>(`/api/public/academy-squad`, input);
}

export interface AddTripInput {
  teamId: string;
  plan: {
    name: string;
    destination: string;
    startsOn: string;
    endsOn: string;
    abroad: boolean;
    replyBy: string | null;
    stayName: string | null;
    stayAddress: string | null;
    stayPhone: string | null;
    officerName: string | null;
    officerPhone: string | null;
    homeContactName: string | null;
    homeContactPhone: string | null;
    kitList: string | null;
    info: string | null;
  };
}
export interface AddTripOutput {
  id: string;
}
/** Starts a trip for a team, hidden from families until it is shared */
export function addTrip(input: AddTripInput): Promise<AddTripOutput> {
  return api.post<AddTripOutput>(`/api/public/trips`, input);
}

export interface AskPlayerDataInput {
  action: "ready" | "signIn" | "finish" | "clubs" | "check";
  club?: string;
  team?: string;
  code?: string;
  state?: string;
  pressed?: boolean;
}
export interface AskPlayerDataOutput {
  ready?: boolean;
  address?: string;
  club?: string;
  clubs?: {
    id: string;
    name: string;
    players: number;
  }[];
  arrived?: number;
  more?: boolean;
}
/** A club's PlayerData account: whether the site can connect that club's, signing in, the teams there, and looking for a team's new sessions */
export function askPlayerData(input: AskPlayerDataInput): Promise<AskPlayerDataOutput> {
  return api.post<AskPlayerDataOutput>(`/api/public/playerdata`, input);
}

export interface ChangeAcademyCareInput {
  playerId: string;
  change:
    | {
        kind: "recovery";
        injuryId: string;
        day: string;
        done: "all" | "some" | "none";
        pain: number;
        note: string;
      }
    | {
        kind: "checkin";
        day: string;
        sleep: number;
        energy: number;
        body: number;
        mood: number;
        talkTo: ("coach" | "physio" | "officer") | null;
      }
    | {
        kind: "agree";
        agree: boolean;
      };
}
export interface ChangeAcademyCareOutput {
  saved: boolean;
}
/** What a player or parent sends back: how a day of recovery went, a daily check-in, or a parent's agreement to check-ins. Taking the agreement away deletes past check-ins */
export function changeAcademyCare(input: ChangeAcademyCareInput): Promise<ChangeAcademyCareOutput> {
  return api.post<ChangeAcademyCareOutput>(`/api/public/academy-care`, input);
}

export interface ChangeAcademyGrowingInput {
  playerId: string;
  change:
    | {
        kind: "practice";
        day: string;
        where: "home" | "school" | "grassroots" | "other_sport";
        minutes: number;
        what: string;
      }
    | {
        kind: "removePractice";
        id: string;
      }
    | {
        kind: "exam";
        what: string;
        from: string;
        to: string;
      }
    | {
        kind: "removeExam";
        id: string;
      }
    | {
        kind: "answer";
        clipId: string;
        answer: string;
      }
    | {
        kind: "mind";
        focusId: string;
        day: string;
        helped: "yes" | "a_bit" | "not_yet";
      };
}
export interface ChangeAcademyGrowingOutput {
  saved: boolean;
}
/** What a player or parent adds: practice outside the club, exam dates, an answer about a clip, or how a mind skill went. They can take their own practice and exams away again */
export function changeAcademyGrowing(input: ChangeAcademyGrowingInput): Promise<ChangeAcademyGrowingOutput> {
  return api.post<ChangeAcademyGrowingOutput>(`/api/public/academy-growing`, input);
}

export interface ChangeAcademyPlanInput {
  playerId: string;
  change:
    | {
        kind: "words";
        reviewId: string;
        body: string;
      }
    | {
        kind: "coming";
        reviewId: string;
        coming: boolean;
      }
    | {
        kind: "sign";
        reviewId: string;
      }
    | {
        kind: "session";
        day: string;
        effort: number;
        minutes: number;
      };
}
export interface ChangeAcademyPlanOutput {
  saved: boolean;
}
/** What the player or a parent can do on an academy plan: send words before a review, say a parent is coming, sign a review, or log how hard a session was */
export function changeAcademyPlan(input: ChangeAcademyPlanInput): Promise<ChangeAcademyPlanOutput> {
  return api.post<ChangeAcademyPlanOutput>(`/api/public/academy-plan`, input);
}

export interface ChangeClubMemberInput {
  id: string;
  change:
    | {
        kind: "setRole";
        memberId: string;
        role: "club_admin" | "club_chair" | "club_secretary" | "club_member";
      }
    | {
        kind: "remove";
        memberId: string;
      };
}
export interface ChangeClubMemberOutput {
  id: string;
  name: string;
  level: string;
  serialNumber: string | null;
  referenceNumber: string | null;
  plan: string;
  canManage: boolean;
  nation: ("scotland" | "england" | "wales" | "northern_ireland" | "__unknown__") | null;
  totals: {
    teams: number;
    players: number;
    staff: number;
  };
  teams: {
    id: string;
    name: string;
    ageGroup: string | null;
    players: number;
    staff: number;
  }[];
  members: {
    id: string;
    name: string;
    email: string | null;
    role: string;
    roleLabel: string;
    you: boolean;
  }[];
  academies: {
    id: string;
    name: string;
    category: number | null;
    performanceAppUrl: string | null;
  }[];
  yearGroups: {
    id: string;
    name: string;
  }[];
}
/** Changes a club member's role or removes them from the club; the club's admins and chair, or a global admin */
export function changeClubMember(input: ChangeClubMemberInput): Promise<ChangeClubMemberOutput> {
  const { id, ...rest } = input;
  return api.post<ChangeClubMemberOutput>(`/api/public/clubs/${encodeURIComponent(String(id))}`, rest).then((data) => _knownEnums(data, {"props":{"nation":{"anyOf":{"string":{"enum":["scotland","england","wales","northern_ireland"]}}}}}) as ChangeClubMemberOutput);
}

export interface ChangeClubSetupInput {
  clubId: string;
  change:
    | {
        kind: "yearGroup";
        id?: string;
        name: string;
        birthYear: number | null;
        playingFormat: ("5-a-side" | "7-a-side" | "9-a-side" | "11-a-side") | null;
        playerLimit: number | null;
        description: string;
      }
    | {
        kind: "removeYearGroup";
        id: string;
      }
    | {
        kind: "teamYearGroup";
        teamId: string;
        yearGroupId: string | null;
      }
    | {
        kind: "addOfficial";
        email: string;
        role: "admin" | "chair" | "secretary";
      }
    | {
        kind: "officialRole";
        id: string;
        role: "admin" | "chair" | "secretary";
      }
    | {
        kind: "removeOfficial";
        id: string;
      }
    | {
        kind: "addMember";
        email: string;
        role: "club_admin" | "club_chair" | "club_secretary" | "club_member";
      }
    | {
        kind: "facility";
        id?: string;
        name: string;
        description: string;
        bookableUnits: "hours" | "sessions" | "days";
      }
    | {
        kind: "removeFacility";
        id: string;
      };
}
export interface ChangeClubSetupOutput {
  clubId: string;
  clubName: string;
  canEdit: boolean;
  officials: {
    id: string;
    name: string;
    email: string | null;
    role: string;
    roleLabel: string;
    you: boolean;
  }[];
  yearGroups: {
    id: string;
    name: string;
    birthYear: number | null;
    playingFormat: string | null;
    playerLimit: number | null;
    description: string;
    players: number;
    teams: {
      id: string;
      name: string;
    }[];
  }[];
  looseTeams: {
    id: string;
    name: string;
  }[];
  facilities: {
    id: string;
    name: string;
    description: string;
    bookableUnits: string;
    upcoming: number;
  }[];
}
/** Makes one change to a club (a year group, a team's year group, an official, a member added by email, a facility); the club's admins and chair, or a global admin */
export function changeClubSetup(input: ChangeClubSetupInput): Promise<ChangeClubSetupOutput> {
  return api.post<ChangeClubSetupOutput>(`/api/public/club-setup`, input);
}

export interface ChangeFacilityBookingInput {
  facilityId: string;
  from: string;
  change:
    | {
        kind: "add";
        date: string;
        startTime: string;
        endTime: string;
        teamId: string | null;
        type: "training" | "match" | "other";
      }
    | {
        kind: "remove";
        id: string;
      };
}
export interface ChangeFacilityBookingOutput {
  facility: {
    id: string;
    name: string;
    description: string;
    bookableUnits: string;
  };
  canEdit: boolean;
  teams: {
    id: string;
    name: string;
  }[];
  bookings: {
    id: string;
    date: string;
    startTime: string;
    endTime: string;
    teamName: string | null;
    type: string | null;
  }[];
}
/** Books a club facility for a time on a day, or removes a booking; the club's admins, chair and secretary */
export function changeFacilityBooking(input: ChangeFacilityBookingInput): Promise<ChangeFacilityBookingOutput> {
  return api.post<ChangeFacilityBookingOutput>(`/api/public/facility-bookings`, input);
}

export interface ChangeFamilyInput {
  change:
    | {
        kind: "join";
        first: string;
        second: string;
      }
    | {
        kind: "separate";
        playerId: string;
      }
    | {
        kind: "share";
        playerId: string;
        share: boolean;
      };
}
export interface ChangeFamilyOutput {
  saved: boolean;
}
/** A parent says that two player records are the same child, takes one apart again, or decides whether the child's teams may count each other's minutes and heading practice */
export function changeFamily(input: ChangeFamilyInput): Promise<ChangeFamilyOutput> {
  return api.post<ChangeFamilyOutput>(`/api/public/family`, input);
}

export interface ChangeMatchTacticsInput {
  eventId: string;
  change:
    | {
        kind: "add";
        name: string;
        message: string;
        jobs: {
          gk?: string;
          def?: string;
          mid?: string;
          fwd?: string;
        };
        format: string | null;
        shape: string | null;
        ready: string | null;
        against: string | null;
        drawing: string;
      }
    | {
        kind: "message";
        id: string;
        message: string;
      }
    | {
        kind: "share";
        id: string;
        shared: boolean;
      }
    | {
        kind: "order";
        /**
         * @maxItems 50
         */
        ids: string[];
      }
    | {
        kind: "takeOut";
        id: string;
      }
    | {
        kind: "redraw";
      }
    | {
        kind: "from";
        from: "now" | "evening" | "meeting";
      };
}
export interface ChangeMatchTacticsOutput {
  saved: boolean;
}
/** Adds a tactic to a match, words it, shares it with players and parents, moves it or takes it out; the team's staff only */
export function changeMatchTactics(input: ChangeMatchTacticsInput): Promise<ChangeMatchTacticsOutput> {
  return api.post<ChangeMatchTacticsOutput>(`/api/public/match-tactics`, input);
}

export interface ChangePlayerRecordInput {
  playerId: string;
  change:
    | {
        kind: "comment";
        text: string;
      }
    | {
        kind: "objective";
        id?: string;
        title: string;
        description?: string;
        status: "ongoing" | "complete" | "improving";
        reviewDate?: string;
      }
    | {
        kind: "removeObjective";
        id: string;
      }
    | {
        kind: "attributes";
        /**
         * @minItems 1
         * @maxItems 120
         */
        ratings: {
          name: string;
          value: number;
        }[];
      }
    | {
        kind: "renewParentCode";
      }
    | {
        kind: "renewPlayerCode";
      }
    | {
        kind: "transfer";
        toTeamId: string;
      };
}
export interface ChangePlayerRecordOutput {
  saved: boolean;
}
/** One change to a player by the team's staff: a coach comment, an objective, attribute ratings, a new linking code, or a move to another of their teams */
export function changePlayerRecord(input: ChangePlayerRecordInput): Promise<ChangePlayerRecordOutput> {
  return api.post<ChangePlayerRecordOutput>(`/api/public/player-development`, input);
}

export interface ChangeTeamSetupInput {
  teamId: string;
  change:
    | {
        kind: "logo";
        photoBase64: string | null;
      }
    | {
        kind: "header";
        display: "logo_and_name" | "logo_only" | "none" | "custom_image";
        photoBase64?: string;
      }
    | {
        kind: "kit";
        which: "home" | "away" | "training" | "goalkeeper";
        design: {
          shirtColor: string;
          sleeveColor: string;
          stripeColor: string;
          shortsColor: string;
          socksColor: string;
          collarColor: string;
          pattern:
            | "solid"
            | "stripes"
            | "hoops"
            | "halves"
            | "sash"
            | "pinstripes"
            | "band"
            | "chevron"
            | "shoulders"
            | "fade";
          numberColor?: string;
          collarStyle?: "crew" | "v";
          longSleeves?: boolean;
        };
      }
    | {
        kind: "attributes";
        /**
         * @minItems 4
         * @maxItems 4
         */
        groups: {
          group: "goalkeeping" | "technical" | "physical" | "mental";
          /**
           * @maxItems 60
           */
          items: {
            id: string;
            name: string;
            enabled: boolean;
          }[];
        }[];
      }
    | {
        kind: "category";
        id?: string;
        name: string;
        description: string;
      }
    | {
        kind: "removeCategory";
        id: string;
      }
    | {
        kind: "equipment";
        id?: string;
        name: string;
        description: string;
        quantity: number;
        condition: "excellent" | "good" | "fair" | "poor";
      }
    | {
        kind: "removeEquipment";
        id: string;
      }
    | {
        kind: "kitItem";
        id?: string;
        name: string;
        category: "clothing" | "boots" | "equipment";
        kitType: "playing" | "coaching" | "both";
        /**
         * @maxItems 40
         */
        sizes: string[];
      }
    | {
        kind: "removeKitItem";
        id: string;
      }
    | {
        kind: "issueKit";
        itemId: string;
        size: string | null;
        quantity: number;
        /**
         * @maxItems 100
         */
        playerIds: string[];
        /**
         * @maxItems 50
         */
        staffIds?: string[];
        date: string;
      }
    | {
        kind: "removeKitIssue";
        id: string;
      }
    | {
        kind: "playerKitSize";
        playerId: string;
        item: string;
        size: string | null;
      }
    | {
        kind: "linkClub";
        serialNumber: string;
      }
    | {
        kind: "unlinkClub";
      };
}
export interface ChangeTeamSetupOutput {
  teamId: string;
  canEdit: boolean;
  logoUrl: string | null;
  headerDisplay: string;
  headerImageUrl: string | null;
  kits: {
    key: string;
    label: string;
    design: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
  }[];
  attributes: {
    group: string;
    label: string;
    items: {
      id: string;
      name: string;
      enabled: boolean;
    }[];
  }[];
  categories: {
    id: string;
    name: string;
    description: string;
  }[];
  equipment: {
    id: string;
    name: string;
    description: string;
    quantity: number;
    condition: string;
  }[];
  kitItems: {
    id: string;
    name: string;
    category: string;
    kitType: string;
    sizes: string[];
  }[];
  sizes: {
    name: string;
    category: string;
  }[];
  kitIssues: {
    id: string;
    itemName: string;
    size: string | null;
    quantity: number;
    date: string;
    people: string[];
    coaching: boolean;
  }[];
  staff: {
    id: string;
    name: string;
    role: string;
  }[];
  players: {
    id: string;
    name: string;
    squadNumber: number;
    kitSizes: {
      item: string;
      size: string;
    }[];
  }[];
  club: {
    id: string;
    name: string;
    serialNumber: string | null;
  } | null;
}
/** Makes one change to a team's set-up (logo, header, a kit design, attributes, a category, equipment, kit, a kit issue or its club); the team's staff only */
export function changeTeamSetup(input: ChangeTeamSetupInput): Promise<ChangeTeamSetupOutput> {
  return api.post<ChangeTeamSetupOutput>(`/api/public/team-setup`, input).then((data) => _knownEnums(data, {"props":{"kits":{"items":{"props":{"design":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}}}}}}}) as ChangeTeamSetupOutput);
}

export interface ChangeTeamStaffInput {
  teamId: string;
  change:
    | {
        kind: "setRole";
        userId: string;
        role: "team_manager" | "team_assistant_manager" | "team_coach";
      }
    | {
        kind: "decline";
        requestId: string;
      }
    | {
        kind: "remove";
        userId: string;
      }
    | {
        kind: "list";
        name: string;
        email: string;
        phone?: string;
        role: "team_manager" | "team_assistant_manager" | "team_coach";
      }
    | {
        kind: "unlist";
        staffId: string;
      };
}
export interface ChangeTeamStaffOutput {
  teamId: string;
  canManage: boolean;
  staff: {
    userId: string | null;
    staffId: string | null;
    name: string;
    email: string | null;
    role: string;
    roleLabel: string;
    hasAccount: boolean;
    you: boolean;
    qualifications: {
      id: string;
      title: string;
      detail: string;
      when: string;
      state: "ok" | "soon" | "over" | "__unknown__";
    }[];
  }[];
  academyStaff: {
    id: string;
    name: string;
    roleLabel: string;
    you: boolean;
    qualifications: {
      id: string;
      title: string;
      detail: string;
      when: string;
      state: "ok" | "soon" | "over" | "__unknown__";
    }[];
  }[];
  qualificationsNote: string;
  requests: {
    id: string;
    userId: string;
    name: string;
    email: string;
    requestedAt: string;
  }[];
}
/** One change to a team's staff: approve or turn down a request, change someone's role, remove someone, or list a person who has no account yet */
export function changeTeamStaff(input: ChangeTeamStaffInput): Promise<ChangeTeamStaffOutput> {
  return api.post<ChangeTeamStaffOutput>(`/api/public/staff`, input).then((data) => _knownEnums(data, {"props":{"staff":{"items":{"props":{"qualifications":{"items":{"props":{"state":{"enum":["ok","soon","over"]}}}}}}},"academyStaff":{"items":{"props":{"qualifications":{"items":{"props":{"state":{"enum":["ok","soon","over"]}}}}}}}}}) as ChangeTeamStaffOutput);
}

export interface ChangeTrainingPlanInput {
  playerId: string;
  change:
    | {
        kind: "plan";
        title: string;
        objective?: string;
        startDate: string;
        endDate: string;
        weeklySessions: number;
      }
    | {
        kind: "session";
        planId: string;
        title: string;
        description?: string;
        plannedDate?: string;
        minutes: number;
        intensity: number;
        location: "home" | "pitch" | "gym";
        /**
         * @maxItems 30
         */
        drillIds: string[];
      }
    | {
        kind: "done";
        sessionId: string;
        done: boolean;
        minutes?: number;
        effort?: number;
        notes?: string;
      }
    | {
        kind: "archive";
        planId: string;
      };
}
export interface ChangeTrainingPlanOutput {
  playerId: string;
  playerName: string;
  asCoach: boolean;
  plans: {
    id: string;
    title: string;
    objective: string | null;
    setBy: string;
    canChange: boolean;
    status: string;
    startDate: string;
    endDate: string;
    weeklySessions: number | null;
    progress: {
      done: number;
      total: number;
      percent: number;
    };
    sessions: {
      id: string;
      title: string;
      description: string | null;
      plannedDate: string | null;
      minutes: number | null;
      intensity: number;
      location: string;
      drills: {
        drillId: string | null;
        name: string;
        minutes: number | null;
      }[];
      done: boolean;
      doneDate: string | null;
    }[];
  }[];
}
/** One change to a player's individual training: a new plan, a new session in a plan, a session marked done or not done, or a plan archived */
export function changeTrainingPlan(input: ChangeTrainingPlanInput): Promise<ChangeTrainingPlanOutput> {
  return api.post<ChangeTrainingPlanOutput>(`/api/public/training-plans`, input);
}

export interface ChangeTripInput {
  id: string;
  act:
    | {
        kind: "change";
        change:
          | {
              kind: "plan";
              plan: {
                name: string;
                destination: string;
                startsOn: string;
                endsOn: string;
                abroad: boolean;
                replyBy: string | null;
                stayName: string | null;
                stayAddress: string | null;
                stayPhone: string | null;
                officerName: string | null;
                officerPhone: string | null;
                homeContactName: string | null;
                homeContactPhone: string | null;
                kitList: string | null;
                info: string | null;
              };
            }
          | {
              kind: "item";
              id: string | null;
              item: {
                day: string;
                startsAt: string;
                endsAt: string | null;
                kind: "travel" | "match" | "training" | "meal" | "stay" | "free" | "other";
                title: string;
                place: string | null;
                detail: string | null;
              };
            }
          | {
              kind: "removeItem";
              id: string;
            }
          | {
              kind: "staff";
              id: string | null;
              staff: {
                name: string;
                job: string | null;
                phone: string | null;
                firstAider: boolean;
              };
            }
          | {
              kind: "removeStaff";
              id: string;
            }
          | {
              kind: "players";
              /**
               * @maxItems 200
               */
              playerIds: string[];
            }
          | {
              kind: "room";
              playerId: string;
              room: string | null;
            }
          | {
              kind: "status";
              status: "shared" | "cancelled";
            };
      }
    | {
        kind: "reply";
        reply: {
          playerId: string;
          going: boolean;
          details: {
            treatmentOk: boolean | null;
            contactOneName: string | null;
            contactOnePhone: string | null;
            contactTwoName: string | null;
            contactTwoPhone: string | null;
            medical: string | null;
            dietary: string | null;
            passportUntil: string | null;
          } | null;
        };
      }
    | {
        kind: "count";
        label: string;
        /**
         * @maxItems 200
         */
        present: string[];
      }
    | {
        kind: "alert";
        alert: "shared" | "changed" | "cancelled" | "reminder";
      };
}
export interface ChangeTripOutput {
  sent: number | null;
}
/** What people do to a trip. change: staff edit the plan, itinerary, staff, players and rooms, share it or cancel it. reply: a parent answers for their child. count: a head count. alert: tells families; sent is how many devices took it, null when it couldn't be sent */
export function changeTrip(input: ChangeTripInput): Promise<ChangeTripOutput> {
  return api.post<ChangeTripOutput>(`/api/public/trip`, input);
}

export interface CreateTeamInput {
  name: string;
  ageGroup: string;
  format: "4-a-side" | "5-a-side" | "7-a-side" | "9-a-side" | "11-a-side";
}
export interface CreateTeamOutput {
  teamId: string;
  joinCode: string | null;
}
/** Starts a team with the caller as its manager, and gives it a join code to hand out */
export function createTeam(input: CreateTeamInput): Promise<CreateTeamOutput> {
  return api.post<CreateTeamOutput>(`/api/public/teams`, input);
}

export interface DeleteAccountOutput {
  deleted: boolean;
}
/** Deletes the signed-in person's account. Club records stay, without naming them. */
export function deleteAccount(): Promise<DeleteAccountOutput> {
  return api.delete<DeleteAccountOutput>(`/api/public/account`);
}

export interface DeleteEventInput {
  id: string;
}
export interface DeleteEventOutput {
  deleted: boolean;
}
/** Removes an event from a team's calendar; the team's staff only */
export function deleteEvent(input: DeleteEventInput): Promise<DeleteEventOutput> {
  return api.delete<DeleteEventOutput>(`/api/public/events` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface DoAcademyActionInput {
  academyId: string;
  today: string;
  action: string;
  answers: {
    [k: string]: string | undefined;
  };
}
export interface DoAcademyActionOutput {
  message: string;
  show: {
    title: string;
    lines: string[];
    body: string;
  } | null;
  fill: string | null;
  go: {
    screen: string;
    id: string;
  } | null;
  table: {
    title: string;
    csv: string;
  } | null;
}
/** Does something an academy screen offered, with its fixed values and the form's answers. Answers with a message, and sometimes words to read, words for a field, a table to share, or where to go next */
export function doAcademyAction(input: DoAcademyActionInput): Promise<DoAcademyActionOutput> {
  return api.post<DoAcademyActionOutput>(`/api/public/academy-app`, input);
}

export interface DoMediaActionInput {
  today: string;
  action: string;
  answers: {
    [k: string]: string | undefined;
  };
}
export interface DoMediaActionOutput {
  message: string;
  show: {
    title: string;
    lines: string[];
    body: string;
  } | null;
  fill: string | null;
  go: {
    screen: string;
    id: string;
  } | null;
  table: {
    title: string;
    csv: string;
  } | null;
}
/** Does something a Video and numbers screen offered, with its fixed values and the form's answers */
export function doMediaAction(input: DoMediaActionInput): Promise<DoMediaActionOutput> {
  return api.post<DoMediaActionOutput>(`/api/public/media`, input);
}

export interface DraftAcademyReviewInput {
  reviewId: string;
}
export interface DraftAcademyReviewOutput {
  draft: string;
}
/** A first draft of what was agreed at a review, for the coach to correct. Only where the academy has switched drafting on; names and health are left out of what is sent away, and nothing is saved */
export function draftAcademyReview(input: DraftAcademyReviewInput): Promise<DraftAcademyReviewOutput> {
  return api.post<DraftAcademyReviewOutput>(`/api/public/academy-review-draft`, input);
}

export interface FindJoinCodeInput {
  code: string;
}
export interface FindJoinCodeOutput {
  kind: "team" | "parent" | "player" | "__unknown__";
  teamId: string;
  teamName: string;
  clubName: string | null;
  playerName: string | null;
  expired: boolean;
}
/** What any code opens, so the person can check it before joining: a team, or one player as their parent or as themselves */
export function findJoinCode(input: FindJoinCodeInput): Promise<FindJoinCodeOutput> {
  return api.get<FindJoinCodeOutput>(`/api/public/code` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"kind":{"enum":["team","parent","player"]}}}) as FindJoinCodeOutput);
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

export interface GetAcademyCareInput {
  playerId: string;
}
export interface GetAcademyCareOutput {
  care: {
    recovery: {
      injuryId: string;
      concussion: boolean;
      step: number;
      injuredOn: string;
      symptomFreeSince: string | null;
      summary: string;
      aim: string | null;
      nextOn: string | null;
      nextTime: string | null;
      nextPlace: string | null;
      contactName: string | null;
      contactPhone: string | null;
      exercises: {
        id: string;
        name: string;
        how: string | null;
        link: string | null;
      }[];
      days: {
        day: string;
        done: "all" | "some" | "none" | "__unknown__";
        pain: number;
        note: string | null;
      }[];
    }[];
    food: {
      id: string;
      moment:
        | "every_day"
        | "before_training"
        | "match_day"
        | "afterwards"
        | "drinks"
        | "travel"
        | "fasting"
        | "injured"
        | "supplements"
        | "help"
        | "__unknown__";
      title: string;
      body: string;
      approvedBy: string;
      qualification: string;
      approvedOn: string;
    }[];
    checkin: {
      agreed: boolean;
      mayAgree: boolean;
      latest: {
        day: string;
        sleep: number;
        energy: number;
        body: number;
        mood: number;
        talkTo: ("coach" | "physio" | "officer" | "__unknown__") | null;
        seenBy: string | null;
      } | null;
    } | null;
    clips: {
      id: string;
      goalId: string;
      title: string;
      url: string;
    }[];
  } | null;
}
/** For an academy player and their family: recovery plans the physio shared, approved food guides, daily check-ins and clips on goals. Null when the player isn't in an academy squad */
export function getAcademyCare(input: GetAcademyCareInput): Promise<GetAcademyCareOutput> {
  return api.get<GetAcademyCareOutput>(`/api/public/academy-care` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"care":{"anyOf":{"object":{"props":{"recovery":{"items":{"props":{"days":{"items":{"props":{"done":{"enum":["all","some","none"]}}}}}}},"food":{"items":{"props":{"moment":{"enum":["every_day","before_training","match_day","afterwards","drinks","travel","fasting","injured","supplements","help"]}}}},"checkin":{"anyOf":{"object":{"props":{"latest":{"anyOf":{"object":{"props":{"talkTo":{"anyOf":{"string":{"enum":["coach","physio","officer"]}}}}}}}}}}}}}}}}}) as GetAcademyCareOutput);
}

export interface GetAcademyGrowingInput {
  playerId: string;
}
export interface GetAcademyGrowingOutput {
  growing: {
    practice:
      | {
          id: string;
          day: string;
          kind: "club" | "match" | "home" | "school" | "grassroots" | "other_sport" | "__unknown__";
          minutes: number;
          what: string | null;
        }[]
      | null;
    groups: {
      id: string;
      title: string;
      day: string;
      time: string | null;
      place: string | null;
    }[];
    exams:
      | {
          id: string;
          what: string;
          from: string;
          to: string;
        }[]
      | null;
    workshops: {
      id: string;
      title: string;
      day: string;
    }[];
    clips: {
      id: string;
      goalId: string;
      title: string;
      url: string;
      startsAt: number | null;
      question: string;
      answer: string | null;
    }[];
    tests: {
      test: string;
      unit: string | null;
      day: string;
      value: number;
    }[];
    milestones: {
      id: string;
      kind:
        | "trained_up"
        | "played_up"
        | "dual_registration"
        | "loan"
        | "first_team_training"
        | "first_team_squad"
        | "debut"
        | "international"
        | "contract"
        | "__unknown__";
      day: string;
      until: string | null;
      detail: string | null;
    }[];
    mindOn: boolean;
    mind: {
      id: string;
      skill: "goal" | "picture" | "self_talk" | "reset" | "routine" | "focus" | "speak_up" | "__unknown__";
      practice: string;
      setBy: string;
      tries: {
        day: string;
        helped: "yes" | "a_bit" | "not_yet" | "__unknown__";
      }[];
    } | null;
  } | null;
}
/** For an academy player and their family: time on the ball, exams, extra sessions, clip questions, fitness tests, steps and the current mind skill. Null when the player isn't in an academy squad */
export function getAcademyGrowing(input: GetAcademyGrowingInput): Promise<GetAcademyGrowingOutput> {
  return api.get<GetAcademyGrowingOutput>(`/api/public/academy-growing` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"growing":{"anyOf":{"object":{"props":{"practice":{"anyOf":{"array":{"items":{"props":{"kind":{"enum":["club","match","home","school","grassroots","other_sport"]}}}}}},"milestones":{"items":{"props":{"kind":{"enum":["trained_up","played_up","dual_registration","loan","first_team_training","first_team_squad","debut","international","contract"]}}}},"mind":{"anyOf":{"object":{"props":{"skill":{"enum":["goal","picture","self_talk","reset","routine","focus","speak_up"]},"tries":{"items":{"props":{"helped":{"enum":["yes","a_bit","not_yet"]}}}}}}}}}}}}}}) as GetAcademyGrowingOutput);
}

export interface GetAcademyPlanInput {
  playerId: string;
}
export interface GetAcademyPlanOutput {
  plan: {
    academyId: string;
    academyName: string;
    teamName: string;
    concernsOpen: boolean;
    isParent: boolean;
    goals: {
      id: string;
      title: string;
      corner: string;
      status: string;
    }[];
    notes: {
      id: string;
      body: string;
      author: string;
      at: string;
    }[];
    change: {
      what: string;
      until: string;
    } | null;
    nextReview: {
      id: string;
      dueOn: string;
      time: string | null;
      place: string | null;
      withParent: boolean;
      coming: boolean;
      myWords: string | null;
    } | null;
    reviews: {
      id: string;
      on: string;
      agreed: string;
      coach: string;
      parentSigned: boolean;
    }[];
  } | null;
}
/** A player's academy plan for the player and their family: goals, notes shared with them, changed training, and reviews. Null when the player isn't in an academy squad */
export function getAcademyPlan(input: GetAcademyPlanInput): Promise<GetAcademyPlanOutput> {
  return api.get<GetAcademyPlanOutput>(`/api/public/academy-plan` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetAcademyScreenInput {
  academyId: string;
  today: string;
  screen?: string;
  id?: string | null;
  squad?: string;
}
export interface GetAcademyScreenOutput {
  academyName: string;
  menu: {
    label: string;
    areas: {
      area: string;
      label: string;
    }[];
  }[];
  screen: {
    title: string;
    detail: string | null;
    squads: {
      value: string;
      label: string;
    }[];
    squad: string;
    buttons: {
      label: string;
      tone: "main" | "plain" | "danger" | "__unknown__";
      go: {
        screen: string;
        id: string | null;
      } | null;
      form: {
        title: string;
        note: string | null;
        submit: string;
        action: string;
        fixed: {
          [k: string]: string | undefined;
        };
        fields: {
          key: string;
          label: string;
          hint: string | null;
          kind:
            | "text"
            | "long"
            | "number"
            | "email"
            | "phone"
            | "link"
            | "date"
            | "time"
            | "choice"
            | "tick"
            | "people"
            | "__unknown__";
          value: string;
          needed: boolean;
          max: number | null;
          options: {
            value: string;
            label: string;
          }[];
          when: {
            key: string;
            is: string[];
          } | null;
        }[];
        next: string | null;
        helper: {
          label: string;
          note: string;
          action: string;
          into: string;
        } | null;
      } | null;
      act: {
        action: string;
        fixed: {
          [k: string]: string | undefined;
        };
        confirm: string | null;
      } | null;
      link: string | null;
    }[];
    sections: {
      title: string | null;
      note: string | null;
      empty: string | null;
      rows: {
        key: string;
        title: string;
        lines: string[];
        tags: {
          text: string;
          tone: "plain" | "good" | "warn" | "bad" | "__unknown__";
        }[];
        bar: {
          share: number;
          mark: number | null;
        } | null;
        buttons: {
          label: string;
          tone: "main" | "plain" | "danger" | "__unknown__";
          go: {
            screen: string;
            id: string | null;
          } | null;
          form: {
            title: string;
            note: string | null;
            submit: string;
            action: string;
            fixed: {
              [k: string]: string | undefined;
            };
            fields: {
              key: string;
              label: string;
              hint: string | null;
              kind:
                | "text"
                | "long"
                | "number"
                | "email"
                | "phone"
                | "link"
                | "date"
                | "time"
                | "choice"
                | "tick"
                | "people"
                | "__unknown__";
              value: string;
              needed: boolean;
              max: number | null;
              options: {
                value: string;
                label: string;
              }[];
              when: {
                key: string;
                is: string[];
              } | null;
            }[];
            next: string | null;
            helper: {
              label: string;
              note: string;
              action: string;
              into: string;
            } | null;
          } | null;
          act: {
            action: string;
            fixed: {
              [k: string]: string | undefined;
            };
            confirm: string | null;
          } | null;
          link: string | null;
        }[];
        on?: number;
        value?: string;
        range?: {
          at: number;
          from: number;
          to: number;
        };
      }[];
      buttons: {
        label: string;
        tone: "main" | "plain" | "danger" | "__unknown__";
        go: {
          screen: string;
          id: string | null;
        } | null;
        form: {
          title: string;
          note: string | null;
          submit: string;
          action: string;
          fixed: {
            [k: string]: string | undefined;
          };
          fields: {
            key: string;
            label: string;
            hint: string | null;
            kind:
              | "text"
              | "long"
              | "number"
              | "email"
              | "phone"
              | "link"
              | "date"
              | "time"
              | "choice"
              | "tick"
              | "people"
              | "__unknown__";
            value: string;
            needed: boolean;
            max: number | null;
            options: {
              value: string;
              label: string;
            }[];
            when: {
              key: string;
              is: string[];
            } | null;
          }[];
          next: string | null;
          helper: {
            label: string;
            note: string;
            action: string;
            into: string;
          } | null;
        } | null;
        act: {
          action: string;
          fixed: {
            [k: string]: string | undefined;
          };
          confirm: string | null;
        } | null;
        link: string | null;
      }[];
      tabs?: string[];
      art?: {
        kind: string;
        words: string;
        on?: number;
        big?: {
          value: string;
          unit: string;
          label: string;
          said: string;
        };
        range?: {
          at: number;
          from: number;
          to: number;
        };
        note?: string;
        facts?: {
          value: string;
          label: string;
        }[];
        groups?: {
          label: string;
          bars: {
            share: number;
            text: string;
            label: string;
          }[];
        }[];
        line?: {
          points: number[];
          low: number | null;
          high: number | null;
          from: string;
          to: string;
        };
        split?: {
          share: number;
          label: string;
          text: string;
        }[];
        heat?: {
          squares: number[];
          thirds: boolean;
        };
        together?: {
          sides: number;
          parts: string[];
          start: string[][];
          players: {
            id: string;
            shown: string;
            number: string;
            detail: string;
            distance: number | null;
            highSpeed: number | null;
            sprints: number | null;
            topSpeed: number | null;
            ground: {
              part: number;
              squares: number[];
            }[];
          }[];
          pairs: {
            one: string;
            two: string;
            part: number;
            seconds: number;
            apart: number;
          }[];
        };
      }[];
    }[];
    then?: {
      action: string;
      fixed: {
        [k: string]: string | undefined;
      };
    };
  };
}
/** One academy screen for staff, described for the phone to draw: its lists, forms and buttons. With no screen named, the academy home: what needs this person today and the areas they can open. `id` opens one player, review, injury, prospect, leaver or coach */
export function getAcademyScreen(input: GetAcademyScreenInput): Promise<GetAcademyScreenOutput> {
  return api.get<GetAcademyScreenOutput>(`/api/public/academy-app` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"screen":{"props":{"buttons":{"items":{"props":{"tone":{"enum":["main","plain","danger"]},"form":{"anyOf":{"object":{"props":{"fields":{"items":{"props":{"kind":{"enum":["text","long","number","email","phone","link","date","time","choice","tick","people"]}}}}}}}}}}},"sections":{"items":{"props":{"rows":{"items":{"props":{"tags":{"items":{"props":{"tone":{"enum":["plain","good","warn","bad"]}}}},"buttons":{"items":{"props":{"tone":{"enum":["main","plain","danger"]},"form":{"anyOf":{"object":{"props":{"fields":{"items":{"props":{"kind":{"enum":["text","long","number","email","phone","link","date","time","choice","tick","people"]}}}}}}}}}}}}}},"buttons":{"items":{"props":{"tone":{"enum":["main","plain","danger"]},"form":{"anyOf":{"object":{"props":{"fields":{"items":{"props":{"kind":{"enum":["text","long","number","email","phone","link","date","time","choice","tick","people"]}}}}}}}}}}}}}}}}}}) as GetAcademyScreenOutput);
}

export interface GetAcademySquadInput {
  teamId: string;
  today?: string;
}
export interface GetAcademySquadOutput {
  academyId: string;
  concernsOpen: boolean;
  training: {
    title: string | null;
    note: string | null;
    empty: string | null;
    rows: {
      key: string;
      title: string;
      lines: string[];
      tags: {
        text: string;
        tone: "plain" | "good" | "warn" | "bad" | "__unknown__";
      }[];
      bar: {
        share: number;
        mark: number | null;
      } | null;
      buttons: {
        label: string;
        tone: "main" | "plain" | "danger" | "__unknown__";
        go: {
          screen: string;
          id: string | null;
        } | null;
        form: {
          title: string;
          note: string | null;
          submit: string;
          action: string;
          fixed: {
            [k: string]: string | undefined;
          };
          fields: {
            key: string;
            label: string;
            hint: string | null;
            kind:
              | "text"
              | "long"
              | "number"
              | "email"
              | "phone"
              | "link"
              | "date"
              | "time"
              | "choice"
              | "tick"
              | "people"
              | "__unknown__";
            value: string;
            needed: boolean;
            max: number | null;
            options: {
              value: string;
              label: string;
            }[];
            when: {
              key: string;
              is: string[];
            } | null;
          }[];
          next: string | null;
          helper: {
            label: string;
            note: string;
            action: string;
            into: string;
          } | null;
        } | null;
        act: {
          action: string;
          fixed: {
            [k: string]: string | undefined;
          };
          confirm: string | null;
        } | null;
        link: string | null;
      }[];
      on?: number;
      value?: string;
      range?: {
        at: number;
        from: number;
        to: number;
      };
    }[];
    buttons: {
      label: string;
      tone: "main" | "plain" | "danger" | "__unknown__";
      go: {
        screen: string;
        id: string | null;
      } | null;
      form: {
        title: string;
        note: string | null;
        submit: string;
        action: string;
        fixed: {
          [k: string]: string | undefined;
        };
        fields: {
          key: string;
          label: string;
          hint: string | null;
          kind:
            | "text"
            | "long"
            | "number"
            | "email"
            | "phone"
            | "link"
            | "date"
            | "time"
            | "choice"
            | "tick"
            | "people"
            | "__unknown__";
          value: string;
          needed: boolean;
          max: number | null;
          options: {
            value: string;
            label: string;
          }[];
          when: {
            key: string;
            is: string[];
          } | null;
        }[];
        next: string | null;
        helper: {
          label: string;
          note: string;
          action: string;
          into: string;
        } | null;
      } | null;
      act: {
        action: string;
        fixed: {
          [k: string]: string | undefined;
        };
        confirm: string | null;
      } | null;
      link: string | null;
    }[];
    tabs?: string[];
    art?: {
      kind: string;
      words: string;
      on?: number;
      big?: {
        value: string;
        unit: string;
        label: string;
        said: string;
      };
      range?: {
        at: number;
        from: number;
        to: number;
      };
      note?: string;
      facts?: {
        value: string;
        label: string;
      }[];
      groups?: {
        label: string;
        bars: {
          share: number;
          text: string;
          label: string;
        }[];
      }[];
      line?: {
        points: number[];
        low: number | null;
        high: number | null;
        from: string;
        to: string;
      };
      split?: {
        share: number;
        label: string;
        text: string;
      }[];
      heat?: {
        squares: number[];
        thirds: boolean;
      };
      together?: {
        sides: number;
        parts: string[];
        start: string[][];
        players: {
          id: string;
          shown: string;
          number: string;
          detail: string;
          distance: number | null;
          highSpeed: number | null;
          sprints: number | null;
          topSpeed: number | null;
          ground: {
            part: number;
            squares: number[];
          }[];
        }[];
        pairs: {
          one: string;
          two: string;
          part: number;
          seconds: number;
          apart: number;
        }[];
      };
    }[];
  } | null;
  players: {
    id: string;
    name: string;
    squadNumber: number;
    change: {
      what: string;
      until: string;
    } | null;
    goals: {
      id: string;
      title: string;
    }[];
  }[];
}
/** An academy squad for its coaches before training: whose training is changed and until when, what each player is working on, and, given the phone's day, what this session is meant to cover */
export function getAcademySquad(input: GetAcademySquadInput): Promise<GetAcademySquadOutput> {
  return api.get<GetAcademySquadOutput>(`/api/public/academy-squad` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"training":{"anyOf":{"object":{"props":{"rows":{"items":{"props":{"tags":{"items":{"props":{"tone":{"enum":["plain","good","warn","bad"]}}}},"buttons":{"items":{"props":{"tone":{"enum":["main","plain","danger"]},"form":{"anyOf":{"object":{"props":{"fields":{"items":{"props":{"kind":{"enum":["text","long","number","email","phone","link","date","time","choice","tick","people"]}}}}}}}}}}}}}},"buttons":{"items":{"props":{"tone":{"enum":["main","plain","danger"]},"form":{"anyOf":{"object":{"props":{"fields":{"items":{"props":{"kind":{"enum":["text","long","number","email","phone","link","date","time","choice","tick","people"]}}}}}}}}}}}}}}}}}) as GetAcademySquadOutput);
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

export interface GetClubInput {
  id: string;
}
export interface GetClubOutput {
  id: string;
  name: string;
  level: string;
  serialNumber: string | null;
  referenceNumber: string | null;
  plan: string;
  canManage: boolean;
  nation: ("scotland" | "england" | "wales" | "northern_ireland" | "__unknown__") | null;
  totals: {
    teams: number;
    players: number;
    staff: number;
  };
  teams: {
    id: string;
    name: string;
    ageGroup: string | null;
    players: number;
    staff: number;
  }[];
  members: {
    id: string;
    name: string;
    email: string | null;
    role: string;
    roleLabel: string;
    you: boolean;
  }[];
  academies: {
    id: string;
    name: string;
    category: number | null;
    performanceAppUrl: string | null;
  }[];
  yearGroups: {
    id: string;
    name: string;
  }[];
}
/** A club for its members: its teams with player and staff counts, the people who run it, its academies and year groups */
export function getClub(input: GetClubInput): Promise<GetClubOutput> {
  const { id, ...rest } = input;
  return api.get<GetClubOutput>(`/api/public/clubs/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"nation":{"anyOf":{"string":{"enum":["scotland","england","wales","northern_ireland"]}}}}}) as GetClubOutput);
}

export interface GetClubReportInput {
  clubId: string;
}
export interface GetClubReportOutput {
  clubName: string;
  summary: {
    teams: number;
    players: number;
    ageGroups: {
      ageGroup: string;
      teams: number;
      players: number;
    }[];
  };
  kit: {
    handedOut: number;
    teams: {
      teamId: string;
      teamName: string;
      issues: {
        id: string;
        itemName: string;
        size: string | null;
        quantity: number;
        date: string;
        coaching: boolean;
        people: string[];
      }[];
    }[];
  };
  equipment: {
    items: number;
    teams: {
      teamId: string;
      teamName: string;
      items: {
        id: string;
        name: string;
        quantity: number;
        condition: string;
      }[];
    }[];
  };
}
/** A club's summary by age group and its kit and equipment across every team; the club's admins and chair, or a global admin */
export function getClubReport(input: GetClubReportInput): Promise<GetClubReportOutput> {
  return api.get<GetClubReportOutput>(`/api/public/club-report` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetClubSetupInput {
  clubId: string;
}
export interface GetClubSetupOutput {
  clubId: string;
  clubName: string;
  canEdit: boolean;
  officials: {
    id: string;
    name: string;
    email: string | null;
    role: string;
    roleLabel: string;
    you: boolean;
  }[];
  yearGroups: {
    id: string;
    name: string;
    birthYear: number | null;
    playingFormat: string | null;
    playerLimit: number | null;
    description: string;
    players: number;
    teams: {
      id: string;
      name: string;
    }[];
  }[];
  looseTeams: {
    id: string;
    name: string;
  }[];
  facilities: {
    id: string;
    name: string;
    description: string;
    bookableUnits: string;
    upcoming: number;
  }[];
}
/** A club's officials, its year groups with their teams, and its facilities, for the club's members */
export function getClubSetup(input: GetClubSetupInput): Promise<GetClubSetupOutput> {
  return api.get<GetClubSetupOutput>(`/api/public/club-setup` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetDevelopmentPassportInput {
  playerId: string;
}
export interface GetDevelopmentPassportOutput {
  passport: {
    name: string;
    teamName: string | null;
    clubName: string | null;
    ageGroup: string | null;
    photoUrl: string | null;
    about: string | null;
    foot: ("right" | "left" | "both" | "__unknown__") | null;
    likesToPlay: string | null;
    summary: string | null;
    summaryBy: string | null;
    summaryAt: string | null;
    mayWrite: boolean;
    maySum: boolean;
    played: {
      season: number;
      team: string;
      matches: number;
      minutes: number;
    }[];
    positions: {
      season: number;
      position: string;
      minutes: number;
    }[];
    tests: {
      test: string;
      unit: string | null;
      day: string;
      value: number;
    }[];
    clips: {
      id: string;
      title: string;
      url: string;
      startsAt: number | null;
      goal: string;
    }[];
    milestones: {
      kind:
        | "trained_up"
        | "played_up"
        | "dual_registration"
        | "loan"
        | "first_team_training"
        | "first_team_squad"
        | "debut"
        | "international"
        | "contract"
        | "__unknown__";
      day: string;
      until: string | null;
      detail: string | null;
    }[];
    goals: {
      title: string;
      corner: string;
      status: string;
      since: string;
      changed: string;
    }[];
    reviews: {
      on: string;
      agreed: string | null;
      coach: string | null;
    }[];
    notes: {
      body: string;
      author: string;
      at: string;
    }[];
  };
}
/** A player's development passport, for them, their family and their academy coaches: matches by season, goals, tests, steps, reviews, shared notes and clips, the player's own words and the closing summary. It stays after they leave */
export function getDevelopmentPassport(input: GetDevelopmentPassportInput): Promise<GetDevelopmentPassportOutput> {
  return api.get<GetDevelopmentPassportOutput>(`/api/public/academy-passport` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"passport":{"props":{"foot":{"anyOf":{"string":{"enum":["right","left","both"]}}},"milestones":{"items":{"props":{"kind":{"enum":["trained_up","played_up","dual_registration","loan","first_team_training","first_team_squad","debut","international","contract"]}}}}}}}}) as GetDevelopmentPassportOutput);
}

export interface GetDrillVideoInput {
  drillId: string;
}
export interface GetDrillVideoOutput {
  url: string;
}
/** A link to a drill's video that works for an hour, for a drill the caller may see */
export function getDrillVideo(input: GetDrillVideoInput): Promise<GetDrillVideoOutput> {
  return api.get<GetDrillVideoOutput>(`/api/public/drill-video` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetEventWeatherInput {
  eventId: string;
}
export interface GetEventWeatherOutput {
  weather: {
    degrees: number;
    feelsLike: number | null;
    description: string;
    windMetresPerSecond: number | null;
  } | null;
}
/** The forecast at an event's place around its time, when the event is within five days and its place is known on the map */
export function getEventWeather(input: GetEventWeatherInput): Promise<GetEventWeatherOutput> {
  return api.get<GetEventWeatherOutput>(`/api/public/weather` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetFamilyInput {
  today: string;
}
export interface GetFamilyOutput {
  teams: {
    id: string;
    name: string;
  }[];
  children: {
    id: string;
    name: string;
    photoUrl: string | null;
    playerIds: string[];
    shares: boolean;
    mayChange: boolean;
  }[];
  alike: {
    first: string;
    second: string;
  }[];
  clashes: {
    eventId: string;
    childId: string;
    otherId: string;
    other: string;
    at: string;
  }[];
  players: {
    id: string;
    name: string;
    teamId: string;
    photoUrl: string | null;
    academy: string | null;
    academyFailed: boolean;
    items: {
      kind: "change" | "recovery" | "review" | "sign" | "clips" | "checkin" | "__unknown__";
      title: string;
      detail: string;
      about: string | null;
      waiting: boolean;
    }[];
  }[];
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
    squad: string | null;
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
    squad: string | null;
  }[];
}
/** Every player linked to the caller's account together, whichever clubs and teams they are in: what is coming up with each one's reply, recent results, and what a player in an academy has waiting. Includes the teams the caller helps run */
export function getFamily(input: GetFamilyInput): Promise<GetFamilyOutput> {
  return api.get<GetFamilyOutput>(`/api/public/family` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"players":{"items":{"props":{"items":{"items":{"props":{"kind":{"enum":["change","recovery","review","sign","clips","checkin"]}}}}}}}}}) as GetFamilyOutput);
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
    squad: string | null;
  };
  squadReplies: {
    going: number;
    out: number;
    waiting: number;
  } | null;
  squadAnswers: {
    name: string;
    squadNumber: number;
    going: boolean | null;
  }[];
  lineups: {
    label: string;
    periods: {
      number: number;
      formation: string | null;
      minutes: number | null;
      captain: string | null;
      starters: {
        name: string;
        squadNumber: number | null;
        goalkeeper: boolean;
        position: string;
        x: number;
        y: number;
        captain: boolean;
        replaced: string | null;
      }[];
      substitutes: {
        name: string;
        squadNumber: number | null;
        goalkeeper: boolean;
      }[];
    }[];
  }[];
  lineupSeenBy: {
    parents: boolean;
    players: boolean;
  } | null;
  lineupLook: {
    teamName: string;
    gameFormat: string | null;
    kit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
    keeperKit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
  } | null;
  kitLook: {
    shirtColor: string;
    sleeveColor: string;
    stripeColor: string;
    shortsColor: string;
    socksColor: string;
    collarColor: string;
    pattern:
      | "solid"
      | "stripes"
      | "hoops"
      | "halves"
      | "sash"
      | "pinstripes"
      | "band"
      | "chevron"
      | "shoulders"
      | "fade"
      | "__unknown__";
    numberColor: string;
    collarStyle: "crew" | "v" | "__unknown__";
    longSleeves: boolean;
  } | null;
  times: {
    label: string | null;
    meetTime: string | null;
    startTime: string | null;
  }[];
  staffing: {
    people: {
      id: string;
      name: string;
      roleLabel: string;
      going: boolean | null;
    }[];
    groups: {
      number: number;
      label: string;
      staff: string[];
    }[];
  } | null;
  tactics: number;
  gathering: {
    cost: string | null;
    link: string | null;
    raisingFor: string | null;
    target: number | null;
    raised: number | null;
  } | null;
  canManage: boolean;
  entered: {
    type: string;
    title: string;
    kit: "home" | "away" | "training" | "__unknown__";
  } | null;
}
/** One event: the caller's replies, the line-up when they may see it, and for the team's staff who has replied */
export function getFixture(input: GetFixtureInput): Promise<GetFixtureOutput> {
  const { id, ...rest } = input;
  return api.get<GetFixtureOutput>(`/api/public/fixtures/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"lineupLook":{"anyOf":{"object":{"props":{"kit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}},"keeperKit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}}}}}},"kitLook":{"anyOf":{"object":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}}}},"entered":{"anyOf":{"object":{"props":{"kit":{"enum":["home","away","training"]}}}}}}}) as GetFixtureOutput);
}

export interface GetMatchInput {
  eventId: string;
}
export interface GetMatchOutput {
  eventId: string;
  opponent: string;
  date: string;
  timer: {
    startedAt: string | null;
    pausedElapsedSeconds: number;
    running: boolean;
  };
  serverTime: string;
  look: {
    teamName: string;
    gameFormat: string | null;
    kit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
    keeperKit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
  };
  teams: {
    number: number;
    label: string;
    scored: number | null;
    conceded: number | null;
    playerOfMatchId: string | null;
    periods: {
      number: number;
      formation: string | null;
      minutes: number | null;
      captainId: string | null;
      starters: {
        id: string;
        name: string;
        squadNumber: number;
        position: string;
        x: number;
        y: number;
        goalkeeper: boolean;
      }[];
      substitutes: {
        id: string;
        name: string;
        squadNumber: number;
        position: string;
        x: number;
        y: number;
        goalkeeper: boolean;
      }[];
    }[];
  }[];
  squad: {
    id: string;
    name: string;
    squadNumber: number;
  }[];
  events: {
    id: string;
    type: string;
    playerId: string;
    playerName: string;
    playerOnId: string | null;
    playerOnName: string | null;
    minute: number | null;
    period: number | null;
    note: string | null;
  }[];
  coachNotes: string;
  staffNotes: string;
}
/** A match for Game Day: the teams picked, the shared clock, the score and everything recorded so far; the team's staff only */
export function getMatch(input: GetMatchInput): Promise<GetMatchOutput> {
  return api.get<GetMatchOutput>(`/api/public/match` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"look":{"props":{"kit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}},"keeperKit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}}}}}}) as GetMatchOutput);
}

export interface GetMatchTacticsInput {
  eventId: string;
}
export interface GetMatchTacticsOutput {
  title: string;
  teamId: string;
  canManage: boolean;
  format: string;
  lineupShape: string | null;
  toRedraw: number;
  from: "now" | "evening" | "meeting" | "__unknown__";
  fromChoices: {
    value: "now" | "evening" | "meeting" | "__unknown__";
    label: string;
  }[];
  tactics: {
    id: string;
    name: string;
    message: string;
    jobs: {
      line: string;
      name: string;
      text: string;
    }[];
    shape: string | null;
    shared: boolean;
    drawing: string;
    shown: string;
    names: {
      [k: string]: string | undefined;
    };
    mine: string[];
    ownJobs: {
      name: string | null;
      line: string;
      text: string;
    }[];
  }[];
}
/** A match's tactics: all of them for the team's staff, and for players and parents the ones that are shared */
export function getMatchTactics(input: GetMatchTacticsInput): Promise<GetMatchTacticsOutput> {
  return api.get<GetMatchTacticsOutput>(`/api/public/match-tactics` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"from":{"enum":["now","evening","meeting"]},"fromChoices":{"items":{"props":{"value":{"enum":["now","evening","meeting"]}}}}}}) as GetMatchTacticsOutput);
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
    kit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    } | null;
  }[];
  players: {
    id: string;
    name: string;
    squadNumber: number;
    teamId: string;
    photoUrl: string | null;
  }[];
  worksHere: boolean;
  waitingFor: {
    id: string;
    name: string;
  }[];
}
/** The signed-in person, their teams and the players linked to their account */
export function getMe(): Promise<GetMeOutput> {
  return api.get<GetMeOutput>(`/api/public/me`).then((data) => _knownEnums(data, {"props":{"teams":{"items":{"props":{"kit":{"anyOf":{"object":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}}}}}}}}}) as GetMeOutput);
}

export interface GetMediaScreenInput {
  today: string;
  screen?: string;
  id?: string | null;
}
export interface GetMediaScreenOutput {
  screen: {
    title: string;
    detail: string | null;
    squads: {
      value: string;
      label: string;
    }[];
    squad: string;
    buttons: {
      label: string;
      tone: "main" | "plain" | "danger" | "__unknown__";
      go: {
        screen: string;
        id: string | null;
      } | null;
      form: {
        title: string;
        note: string | null;
        submit: string;
        action: string;
        fixed: {
          [k: string]: string | undefined;
        };
        fields: {
          key: string;
          label: string;
          hint: string | null;
          kind:
            | "text"
            | "long"
            | "number"
            | "email"
            | "phone"
            | "link"
            | "date"
            | "time"
            | "choice"
            | "tick"
            | "people"
            | "__unknown__";
          value: string;
          needed: boolean;
          max: number | null;
          options: {
            value: string;
            label: string;
          }[];
          when: {
            key: string;
            is: string[];
          } | null;
        }[];
        next: string | null;
        helper: {
          label: string;
          note: string;
          action: string;
          into: string;
        } | null;
      } | null;
      act: {
        action: string;
        fixed: {
          [k: string]: string | undefined;
        };
        confirm: string | null;
      } | null;
      link: string | null;
    }[];
    sections: {
      title: string | null;
      note: string | null;
      empty: string | null;
      rows: {
        key: string;
        title: string;
        lines: string[];
        tags: {
          text: string;
          tone: "plain" | "good" | "warn" | "bad" | "__unknown__";
        }[];
        bar: {
          share: number;
          mark: number | null;
        } | null;
        buttons: {
          label: string;
          tone: "main" | "plain" | "danger" | "__unknown__";
          go: {
            screen: string;
            id: string | null;
          } | null;
          form: {
            title: string;
            note: string | null;
            submit: string;
            action: string;
            fixed: {
              [k: string]: string | undefined;
            };
            fields: {
              key: string;
              label: string;
              hint: string | null;
              kind:
                | "text"
                | "long"
                | "number"
                | "email"
                | "phone"
                | "link"
                | "date"
                | "time"
                | "choice"
                | "tick"
                | "people"
                | "__unknown__";
              value: string;
              needed: boolean;
              max: number | null;
              options: {
                value: string;
                label: string;
              }[];
              when: {
                key: string;
                is: string[];
              } | null;
            }[];
            next: string | null;
            helper: {
              label: string;
              note: string;
              action: string;
              into: string;
            } | null;
          } | null;
          act: {
            action: string;
            fixed: {
              [k: string]: string | undefined;
            };
            confirm: string | null;
          } | null;
          link: string | null;
        }[];
        on?: number;
        value?: string;
        range?: {
          at: number;
          from: number;
          to: number;
        };
      }[];
      buttons: {
        label: string;
        tone: "main" | "plain" | "danger" | "__unknown__";
        go: {
          screen: string;
          id: string | null;
        } | null;
        form: {
          title: string;
          note: string | null;
          submit: string;
          action: string;
          fixed: {
            [k: string]: string | undefined;
          };
          fields: {
            key: string;
            label: string;
            hint: string | null;
            kind:
              | "text"
              | "long"
              | "number"
              | "email"
              | "phone"
              | "link"
              | "date"
              | "time"
              | "choice"
              | "tick"
              | "people"
              | "__unknown__";
            value: string;
            needed: boolean;
            max: number | null;
            options: {
              value: string;
              label: string;
            }[];
            when: {
              key: string;
              is: string[];
            } | null;
          }[];
          next: string | null;
          helper: {
            label: string;
            note: string;
            action: string;
            into: string;
          } | null;
        } | null;
        act: {
          action: string;
          fixed: {
            [k: string]: string | undefined;
          };
          confirm: string | null;
        } | null;
        link: string | null;
      }[];
      tabs?: string[];
      art?: {
        kind: string;
        words: string;
        on?: number;
        big?: {
          value: string;
          unit: string;
          label: string;
          said: string;
        };
        range?: {
          at: number;
          from: number;
          to: number;
        };
        note?: string;
        facts?: {
          value: string;
          label: string;
        }[];
        groups?: {
          label: string;
          bars: {
            share: number;
            text: string;
            label: string;
          }[];
        }[];
        line?: {
          points: number[];
          low: number | null;
          high: number | null;
          from: string;
          to: string;
        };
        split?: {
          share: number;
          label: string;
          text: string;
        }[];
        heat?: {
          squares: number[];
          thirds: boolean;
        };
        together?: {
          sides: number;
          parts: string[];
          start: string[][];
          players: {
            id: string;
            shown: string;
            number: string;
            detail: string;
            distance: number | null;
            highSpeed: number | null;
            sprints: number | null;
            topSpeed: number | null;
            ground: {
              part: number;
              squares: number[];
            }[];
          }[];
          pairs: {
            one: string;
            two: string;
            part: number;
            seconds: number;
            apart: number;
          }[];
        };
      }[];
    }[];
    then?: {
      action: string;
      fixed: {
        [k: string]: string | undefined;
      };
    };
  };
}
/** One Video and numbers screen, described for the phone to draw. `home` is the way in, or the only child or team the caller has. */
export function getMediaScreen(input: GetMediaScreenInput): Promise<GetMediaScreenOutput> {
  return api.get<GetMediaScreenOutput>(`/api/public/media` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"screen":{"props":{"buttons":{"items":{"props":{"tone":{"enum":["main","plain","danger"]},"form":{"anyOf":{"object":{"props":{"fields":{"items":{"props":{"kind":{"enum":["text","long","number","email","phone","link","date","time","choice","tick","people"]}}}}}}}}}}},"sections":{"items":{"props":{"rows":{"items":{"props":{"tags":{"items":{"props":{"tone":{"enum":["plain","good","warn","bad"]}}}},"buttons":{"items":{"props":{"tone":{"enum":["main","plain","danger"]},"form":{"anyOf":{"object":{"props":{"fields":{"items":{"props":{"kind":{"enum":["text","long","number","email","phone","link","date","time","choice","tick","people"]}}}}}}}}}}}}}},"buttons":{"items":{"props":{"tone":{"enum":["main","plain","danger"]},"form":{"anyOf":{"object":{"props":{"fields":{"items":{"props":{"kind":{"enum":["text","long","number","email","phone","link","date","time","choice","tick","people"]}}}}}}}}}}}}}}}}}}) as GetMediaScreenOutput);
}

export interface GetMediaSummaryOutput {
  shown: boolean;
  waiting: number;
  notices: number;
  newNotices: number;
  joining: {
    player: string;
    name: string;
    left: number;
  }[];
}
/** Whether to offer Video and numbers on the Home tab, and how many of the caller's players still need a permission answer. Also how many academy notices they have, and how many are new or wait for a yes, and the joining forms they still have to finish */
export function getMediaSummary(): Promise<GetMediaSummaryOutput> {
  return api.get<GetMediaSummaryOutput>(`/api/public/media-summary`);
}

export interface GetMedicalSummaryInput {
  teamId: string;
}
export interface GetMedicalSummaryOutput {
  players: {
    id: string;
    name: string;
    squadNumber: number;
    conditions: string | null;
    treatment: string | null;
  }[];
}
/** Every player in a team with a medical condition or treatment recorded; the team's staff only */
export function getMedicalSummary(input: GetMedicalSummaryInput): Promise<GetMedicalSummaryOutput> {
  return api.get<GetMedicalSummaryOutput>(`/api/public/players` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetMyQualificationsOutput {
  kinds: {
    value: string;
    label: string;
  }[];
  who: string;
  hint: string;
  items: {
    id: string;
    title: string;
    detail: string;
    when: string;
    state: "ok" | "soon" | "over" | "__unknown__";
    kind: string;
    awardedBy: string | null;
    gotOn: string | null;
    until: string | null;
  }[];
}
/** The signed-in person's own coaching badges, courses, first aid and other qualifications */
export function getMyQualifications(): Promise<GetMyQualificationsOutput> {
  return api.get<GetMyQualificationsOutput>(`/api/public/qualifications`).then((data) => _knownEnums(data, {"props":{"items":{"items":{"props":{"state":{"enum":["ok","soon","over"]}}}}}}) as GetMyQualificationsOutput);
}

export interface GetPlayerInput {
  id: string;
}
export interface GetPlayerOutput {
  id: string;
  name: string;
  shownName: string;
  squadNumber: number;
  goalkeeper: boolean;
  photoUrl: string | null;
  fitness: string | null;
  totals: {
    games: number;
    minutes: number;
    goals: number;
    assists: number;
    saves: number;
    yellowCards: number;
    redCards: number;
    captain: number;
    playerOfTheMatch: number;
  } | null;
  positions: {
    position: string;
    minutes: number;
  }[];
  games: {
    id: string;
    date: string;
    opponent: string | null;
    minutes: number;
    goals: number;
    assists: number;
    saves: number;
    captain: boolean;
    playerOfTheMatch: boolean;
    substitute: boolean;
    positions: {
      position: string;
      minutes: number;
    }[];
  }[];
  attributes: {
    group: string;
    name: string;
    value: number;
  }[];
  rateable: {
    group: string;
    name: string;
    value: number | null;
  }[];
  objectives: {
    id: string;
    title: string;
    description: string | null;
    status: string | null;
    reviewDate: string | null;
  }[];
  comments: {
    text: string;
    by: string | null;
    date: string | null;
  }[];
  playStyles: {
    value: string;
    label: string;
    emoji: string | null;
    imageUrl: string | null;
  }[];
  card: {
    shown: boolean;
    design: string;
    ratings: {
      key: string;
      value: number | null;
    }[];
    age: number | null;
    missing: string[];
  };
  manage: {
    teamId: string;
    dateOfBirth: string;
    subscriptionType: string | null;
    nameOnShirt: string | null;
    playerCode: string | null;
    parentCode: string | null;
    parentCodeExpires: string | null;
  } | null;
  academyPlan: boolean;
  oldPassport: boolean;
  parents: {
    name: string;
    email: string | null;
    phone: string | null;
    linked: boolean;
  }[];
  medical: {
    conditions: string | null;
    treatment: string | null;
  } | null;
  medicalHidden: boolean;
}
/** One player's profile: match numbers, recent games, attributes, objectives and coach comments. Staff of the team, or the account linked to the player */
export function getPlayer(input: GetPlayerInput): Promise<GetPlayerOutput> {
  const { id, ...rest } = input;
  return api.get<GetPlayerOutput>(`/api/public/players/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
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

export interface GetProfileOutput {
  name: string;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  kits: {
    staffId: string;
    teamName: string;
    items: {
      name: string;
      sizes: string[];
      size: string | null;
    }[];
  }[];
  links: {
    playerId: string;
    name: string;
    teamName: string;
    relationship: string;
  }[];
}
/** The signed-in person's own details, coaching kit sizes and linked players */
export function getProfile(): Promise<GetProfileOutput> {
  return api.get<GetProfileOutput>(`/api/public/profile`);
}

export interface GetSelectionInput {
  eventId: string;
}
export interface GetSelectionOutput {
  eventId: string;
  title: string;
  gameFormat: string;
  defaultMinutes: number;
  formations: {
    id: string;
    positions: {
      name: string;
      short: string;
      x: number;
      y: number;
    }[];
  }[];
  categories: {
    id: string;
    name: string;
  }[];
  squad: {
    id: string;
    name: string;
    squadNumber: number;
    goalkeeper: boolean;
    going: boolean | null;
    fitness: string | null;
    playDown: string | null;
  }[];
  teams: {
    number: number;
    categoryId: string | null;
    captainId: string | null;
    periods: {
      number: number;
      formation: string;
      minutes: number;
      starters: {
        slot: number;
        playerId: string;
      }[];
      substitutes: string[];
    }[];
    staff: string[];
  }[];
  staff: {
    id: string;
    name: string;
    roleLabel: string;
    going: boolean | null;
  }[];
  look: {
    teamName: string;
    gameFormat: string | null;
    kit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
    keeperKit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
  };
}
/** The team picked for an event, with the squad, their replies and the formations for the team's game format; the team's staff only */
export function getSelection(input: GetSelectionInput): Promise<GetSelectionOutput> {
  return api.get<GetSelectionOutput>(`/api/public/selection` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"look":{"props":{"kit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}},"keeperKit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}}}}}}) as GetSelectionOutput);
}

export interface GetSessionCareInput {
  eventId: string;
}
export interface GetSessionCareOutput {
  canEdit: boolean;
  headers: number | null;
  warmUp: ("kids" | "plus" | "own" | "__unknown__") | null;
  warmUpDone: boolean;
  warmUpPlan: string;
  lastWarmUpPlan: string | null;
  age: number | null;
  limitWords: string | null;
  limitFrom: string;
  noHeading: boolean;
  suggested: number | null;
  day: string;
  others: string[];
  matches: string[];
  advice: string[];
  every: "week" | "month" | "__unknown__";
  already: string[];
  warmUpWords: string;
  warmUps: {
    done: number;
    of: number;
  };
}
/** The care taken in a training session: its warm-up and any heading practice. Staff also get their association's limit for the squad's age, what goes against it, and which players have headed with another team */
export function getSessionCare(input: GetSessionCareInput): Promise<GetSessionCareOutput> {
  return api.get<GetSessionCareOutput>(`/api/public/session-care` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"warmUp":{"anyOf":{"string":{"enum":["kids","plus","own"]}}},"every":{"enum":["week","month"]}}}) as GetSessionCareOutput);
}

export interface GetSessionPlanInput {
  eventId: string;
}
export interface GetSessionPlanOutput {
  eventId: string;
  title: string;
  date: string;
  canEdit: boolean;
  objectives: string;
  intensity: string | null;
  totalMinutes: number;
  drills: {
    drillId: string | null;
    name: string;
    minutes: number;
    notes: string;
  }[];
}
/** The plan for a training session: what it is for, how hard, and its drills in order */
export function getSessionPlan(input: GetSessionPlanInput): Promise<GetSessionPlanOutput> {
  return api.get<GetSessionPlanOutput>(`/api/public/session-plan` + "?input=" + encodeURIComponent(JSON.stringify(input)));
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
    profile: boolean;
  }[];
  record: {
    played: number;
    won: number;
    drawn: number;
    lost: number;
    scored: number;
    conceded: number;
  } | null;
  academy: boolean;
}
/** A team's current players and its record this season */
export function getSquad(input: GetSquadInput): Promise<GetSquadOutput> {
  return api.get<GetSquadOutput>(`/api/public/squad` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetTeamAnalyticsInput {
  teamId: string;
}
export interface GetTeamAnalyticsOutput {
  seasonStart: string | null;
  seasonEnd: string | null;
  events: number;
  record: {
    played: number;
    won: number;
    drawn: number;
    lost: number;
    scored: number;
    conceded: number;
  } | null;
  attendance: {
    total: number;
    captain: number;
    byType: {
      type: string;
      label: string;
      count: number;
      percent: number;
    }[];
  };
  gameDay: {
    type: string;
    label: string;
    count: number;
  }[];
  players: {
    id: string;
    name: string;
    appearances: number;
    minutes: number;
    captain: number;
    recorded: {
      type: string;
      label: string;
      count: number;
    }[];
    positions: {
      position: string;
      minutes: number;
    }[];
  }[];
}
/** A team's season in numbers: results, attendance by event type, Game Day stats, and each player's appearances and minutes; the team's staff only */
export function getTeamAnalytics(input: GetTeamAnalyticsInput): Promise<GetTeamAnalyticsOutput> {
  return api.get<GetTeamAnalyticsOutput>(`/api/public/analytics` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetTeamSettingsInput {
  teamId: string;
}
export interface GetTeamSettingsOutput {
  teamId: string;
  canEdit: boolean;
  name: string;
  ageGroup: string;
  seasonStart: string | null;
  seasonEnd: string | null;
  gameFormat: string;
  gameMinutes: number | null;
  homeGround: string;
  managerName: string;
  managerEmail: string;
  managerPhone: string;
  nameDisplay: string;
  playerCards: boolean;
  joinCode: string | null;
  joinCodeExpires: string | null;
  plan: string;
  privacy: {
    key: string;
    label: string;
    on: boolean;
  }[];
}
/** A team's settings: its details, how names are shown, its join code and its privacy switches */
export function getTeamSettings(input: GetTeamSettingsInput): Promise<GetTeamSettingsOutput> {
  return api.get<GetTeamSettingsOutput>(`/api/public/team-settings` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetTeamSetupInput {
  teamId: string;
}
export interface GetTeamSetupOutput {
  teamId: string;
  canEdit: boolean;
  logoUrl: string | null;
  headerDisplay: string;
  headerImageUrl: string | null;
  kits: {
    key: string;
    label: string;
    design: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
  }[];
  attributes: {
    group: string;
    label: string;
    items: {
      id: string;
      name: string;
      enabled: boolean;
    }[];
  }[];
  categories: {
    id: string;
    name: string;
    description: string;
  }[];
  equipment: {
    id: string;
    name: string;
    description: string;
    quantity: number;
    condition: string;
  }[];
  kitItems: {
    id: string;
    name: string;
    category: string;
    kitType: string;
    sizes: string[];
  }[];
  sizes: {
    name: string;
    category: string;
  }[];
  kitIssues: {
    id: string;
    itemName: string;
    size: string | null;
    quantity: number;
    date: string;
    people: string[];
    coaching: boolean;
  }[];
  staff: {
    id: string;
    name: string;
    role: string;
  }[];
  players: {
    id: string;
    name: string;
    squadNumber: number;
    kitSizes: {
      item: string;
      size: string;
    }[];
  }[];
  club: {
    id: string;
    name: string;
    serialNumber: string | null;
  } | null;
}
/** A team's logo and header, kit designs, rated attributes, performance categories, equipment, kit and who it was issued to, and its club */
export function getTeamSetup(input: GetTeamSetupInput): Promise<GetTeamSetupOutput> {
  return api.get<GetTeamSetupOutput>(`/api/public/team-setup` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"kits":{"items":{"props":{"design":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}}}}}}}) as GetTeamSetupOutput);
}

export interface GetTripInput {
  id: string;
}
export interface GetTripOutput {
  trip: {
    id: string;
    teamId: string;
    teamName: string;
    name: string;
    destination: string;
    startsOn: string;
    endsOn: string;
    abroad: boolean;
    replyBy: string | null;
    stayName: string | null;
    stayAddress: string | null;
    stayPhone: string | null;
    officerName: string | null;
    officerPhone: string | null;
    homeContactName: string | null;
    homeContactPhone: string | null;
    kitList: string | null;
    info: string | null;
    status: "draft" | "shared" | "cancelled" | "__unknown__";
    runs: boolean;
    cares: boolean;
    items: {
      id: string;
      day: string;
      startsAt: string;
      endsAt: string | null;
      kind: "travel" | "match" | "training" | "meal" | "stay" | "free" | "other" | "__unknown__";
      title: string;
      place: string | null;
      detail: string | null;
    }[];
    staff: {
      id: string;
      name: string;
      job: string | null;
      firstAider: boolean;
      phone: string | null;
    }[];
    own: {
      playerId: string;
      name: string;
      room: string | null;
      going: boolean | null;
      mayAnswer: boolean;
      clearedAt: string | null;
      reply: {
        treatmentOk: boolean | null;
        contactOneName: string | null;
        contactOnePhone: string | null;
        contactTwoName: string | null;
        contactTwoPhone: string | null;
        medical: string | null;
        dietary: string | null;
        passportUntil: string | null;
      } | null;
    }[];
    people:
      | {
          playerId: string;
          name: string;
          squadNumber: number;
          room: string | null;
          going: boolean | null;
          repliedBy: string | null;
          repliedAt: string | null;
          passportOk: boolean | null;
          details: {
            treatmentOk: boolean | null;
            contactOneName: string | null;
            contactOnePhone: string | null;
            contactTwoName: string | null;
            contactTwoPhone: string | null;
            medical: string | null;
            dietary: string | null;
            passportUntil: string | null;
          } | null;
        }[]
      | null;
    counts:
      | {
          id: string;
          label: string;
          at: string;
          by: string;
          present: number;
          expected: number;
          missing: string[];
        }[]
      | null;
  };
  gaps: string[];
  squad: {
    playerId: string;
    name: string;
  }[];
}
/** One trip: its plan for families, plus players, replies and head counts for the staff who run it. gaps is what still needs doing and squad the players to choose from, both for staff */
export function getTrip(input: GetTripInput): Promise<GetTripOutput> {
  return api.get<GetTripOutput>(`/api/public/trip` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"trip":{"props":{"status":{"enum":["draft","shared","cancelled"]},"items":{"items":{"props":{"kind":{"enum":["travel","match","training","meal","stay","free","other"]}}}}}}}}) as GetTripOutput);
}

export interface InvitePersonInput {
  role:
    | "team_coach"
    | "team_assistant_manager"
    | "team_manager"
    | "parent"
    | "player"
    | "club_admin"
    | "club_chair"
    | "club_secretary";
  name: string;
  email: string;
  teamId?: string;
  playerId?: string;
  clubId?: string;
}
export interface InvitePersonOutput {
  link: string;
  sent: boolean;
}
/** Invites someone by email to a team's staff, a player's family or a club. Answers with the link, to pass on by hand, and whether the email went. Asking again renews the invitation that is open */
export function invitePerson(input: InvitePersonInput): Promise<InvitePersonOutput> {
  return api.post<InvitePersonOutput>(`/api/public/invite`, input);
}

export interface JoinTeamInput {
  teamCode?: string;
  as: "parent" | "player" | "staff";
  playerCode?: string;
}
export interface JoinTeamOutput {
  teamId: string;
  teamName: string;
  pending: boolean;
  playerName: string | null;
  joiningPlayer: string | null;
}
/** Joins a team: a parent or player with that player's code, staff with the team's code and its staff's approval */
export function joinTeam(input: JoinTeamInput): Promise<JoinTeamOutput> {
  return api.post<JoinTeamOutput>(`/api/public/join`, input);
}

export interface ListCalendarInput {
  teamId: string;
  from: string;
  to: string;
}
export interface ListCalendarOutput {
  events: {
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
    squad: string | null;
  }[];
}
/** Every event a team has between two days, past or coming, with the caller's replies */
export function listCalendar(input: ListCalendarInput): Promise<ListCalendarOutput> {
  return api.get<ListCalendarOutput>(`/api/public/calendar` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListClubsOutput {
  globalAdmin: boolean;
  clubs: {
    id: string;
    name: string;
    logoUrl: string | null;
    level: string;
    teams: number;
    role: string;
    canManage: boolean;
  }[];
}
/** The clubs the caller belongs to, or every club for a global admin */
export function listClubs(): Promise<ListClubsOutput> {
  return api.get<ListClubsOutput>(`/api/public/clubs`);
}

export interface ListDrillsOutput {
  drills: {
    id: string;
    name: string;
    description: string | null;
    minutes: number | null;
    difficulty: string | null;
    ageGroup: string | null;
    practiceDesign: string | null;
    howToPlay: string | null;
    coachTips: string[];
    playerTips: string[];
    variations: string[];
    equipment: string[];
    tags: {
      id: string;
      name: string;
    }[];
    hasVideo: boolean;
    mine: boolean;
    drawing: string | null;
  }[];
}
/** The drill library the caller may see: the club's shared drills and their own */
export function listDrills(): Promise<ListDrillsOutput> {
  return api.get<ListDrillsOutput>(`/api/public/drills`);
}

export interface ListFacilityBookingsInput {
  facilityId: string;
  from: string;
}
export interface ListFacilityBookingsOutput {
  facility: {
    id: string;
    name: string;
    description: string;
    bookableUnits: string;
  };
  canEdit: boolean;
  teams: {
    id: string;
    name: string;
  }[];
  bookings: {
    id: string;
    date: string;
    startTime: string;
    endTime: string;
    teamName: string | null;
    type: string | null;
  }[];
}
/** A club facility and its bookings from a day on, earliest first, for the club's members */
export function listFacilityBookings(input: ListFacilityBookingsInput): Promise<ListFacilityBookingsOutput> {
  return api.get<ListFacilityBookingsOutput>(`/api/public/facility-bookings` + "?input=" + encodeURIComponent(JSON.stringify(input)));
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
    squad: string | null;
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
    squad: string | null;
  }[];
}
/** A team's coming events with the caller's availability replies, and its recent matches */
export function listFixtures(input: ListFixturesInput): Promise<ListFixturesOutput> {
  return api.get<ListFixturesOutput>(`/api/public/fixtures` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListMyAcademiesOutput {
  academies: {
    id: string;
    name: string;
    logoUrl: string | null;
    canChangeLogo: boolean;
  }[];
}
/** The academies the caller works in: those they hold a role in, those whose squads they coach, and for an admin every academy */
export function listMyAcademies(): Promise<ListMyAcademiesOutput> {
  return api.get<ListMyAcademiesOutput>(`/api/public/academies`);
}

export interface ListPastEventsInput {
  teamId: string;
  offset?: number;
}
export interface ListPastEventsOutput {
  events: {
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
    squad: string | null;
  }[];
  more: boolean;
}
/** A team's past matches, training and other events, newest first, a page at a time */
export function listPastEvents(input: ListPastEventsInput): Promise<ListPastEventsOutput> {
  return api.get<ListPastEventsOutput>(`/api/public/fixtures-past` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListPlayStylesOutput {
  canManage: boolean;
  styles: {
    id: string;
    value: string;
    label: string;
    category: string;
    emoji: string | null;
    imageUrl: string | null;
  }[];
}
/** The play styles a player can be given, by position group; canManage is true for a global admin, who adds, changes and removes them */
export function listPlayStyles(): Promise<ListPlayStylesOutput> {
  return api.get<ListPlayStylesOutput>(`/api/public/play-styles`);
}

export interface ListTacticsInput {
  teamId: string;
  format?: string;
  ours?: string;
  theirs?: string;
  eventId?: string;
}
export interface ListTacticsOutput {
  formats: string[];
  format: string;
  shapes: {
    id: string;
    name: string;
  }[];
  ours: string;
  theirs: string;
  groups: {
    name: string;
    tactics: {
      id: string;
      name: string;
      message: string;
      jobs: {
        gk?: string;
        def?: string;
        mid?: string;
        fwd?: string;
      };
      shape: string | null;
      drawing: string;
    }[];
  }[];
  own: {
    id: string;
    name: string;
    message: string;
    jobs: {
      gk?: string;
      def?: string;
      mid?: string;
      fwd?: string;
    };
    shape: string | null;
    drawing: string;
  }[];
  blank: string;
}
/** The ready-made tactics laid out in the shapes asked for, and the ones the team has made; the team's staff only */
export function listTactics(input: ListTacticsInput): Promise<ListTacticsOutput> {
  return api.get<ListTacticsOutput>(`/api/public/tactics` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListTeamStaffInput {
  teamId: string;
}
export interface ListTeamStaffOutput {
  teamId: string;
  canManage: boolean;
  staff: {
    userId: string | null;
    staffId: string | null;
    name: string;
    email: string | null;
    role: string;
    roleLabel: string;
    hasAccount: boolean;
    you: boolean;
    qualifications: {
      id: string;
      title: string;
      detail: string;
      when: string;
      state: "ok" | "soon" | "over" | "__unknown__";
    }[];
  }[];
  academyStaff: {
    id: string;
    name: string;
    roleLabel: string;
    you: boolean;
    qualifications: {
      id: string;
      title: string;
      detail: string;
      when: string;
      state: "ok" | "soon" | "over" | "__unknown__";
    }[];
  }[];
  qualificationsNote: string;
  requests: {
    id: string;
    userId: string;
    name: string;
    email: string;
    requestedAt: string;
  }[];
}
/** A team's staff and the people waiting to join it as staff; the team's staff only */
export function listTeamStaff(input: ListTeamStaffInput): Promise<ListTeamStaffOutput> {
  return api.get<ListTeamStaffOutput>(`/api/public/staff` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"staff":{"items":{"props":{"qualifications":{"items":{"props":{"state":{"enum":["ok","soon","over"]}}}}}}},"academyStaff":{"items":{"props":{"qualifications":{"items":{"props":{"state":{"enum":["ok","soon","over"]}}}}}}}}}) as ListTeamStaffOutput);
}

export interface ListTrainingPlansInput {
  playerId: string;
}
export interface ListTrainingPlansOutput {
  playerId: string;
  playerName: string;
  asCoach: boolean;
  plans: {
    id: string;
    title: string;
    objective: string | null;
    setBy: string;
    canChange: boolean;
    status: string;
    startDate: string;
    endDate: string;
    weeklySessions: number | null;
    progress: {
      done: number;
      total: number;
      percent: number;
    };
    sessions: {
      id: string;
      title: string;
      description: string | null;
      plannedDate: string | null;
      minutes: number | null;
      intensity: number;
      location: string;
      drills: {
        drillId: string | null;
        name: string;
        minutes: number | null;
      }[];
      done: boolean;
      doneDate: string | null;
    }[];
  }[];
}
/** A player's individual training plans with their sessions and what has been done; staff of the team, or the account linked to the player */
export function listTrainingPlans(input: ListTrainingPlansInput): Promise<ListTrainingPlansOutput> {
  return api.get<ListTrainingPlansOutput>(`/api/public/training-plans` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListTripsOutput {
  trips: {
    id: string;
    teamId: string;
    teamName: string;
    name: string;
    destination: string;
    startsOn: string;
    endsOn: string;
    status: string;
    runs: boolean;
    waiting: number;
    replyBy: string | null;
    own: {
      playerId: string;
      name: string;
      going: boolean | null;
      mayAnswer: boolean;
    }[];
  }[];
  teams: {
    id: string;
    name: string;
    club: string;
  }[];
}
/** Trips away the caller runs, or that one of their players is on once the plan is shared. waiting counts the replies still owed: everyone's for staff, their own for a family */
export function listTrips(): Promise<ListTripsOutput> {
  return api.get<ListTripsOutput>(`/api/public/trips`);
}

export interface ListUsersInput {
  search?: string;
  offset?: number;
}
export interface ListUsersOutput {
  users: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    roles: string[];
    joined: string | null;
  }[];
  more: boolean;
}
/** Every account, fifty at a time, searched by name or email; global admins only */
export function listUsers(input: ListUsersInput = {}): Promise<ListUsersOutput> {
  return api.get<ListUsersOutput>(`/api/public/users` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface RecordMatchEventInput {
  eventId: string;
  playerId: string;
  type: "goal" | "assist" | "save" | "yellow_card" | "red_card" | "substitution";
  minute?: number;
  period?: number;
  playerOnId?: string;
}
export interface RecordMatchEventOutput {
  eventId: string;
  opponent: string;
  date: string;
  timer: {
    startedAt: string | null;
    pausedElapsedSeconds: number;
    running: boolean;
  };
  serverTime: string;
  look: {
    teamName: string;
    gameFormat: string | null;
    kit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
    keeperKit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
  };
  teams: {
    number: number;
    label: string;
    scored: number | null;
    conceded: number | null;
    playerOfMatchId: string | null;
    periods: {
      number: number;
      formation: string | null;
      minutes: number | null;
      captainId: string | null;
      starters: {
        id: string;
        name: string;
        squadNumber: number;
        position: string;
        x: number;
        y: number;
        goalkeeper: boolean;
      }[];
      substitutes: {
        id: string;
        name: string;
        squadNumber: number;
        position: string;
        x: number;
        y: number;
        goalkeeper: boolean;
      }[];
    }[];
  }[];
  squad: {
    id: string;
    name: string;
    squadNumber: number;
  }[];
  events: {
    id: string;
    type: string;
    playerId: string;
    playerName: string;
    playerOnId: string | null;
    playerOnName: string | null;
    minute: number | null;
    period: number | null;
    note: string | null;
  }[];
  coachNotes: string;
  staffNotes: string;
}
/** Records a goal, assist, save, card or substitution against a player, and returns the match as it now stands */
export function recordMatchEvent(input: RecordMatchEventInput): Promise<RecordMatchEventOutput> {
  return api.post<RecordMatchEventOutput>(`/api/public/match`, input).then((data) => _knownEnums(data, {"props":{"look":{"props":{"kit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}},"keeperKit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}}}}}}) as RecordMatchEventOutput);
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

export interface RemoveMatchEventInput {
  id: string;
}
export interface RemoveMatchEventOutput {
  eventId: string;
  opponent: string;
  date: string;
  timer: {
    startedAt: string | null;
    pausedElapsedSeconds: number;
    running: boolean;
  };
  serverTime: string;
  look: {
    teamName: string;
    gameFormat: string | null;
    kit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
    keeperKit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
  };
  teams: {
    number: number;
    label: string;
    scored: number | null;
    conceded: number | null;
    playerOfMatchId: string | null;
    periods: {
      number: number;
      formation: string | null;
      minutes: number | null;
      captainId: string | null;
      starters: {
        id: string;
        name: string;
        squadNumber: number;
        position: string;
        x: number;
        y: number;
        goalkeeper: boolean;
      }[];
      substitutes: {
        id: string;
        name: string;
        squadNumber: number;
        position: string;
        x: number;
        y: number;
        goalkeeper: boolean;
      }[];
    }[];
  }[];
  squad: {
    id: string;
    name: string;
    squadNumber: number;
  }[];
  events: {
    id: string;
    type: string;
    playerId: string;
    playerName: string;
    playerOnId: string | null;
    playerOnName: string | null;
    minute: number | null;
    period: number | null;
    note: string | null;
  }[];
  coachNotes: string;
  staffNotes: string;
}
/** Takes back something recorded in a match, and returns the match as it now stands */
export function removeMatchEvent(input: RemoveMatchEventInput): Promise<RemoveMatchEventOutput> {
  return api.delete<RemoveMatchEventOutput>(`/api/public/match` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"look":{"props":{"kit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}},"keeperKit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}}}}}}) as RemoveMatchEventOutput);
}

export interface RemoveMyQualificationInput {
  id: string;
}
export interface RemoveMyQualificationOutput {
  kinds: {
    value: string;
    label: string;
  }[];
  who: string;
  hint: string;
  items: {
    id: string;
    title: string;
    detail: string;
    when: string;
    state: "ok" | "soon" | "over" | "__unknown__";
    kind: string;
    awardedBy: string | null;
    gotOn: string | null;
    until: string | null;
  }[];
}
/** Removes one of the signed-in person's own qualifications */
export function removeMyQualification(input: RemoveMyQualificationInput): Promise<RemoveMyQualificationOutput> {
  return api.delete<RemoveMyQualificationOutput>(`/api/public/qualifications` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"items":{"items":{"props":{"state":{"enum":["ok","soon","over"]}}}}}}) as RemoveMyQualificationOutput);
}

export interface RemovePlayerFromTeamInput {
  id: string;
  comments?: string;
}
export interface RemovePlayerFromTeamOutput {
  left: boolean;
}
/** Marks a player as having left the team; their record stays with the club */
export function removePlayerFromTeam(input: RemovePlayerFromTeamInput): Promise<RemovePlayerFromTeamOutput> {
  return api.delete<RemovePlayerFromTeamOutput>(`/api/public/players` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface RemovePlayStyleInput {
  id: string;
}
export interface RemovePlayStyleOutput {
  removed: boolean;
}
/** Removes a play style from the list; players who carried it no longer show it. Global admins only */
export function removePlayStyle(input: RemovePlayStyleInput): Promise<RemovePlayStyleOutput> {
  return api.delete<RemovePlayStyleOutput>(`/api/public/play-styles` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface RemoveTacticInput {
  teamId: string;
  id: string;
}
export interface RemoveTacticOutput {
  removed: boolean;
}
/** Removes one of the team's own tactics; matches it was added to keep their copy */
export function removeTactic(input: RemoveTacticInput): Promise<RemoveTacticOutput> {
  return api.delete<RemoveTacticOutput>(`/api/public/tactics` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ReportAcademyConcernInput {
  academyId: string;
  playerId: string | null;
  about: string;
  body: string;
}
export interface ReportAcademyConcernOutput {
  alerted: boolean;
}
/** Gives a wellbeing concern to the academy's named officers. Nothing here can read it back; alerted is false when it was saved but no officer could be emailed */
export function reportAcademyConcern(input: ReportAcademyConcernInput): Promise<ReportAcademyConcernOutput> {
  return api.post<ReportAcademyConcernOutput>(`/api/public/academy-concern`, input);
}

export interface SaveClubInput {
  id?: string;
  name: string;
  level: "grassroots_junior" | "amateur_professional";
  referenceNumber?: string;
  nation?: "scotland" | "england" | "wales" | "northern_ireland";
}
export interface SaveClubOutput {
  id: string;
}
/** Creates a club, whose creator becomes its admin, or changes a club's name, level, nation or reference number */
export function saveClub(input: SaveClubInput): Promise<SaveClubOutput> {
  return api.post<SaveClubOutput>(`/api/public/clubs`, input);
}

export interface SaveDrillInput {
  id: string | null;
  name: string;
  minutes: number | null;
  description: string;
  practiceDesign: string;
  howToPlay: string;
  /**
   * @maxItems 40
   */
  coachTips: string[];
  /**
   * @maxItems 40
   */
  variations: string[];
  /**
   * @maxItems 40
   */
  bring: string[];
  /**
   * @maxItems 20
   */
  tagIds: string[];
  ageGroup: string | null;
  drawing: string;
}
export interface SaveDrillOutput {
  id: string;
}
/** Saves a drawn drill: a new one, a change to the caller's own, or their copy of someone else's */
export function saveDrill(input: SaveDrillInput): Promise<SaveDrillOutput> {
  return api.post<SaveDrillOutput>(`/api/public/drills`, input);
}

export interface SaveEventInput {
  id?: string;
  teamId: string;
  type: "training" | "fixture" | "friendly" | "tournament" | "festival" | "social" | "fundraising";
  title?: string;
  opponent?: string;
  date: string;
  startTime?: string | null;
  endTime?: string | null;
  meetTime?: string | null;
  place?: string;
  home?: boolean;
  notes?: string;
  kit?: "home" | "away" | "training";
  gathering?: {
    cost: string | null;
    link: string | null;
    raisingFor: string | null;
    target: number | null;
    raised: number | null;
  } | null;
  teams?: number;
  invite?:
    | {
        kind: "everyone";
      }
    | {
        kind: "players";
      }
    | {
        kind: "staff";
      }
    | {
        kind: "picked";
        /**
         * @minItems 1
         * @maxItems 200
         */
        playerIds: string[];
        staff?: boolean;
      };
  repeat?: {
    pattern: "weekly" | "biweekly" | "monthly";
    occurrences?: number;
    until?: string;
  };
}
export interface SaveEventOutput {
  id: string;
  created: number;
}
/** Creates an event for a team and invites everyone in it, or changes an existing event; the team's staff only */
export function saveEvent(input: SaveEventInput): Promise<SaveEventOutput> {
  return api.post<SaveEventOutput>(`/api/public/events`, input);
}

export interface SaveMatchReportInput {
  eventId: string;
  /**
   * @minItems 1
   * @maxItems 20
   */
  teams: {
    number: number;
    scored: number | null;
    conceded: number | null;
    playerOfMatchId: string | null;
  }[];
  coachNotes: string;
  staffNotes: string;
}
export interface SaveMatchReportOutput {
  eventId: string;
  opponent: string;
  date: string;
  timer: {
    startedAt: string | null;
    pausedElapsedSeconds: number;
    running: boolean;
  };
  serverTime: string;
  look: {
    teamName: string;
    gameFormat: string | null;
    kit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
    keeperKit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
  };
  teams: {
    number: number;
    label: string;
    scored: number | null;
    conceded: number | null;
    playerOfMatchId: string | null;
    periods: {
      number: number;
      formation: string | null;
      minutes: number | null;
      captainId: string | null;
      starters: {
        id: string;
        name: string;
        squadNumber: number;
        position: string;
        x: number;
        y: number;
        goalkeeper: boolean;
      }[];
      substitutes: {
        id: string;
        name: string;
        squadNumber: number;
        position: string;
        x: number;
        y: number;
        goalkeeper: boolean;
      }[];
    }[];
  }[];
  squad: {
    id: string;
    name: string;
    squadNumber: number;
  }[];
  events: {
    id: string;
    type: string;
    playerId: string;
    playerName: string;
    playerOnId: string | null;
    playerOnName: string | null;
    minute: number | null;
    period: number | null;
    note: string | null;
  }[];
  coachNotes: string;
  staffNotes: string;
}
/** Saves a match's result for each team, its player of the match and the staff's notes */
export function saveMatchReport(input: SaveMatchReportInput): Promise<SaveMatchReportOutput> {
  return api.post<SaveMatchReportOutput>(`/api/public/match-report`, input).then((data) => _knownEnums(data, {"props":{"look":{"props":{"kit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}},"keeperKit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}}}}}}) as SaveMatchReportOutput);
}

export interface SaveMyQualificationInput {
  id: string | null;
  kind: "badge" | "first_aid" | "wellbeing" | "course" | "other";
  title: string;
  awardedBy: string | null;
  gotOn: string | null;
  until: string | null;
}
export interface SaveMyQualificationOutput {
  kinds: {
    value: string;
    label: string;
  }[];
  who: string;
  hint: string;
  items: {
    id: string;
    title: string;
    detail: string;
    when: string;
    state: "ok" | "soon" | "over" | "__unknown__";
    kind: string;
    awardedBy: string | null;
    gotOn: string | null;
    until: string | null;
  }[];
}
/** Adds one of the signed-in person's own qualifications, or changes one when its id is given; staff only */
export function saveMyQualification(input: SaveMyQualificationInput): Promise<SaveMyQualificationOutput> {
  return api.post<SaveMyQualificationOutput>(`/api/public/qualifications`, input).then((data) => _knownEnums(data, {"props":{"items":{"items":{"props":{"state":{"enum":["ok","soon","over"]}}}}}}) as SaveMyQualificationOutput);
}

export interface SavePassportWordsInput {
  playerId: string;
  about: string;
  foot: ("right" | "left" | "both") | null;
  likesToPlay: string;
}
export interface SavePassportWordsOutput {
  saved: boolean;
}
/** The player's own part of their development passport, written by them or their family. Empty words take it away */
export function savePassportWords(input: SavePassportWordsInput): Promise<SavePassportWordsOutput> {
  return api.post<SavePassportWordsOutput>(`/api/public/academy-passport`, input);
}

export interface SavePlayerInput {
  id?: string;
  teamId: string;
  name: string;
  squadNumber: number;
  dateOfBirth: string;
  goalkeeper: boolean;
  fitness: "green" | "amber" | "red";
  subscriptionType: "full_squad" | "training" | "trialist";
  nameOnShirt?: string;
  medicalConditions?: string;
  medicalTreatment?: string;
}
export interface SavePlayerOutput {
  id: string;
}
/** Adds a player to a team or changes a player's details; the team's staff only */
export function savePlayer(input: SavePlayerInput): Promise<SavePlayerOutput> {
  return api.post<SavePlayerOutput>(`/api/public/players`, input);
}

export interface SavePlayerCardInput {
  playerId: string;
  design?: "goldBallon" | "orangeStadium" | "blueChampions" | "pinkVortex" | "redCrystal" | "galaxyGems";
  /**
   * @maxItems 12
   */
  ratings?: {
    key: "PAC" | "SHO" | "PAS" | "DRI" | "DEF" | "PHY" | "DIV" | "HAN" | "KIC" | "REF" | "SPE" | "POS";
    value: number | null;
  }[];
}
export interface SavePlayerCardOutput {
  saved: boolean;
}
/** Changes a player's card: its look, its ratings or both; the team's staff and the player's own family */
export function savePlayerCard(input: SavePlayerCardInput): Promise<SavePlayerCardOutput> {
  return api.post<SavePlayerCardOutput>(`/api/public/player-card`, input);
}

export interface SavePlayerPhotoInput {
  playerId: string;
  photoBase64: string | null;
}
export interface SavePlayerPhotoOutput {
  photoUrl: string | null;
}
/** Changes a player's photo or takes it away; the team's staff and the player's own family */
export function savePlayerPhoto(input: SavePlayerPhotoInput): Promise<SavePlayerPhotoOutput> {
  return api.post<SavePlayerPhotoOutput>(`/api/public/player-photo`, input);
}

export interface SavePlayStyleInput {
  id?: string;
  label: string;
  category: "attacker" | "midfielder" | "defender" | "goalkeeper";
  emoji?: string;
  imageBase64?: string;
}
export interface SavePlayStyleOutput {
  id: string;
}
/** Adds a play style or changes one; global admins only */
export function savePlayStyle(input: SavePlayStyleInput): Promise<SavePlayStyleOutput> {
  return api.post<SavePlayStyleOutput>(`/api/public/play-styles`, input);
}

export interface SaveProfileInput {
  name?: string;
  phone?: string;
  photoBase64?: string;
  kit?: {
    staffId: string;
    sizes: {
      [k: string]: string | undefined;
    };
  };
}
export interface SaveProfileOutput {
  name: string;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  kits: {
    staffId: string;
    teamName: string;
    items: {
      name: string;
      sizes: string[];
      size: string | null;
    }[];
  }[];
  links: {
    playerId: string;
    name: string;
    teamName: string;
    relationship: string;
  }[];
}
/** Changes the signed-in person's name, phone number, photo or coaching kit sizes */
export function saveProfile(input: SaveProfileInput = {}): Promise<SaveProfileOutput> {
  return api.post<SaveProfileOutput>(`/api/public/profile`, input);
}

export interface SaveSelectionInput {
  eventId: string;
  /**
   * @minItems 1
   * @maxItems 8
   */
  teams: {
    number: number;
    categoryId: string | null;
    captainId: string | null;
    /**
     * @maxItems 40
     */
    staff?: string[];
    /**
     * @minItems 1
     * @maxItems 12
     */
    periods: {
      number: number;
      formation: string;
      minutes: number;
      /**
       * @maxItems 20
       */
      starters: {
        slot: number;
        playerId: string;
      }[];
      /**
       * @maxItems 40
       */
      substitutes: string[];
    }[];
  }[];
}
export interface SaveSelectionOutput {
  eventId: string;
  title: string;
  gameFormat: string;
  defaultMinutes: number;
  formations: {
    id: string;
    positions: {
      name: string;
      short: string;
      x: number;
      y: number;
    }[];
  }[];
  categories: {
    id: string;
    name: string;
  }[];
  squad: {
    id: string;
    name: string;
    squadNumber: number;
    goalkeeper: boolean;
    going: boolean | null;
    fitness: string | null;
    playDown: string | null;
  }[];
  teams: {
    number: number;
    categoryId: string | null;
    captainId: string | null;
    periods: {
      number: number;
      formation: string;
      minutes: number;
      starters: {
        slot: number;
        playerId: string;
      }[];
      substitutes: string[];
    }[];
    staff: string[];
  }[];
  staff: {
    id: string;
    name: string;
    roleLabel: string;
    going: boolean | null;
  }[];
  look: {
    teamName: string;
    gameFormat: string | null;
    kit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
    keeperKit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
  };
}
/** Saves the teams picked for an event: each period's formation, who plays where, the bench and the captain */
export function saveSelection(input: SaveSelectionInput): Promise<SaveSelectionOutput> {
  return api.post<SaveSelectionOutput>(`/api/public/selection`, input).then((data) => _knownEnums(data, {"props":{"look":{"props":{"kit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}},"keeperKit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}}}}}}) as SaveSelectionOutput);
}

export interface SaveSessionCareInput {
  eventId: string;
  headers: number | null;
  warmUp: ("kids" | "plus" | "own") | null;
  warmUpDone: boolean;
  warmUpPlan?: string;
}
export interface SaveSessionCareOutput {
  canEdit: boolean;
  headers: number | null;
  warmUp: ("kids" | "plus" | "own" | "__unknown__") | null;
  warmUpDone: boolean;
  warmUpPlan: string;
  lastWarmUpPlan: string | null;
  age: number | null;
  limitWords: string | null;
  limitFrom: string;
  noHeading: boolean;
  suggested: number | null;
  day: string;
  others: string[];
  matches: string[];
  advice: string[];
  every: "week" | "month" | "__unknown__";
  already: string[];
  warmUpWords: string;
  warmUps: {
    done: number;
    of: number;
  };
}
/** Saves a session's warm-up and heading practice; the team's staff only. Going over a limit is said and never refused */
export function saveSessionCare(input: SaveSessionCareInput): Promise<SaveSessionCareOutput> {
  return api.post<SaveSessionCareOutput>(`/api/public/session-care`, input).then((data) => _knownEnums(data, {"props":{"warmUp":{"anyOf":{"string":{"enum":["kids","plus","own"]}}},"every":{"enum":["week","month"]}}}) as SaveSessionCareOutput);
}

export interface SaveSessionPlanInput {
  eventId: string;
  objectives: string;
  intensity: ("low" | "medium" | "high") | null;
  /**
   * @maxItems 40
   */
  drills: {
    drillId: string | null;
    name: string;
    minutes: number;
    notes: string;
  }[];
}
export interface SaveSessionPlanOutput {
  eventId: string;
  title: string;
  date: string;
  canEdit: boolean;
  objectives: string;
  intensity: string | null;
  totalMinutes: number;
  drills: {
    drillId: string | null;
    name: string;
    minutes: number;
    notes: string;
  }[];
}
/** Saves the plan for a training session; the team's staff only */
export function saveSessionPlan(input: SaveSessionPlanInput): Promise<SaveSessionPlanOutput> {
  return api.post<SaveSessionPlanOutput>(`/api/public/session-plan`, input);
}

export interface SaveTacticInput {
  teamId: string;
  id: string | null;
  matchTacticId: string | null;
  name: string;
  message: string;
  jobs: {
    gk?: string;
    def?: string;
    mid?: string;
    fwd?: string;
  };
  format: string | null;
  shape: string | null;
  drawing: string;
}
export interface SaveTacticOutput {
  id: string;
}
/** Saves a drawn tactic: one of the team's own, new or changed, or a match's own copy; the team's staff only */
export function saveTactic(input: SaveTacticInput): Promise<SaveTacticOutput> {
  return api.post<SaveTacticOutput>(`/api/public/tactics`, input);
}

export interface SaveTeamSettingsInput {
  teamId: string;
  details?: {
    name: string;
    ageGroup: string;
    seasonStart: string | null;
    seasonEnd: string | null;
    gameFormat: "3-a-side" | "4-a-side" | "5-a-side" | "7-a-side" | "9-a-side" | "11-a-side";
    gameMinutes: number;
    homeGround: string;
    managerName: string;
    managerEmail: string;
    managerPhone: string;
    nameDisplay: "firstName" | "surname" | "fullName" | "initials";
  };
  privacy?: {
    key:
      | "show_scores_to_parents"
      | "show_scores_to_players"
      | "show_player_stats_to_parents"
      | "show_player_stats_to_players"
      | "hide_formation_from_parents"
      | "hide_formation_from_players"
      | "hide_gameday_from_parents"
      | "hide_gameday_from_players"
      | "hide_setup_from_parents"
      | "hide_setup_from_players"
      | "hide_team_selection_from_parents"
      | "hide_match_report_from_parents"
      | "hide_edit_button_from_parents"
      | "hide_delete_button_from_parents";
    on: boolean;
  }[];
  playerCards?: boolean;
  newJoinCode?: boolean;
}
export interface SaveTeamSettingsOutput {
  teamId: string;
  canEdit: boolean;
  name: string;
  ageGroup: string;
  seasonStart: string | null;
  seasonEnd: string | null;
  gameFormat: string;
  gameMinutes: number | null;
  homeGround: string;
  managerName: string;
  managerEmail: string;
  managerPhone: string;
  nameDisplay: string;
  playerCards: boolean;
  joinCode: string | null;
  joinCodeExpires: string | null;
  plan: string;
  privacy: {
    key: string;
    label: string;
    on: boolean;
  }[];
}
/** Changes a team's details, one or more privacy switches, whether players have cards, or makes a new join code; the team's staff only */
export function saveTeamSettings(input: SaveTeamSettingsInput): Promise<SaveTeamSettingsOutput> {
  return api.post<SaveTeamSettingsOutput>(`/api/public/team-settings`, input);
}

export interface SetAcademyLogoInput {
  academyId: string;
  photoBase64: string | null;
}
export interface SetAcademyLogoOutput {
  logoUrl: string | null;
}
/** An academy's own logo, or none, so that it shows its club's again; its head and administrators only */
export function setAcademyLogo(input: SetAcademyLogoInput): Promise<SetAcademyLogoOutput> {
  return api.post<SetAcademyLogoOutput>(`/api/public/academies`, input);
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

export interface SetEventStaffInput {
  eventId: string;
  group: number;
  /**
   * @maxItems 40
   */
  staff: string[];
}
export interface SetEventStaffOutput {
  staff: string[];
}
/** Puts staff down for one group of an event, kept in the same record as on the website; the team's staff only */
export function setEventStaff(input: SetEventStaffInput): Promise<SetEventStaffOutput> {
  return api.post<SetEventStaffOutput>(`/api/public/event-staff`, input);
}

export interface SetMatchTimerInput {
  eventId: string;
  action: "start" | "pause" | "reset";
}
export interface SetMatchTimerOutput {
  eventId: string;
  opponent: string;
  date: string;
  timer: {
    startedAt: string | null;
    pausedElapsedSeconds: number;
    running: boolean;
  };
  serverTime: string;
  look: {
    teamName: string;
    gameFormat: string | null;
    kit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
    keeperKit: {
      shirtColor: string;
      sleeveColor: string;
      stripeColor: string;
      shortsColor: string;
      socksColor: string;
      collarColor: string;
      pattern:
        | "solid"
        | "stripes"
        | "hoops"
        | "halves"
        | "sash"
        | "pinstripes"
        | "band"
        | "chevron"
        | "shoulders"
        | "fade"
        | "__unknown__";
      numberColor: string;
      collarStyle: "crew" | "v" | "__unknown__";
      longSleeves: boolean;
    };
  };
  teams: {
    number: number;
    label: string;
    scored: number | null;
    conceded: number | null;
    playerOfMatchId: string | null;
    periods: {
      number: number;
      formation: string | null;
      minutes: number | null;
      captainId: string | null;
      starters: {
        id: string;
        name: string;
        squadNumber: number;
        position: string;
        x: number;
        y: number;
        goalkeeper: boolean;
      }[];
      substitutes: {
        id: string;
        name: string;
        squadNumber: number;
        position: string;
        x: number;
        y: number;
        goalkeeper: boolean;
      }[];
    }[];
  }[];
  squad: {
    id: string;
    name: string;
    squadNumber: number;
  }[];
  events: {
    id: string;
    type: string;
    playerId: string;
    playerName: string;
    playerOnId: string | null;
    playerOnName: string | null;
    minute: number | null;
    period: number | null;
    note: string | null;
  }[];
  coachNotes: string;
  staffNotes: string;
}
/** Starts, pauses or resets a match's shared clock, which keeps running for everyone recording the match */
export function setMatchTimer(input: SetMatchTimerInput): Promise<SetMatchTimerOutput> {
  return api.post<SetMatchTimerOutput>(`/api/public/match-timer`, input).then((data) => _knownEnums(data, {"props":{"look":{"props":{"kit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}},"keeperKit":{"props":{"pattern":{"enum":["solid","stripes","hoops","halves","sash","pinstripes","band","chevron","shoulders","fade"]},"collarStyle":{"enum":["crew","v"]}}}}}}}) as SetMatchTimerOutput);
}

export interface SetPlayerPlayStylesInput {
  playerId: string;
  /**
   * @maxItems 3
   */
  values: string[];
}
export interface SetPlayerPlayStylesOutput {
  values: string[];
}
/** Sets the play styles a player carries, three at most; the team's staff and the player's own family */
export function setPlayerPlayStyles(input: SetPlayerPlayStylesInput): Promise<SetPlayerPlayStylesOutput> {
  return api.post<SetPlayerPlayStylesOutput>(`/api/public/player-play-styles`, input);
}

export interface ShareLineupInput {
  eventId: string;
  shared: boolean;
}
export interface ShareLineupOutput {
  parents: boolean;
  players: boolean;
}
/** Shows one match's line-up to its players and parents, or keeps it to the staff, whatever the team's settings say; the team's staff only */
export function shareLineup(input: ShareLineupInput): Promise<ShareLineupOutput> {
  return api.post<ShareLineupOutput>(`/api/public/lineup-sharing`, input);
}

export interface SplitTeamInput {
  teamId: string;
  name: string;
  /**
   * @minItems 1
   * @maxItems 200
   */
  playerIds: string[];
}
export interface SplitTeamOutput {
  teamId: string;
  name: string;
  moved: number;
}
/** Splits a team in two: makes a new team with the same set-up and staff and moves the chosen players to it; the team's manager, its club's admins or a global admin */
export function splitTeam(input: SplitTeamInput): Promise<SplitTeamOutput> {
  return api.post<SplitTeamOutput>(`/api/public/team-split`, input);
}

export interface UnlinkPlayerInput {
  playerId: string;
}
export interface UnlinkPlayerOutput {
  name: string;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  kits: {
    staffId: string;
    teamName: string;
    items: {
      name: string;
      sizes: string[];
      size: string | null;
    }[];
  }[];
  links: {
    playerId: string;
    name: string;
    teamName: string;
    relationship: string;
  }[];
}
/** Removes the link between the signed-in account and a player; the player's record stays with the team */
export function unlinkPlayer(input: UnlinkPlayerInput): Promise<UnlinkPlayerOutput> {
  return api.delete<UnlinkPlayerOutput>(`/api/public/profile` + "?input=" + encodeURIComponent(JSON.stringify(input)));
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
