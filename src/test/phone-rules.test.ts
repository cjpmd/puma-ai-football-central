import { describe, expect, it } from "vitest";

import {
  ageOn,
  attributesAfterRating,
  cardDesignOf,
  cardRatings,
  kitSizesOf,
  bookingClash,
  clubAgeGroups,
  availabilityStatus,
  canManageClub,
  canSeeLineup,
  lineupSeenBy,
  canSeePlayerStats,
  canSeeScores,
  cardToRecord,
  clubRoleWord,
  eventTitle,
  forecastInReach,
  matchClockSeconds,
  nextMatchTimer,
  parentAccess,
  playerPlayStyles,
  playStyleValue,
  periodProblem,
  planProgress,
  positionGroup,
  positionShort,
  privacyWithDefaults,
  repeatDates,
  scoresAfterReport,
  goingFromStatus,
  isAccountReplyClash,
  isStaffRole,
  parseScores,
  seasonRecord,
  sessionPlanProblem,
  staffRoleWord,
  teamAnalytics,
} from "@/lib/phone-rules";

describe("score visibility", () => {
  const hidden = { showScoresToParents: false, showScoresToPlayers: false };

  it("always shows scores to staff, even when they are also a parent", () => {
    expect(canSeeScores({ staff: true, parent: true, player: false }, hidden)).toBe(true);
  });

  it("hides scores from parents when the team hides them from parents", () => {
    expect(canSeeScores({ staff: false, parent: true, player: false }, { showScoresToParents: false, showScoresToPlayers: true })).toBe(false);
  });

  it("hides scores from players when the team hides them from players", () => {
    expect(canSeeScores({ staff: false, parent: false, player: true }, { showScoresToParents: true, showScoresToPlayers: false })).toBe(false);
  });

  it("shows scores to parents and players by default", () => {
    expect(canSeeScores({ staff: false, parent: true, player: true }, { showScoresToParents: true, showScoresToPlayers: true })).toBe(true);
  });
});

describe("staff roles", () => {
  it("treats managers and coaches as staff, and parents and players as not", () => {
    expect(isStaffRole("team_manager")).toBe(true);
    expect(isStaffRole("coach")).toBe(true);
    expect(isStaffRole("team_parent")).toBe(false);
    expect(isStaffRole("team_player")).toBe(false);
  });
});

describe("scores", () => {
  it("reads one score per team an event was played as", () => {
    expect(parseScores({ team_1: "5", opponent_1: "2", team_2: "5", opponent_2: "8", performance_analysis: {} }, true)).toEqual([
      { label: "Team 1", scored: 5, conceded: 2 },
      { label: "Team 2", scored: 5, conceded: 8 },
    ]);
  });

  it("leaves a single team's score unlabelled", () => {
    expect(parseScores({ team_1: "2", opponent_1: "3" }, true)).toEqual([{ label: null, scored: 2, conceded: 3 }]);
  });

  it("reads home and away scores from our side when playing away", () => {
    expect(parseScores({ home: 1, away: 4 }, false)).toEqual([{ label: null, scored: 4, conceded: 1 }]);
  });

  it("has no score for an event without one", () => {
    expect(parseScores(null, true)).toEqual([]);
    expect(parseScores({ performance_analysis: {} }, true)).toEqual([]);
  });

  it("adds games up into a record", () => {
    expect(seasonRecord([{ label: null, scored: 3, conceded: 1 }, { label: null, scored: 2, conceded: 2 }, { label: null, scored: 0, conceded: 1 }])).toEqual({
      played: 3,
      won: 1,
      drawn: 1,
      lost: 1,
      scored: 5,
      conceded: 4,
    });
  });
});

describe("availability replies", () => {
  it("stores going as available, not going as unavailable and no reply as pending", () => {
    expect(availabilityStatus(true)).toBe("available");
    expect(availabilityStatus(false)).toBe("unavailable");
    expect(availabilityStatus(null)).toBe("pending");
  });

  it("reads a stored status back as a reply", () => {
    expect(goingFromStatus("available")).toBe(true);
    expect(goingFromStatus("unavailable")).toBe(false);
    expect(goingFromStatus("pending")).toBe(null);
  });
});

describe("a parent replying for two children in one event", () => {
  it("recognises the second child's reply being refused because the account already replied", () => {
    expect(
      isAccountReplyClash({
        code: "23505",
        message: 'duplicate key value violates unique constraint "event_availability_event_id_user_id_role_key"',
      }),
    ).toBe(true);
  });

  it("does not mistake a reply that already exists for that player, or any other failure", () => {
    expect(isAccountReplyClash({ code: "23505", message: 'duplicate key value violates unique constraint "event_availability_player_unique"' })).toBe(false);
    expect(isAccountReplyClash({ code: "42501", message: "new row violates row-level security policy" })).toBe(false);
    expect(isAccountReplyClash(null)).toBe(false);
  });
});

describe("line-up visibility", () => {
  const hidden = { hideFormationFromParents: true, hideFormationFromPlayers: true };
  const shown = { hideFormationFromParents: false, hideFormationFromPlayers: false };

  it("always shows the line-up to staff, even when they are also a parent or player", () => {
    expect(canSeeLineup({ staff: true, parent: true, player: true }, hidden)).toBe(true);
  });

  it("hides the line-up from parents and players until the team shows it", () => {
    expect(canSeeLineup({ staff: false, parent: true, player: false }, hidden)).toBe(false);
    expect(canSeeLineup({ staff: false, parent: false, player: true }, hidden)).toBe(false);
    expect(canSeeLineup({ staff: false, parent: true, player: false }, shown)).toBe(true);
    expect(canSeeLineup({ staff: false, parent: false, player: true }, shown)).toBe(true);
  });

  it("sets parents and players separately", () => {
    const parentsOnly = { hideFormationFromParents: false, hideFormationFromPlayers: true };
    expect(canSeeLineup({ staff: false, parent: true, player: false }, parentsOnly)).toBe(true);
    expect(canSeeLineup({ staff: false, parent: false, player: true }, parentsOnly)).toBe(false);
  });
});

describe("player match numbers", () => {
  it("shows them to staff whatever the team's setting", () => {
    expect(canSeePlayerStats({ staff: true, parent: false, player: false }, { showPlayerStatsToParents: false, showPlayerStatsToPlayers: false })).toBe(true);
  });

  it("follows the team's setting for parents and for players", () => {
    const parentsOff = { showPlayerStatsToParents: false, showPlayerStatsToPlayers: true };
    expect(canSeePlayerStats({ staff: false, parent: true, player: false }, parentsOff)).toBe(false);
    expect(canSeePlayerStats({ staff: false, parent: false, player: true }, parentsOff)).toBe(true);
  });

  it("shows nothing to someone with no place in the team", () => {
    expect(canSeePlayerStats({ staff: false, parent: false, player: false }, { showPlayerStatsToParents: true, showPlayerStatsToPlayers: true })).toBe(false);
  });
});

describe("event titles", () => {
  it("keeps a title that was typed", () => {
    expect(eventTitle("training", "  Indoor session ", null)).toBe("Indoor session");
  });

  it("names an untitled event from its type and opponent", () => {
    expect(eventTitle("training", "", null)).toBe("Training");
    expect(eventTitle("fixture", null, "Riverside")).toBe("vs Riverside");
    expect(eventTitle("friendly", "", "")).toBe("Match");
    expect(eventTitle("social", "", null)).toBe("Social");
    expect(eventTitle("fundraising", " Race night ", null)).toBe("Race night");
    expect(eventTitle("travel", "", null)).toBe("Event");
  });
});

describe("the match clock", () => {
  const kickOff = Date.parse("2026-01-10T10:00:00Z");

  it("keeps running on the wall clock while nobody is looking", () => {
    const running = nextMatchTimer({ startedAt: null, pausedElapsedSeconds: 0, running: false }, "start", kickOff);
    expect(matchClockSeconds(running, kickOff + 12 * 60_000 + 5_000)).toBe(12 * 60 + 5);
  });

  it("banks the time at a pause and carries on from it", () => {
    const running = nextMatchTimer({ startedAt: null, pausedElapsedSeconds: 0, running: false }, "start", kickOff);
    const paused = nextMatchTimer(running, "pause", kickOff + 25 * 60_000);
    expect(paused).toEqual({ startedAt: null, pausedElapsedSeconds: 1500, running: false });
    expect(matchClockSeconds(paused, kickOff + 40 * 60_000)).toBe(1500);
    const again = nextMatchTimer(paused, "start", kickOff + 40 * 60_000);
    expect(matchClockSeconds(again, kickOff + 41 * 60_000)).toBe(1560);
  });

  it("does not restart a clock a second person starts", () => {
    const running = nextMatchTimer({ startedAt: null, pausedElapsedSeconds: 0, running: false }, "start", kickOff);
    expect(nextMatchTimer(running, "start", kickOff + 60_000)).toEqual(running);
  });

  it("goes back to zero on reset", () => {
    expect(nextMatchTimer({ startedAt: "2026-01-10T10:00:00Z", pausedElapsedSeconds: 90, running: true }, "reset", kickOff)).toEqual({
      startedAt: null,
      pausedElapsedSeconds: 0,
      running: false,
    });
  });
});

describe("cards", () => {
  it("turns a second yellow into a red", () => {
    expect(cardToRecord("yellow_card", true)).toEqual({ type: "red_card", note: "Second yellow card (automatic red)" });
    expect(cardToRecord("yellow_card", false)).toEqual({ type: "yellow_card", note: null });
    expect(cardToRecord("goal", true)).toEqual({ type: "goal", note: null });
  });
});

describe("the match report", () => {
  it("saves each team's score and player of the match and keeps the rest of the record", () => {
    const analysis = { positives: { on_ball: ["a"], off_ball: [] } };
    expect(
      scoresAfterReport({ team_1: "1", opponent_1: "0", potm_team_1: "old", performance_analysis: analysis }, [
        { number: 1, scored: 3, conceded: 2, playerOfMatchId: null },
        { number: 2, scored: 0, conceded: 0, playerOfMatchId: "p2" },
      ]),
    ).toEqual({ team_1: "3", opponent_1: "2", team_2: "0", opponent_2: "0", potm_team_2: "p2", performance_analysis: analysis });
  });

  it("clears a score that is taken back", () => {
    expect(scoresAfterReport({ team_1: "3", opponent_1: "2" }, [{ number: 1, scored: null, conceded: null, playerOfMatchId: null }])).toEqual({});
  });
});

describe("picking a team", () => {
  it("shortens positions the way the website draws them", () => {
    expect(positionShort("Goalkeeper")).toBe("GK");
    expect(positionShort("Defender Left")).toBe("DL");
    expect(positionShort("Midfielder Centre Left")).toBe("MCL");
    expect(positionShort("Striker Centre")).toBe("STC");
    expect(positionShort("Attacking Midfielder Centre")).toBe("AMC");
    expect(positionGroup("Attacking Midfielder Centre")).toBe("midfielder");
    expect(positionGroup("Defender Centre")).toBe("defender");
    expect(positionGroup("Striker Centre")).toBe("forward");
  });

  it("refuses a player picked twice in one period, on the pitch or the bench", () => {
    const squad = new Set(["a", "b", "c"]);
    expect(periodProblem({ starters: [{ slot: 0, playerId: "a" }, { slot: 1, playerId: "a" }], substitutes: [] }, 7, squad)).toMatch(/twice/);
    expect(periodProblem({ starters: [{ slot: 0, playerId: "a" }], substitutes: ["a"] }, 7, squad)).toMatch(/twice/);
  });

  it("refuses two players in one position, a position the formation lacks, and a player from outside the squad", () => {
    const squad = new Set(["a", "b"]);
    expect(periodProblem({ starters: [{ slot: 0, playerId: "a" }, { slot: 0, playerId: "b" }], substitutes: [] }, 7, squad)).toMatch(/same position/);
    expect(periodProblem({ starters: [{ slot: 7, playerId: "a" }], substitutes: [] }, 7, squad)).toMatch(/does not have/);
    expect(periodProblem({ starters: [{ slot: 0, playerId: "z" }], substitutes: [] }, 7, squad)).toMatch(/not in this team/);
  });

  it("accepts a period with players on the pitch and others on the bench", () => {
    expect(periodProblem({ starters: [{ slot: 0, playerId: "a" }], substitutes: ["b"] }, 7, new Set(["a", "b"]))).toBeNull();
  });
});

describe("managing a player", () => {
  it("lets staff manage parents, a parent read them, and hides them from the player themselves", () => {
    expect(parentAccess({ staff: true, relationship: "self" })).toBe("manage");
    expect(parentAccess({ staff: false, relationship: "parent" })).toBe("read");
    expect(parentAccess({ staff: false, relationship: "self" })).toBe("none");
    expect(parentAccess({ staff: false, relationship: null })).toBe("none");
  });

  it("rates the attributes named, on the 1 to 10 scale, and leaves the others alone", () => {
    const before = [
      { id: "tech-0", name: "First Touch", group: "technical", value: 7, enabled: true },
      { id: "tech-1", name: "Passing", group: "technical", value: 8, enabled: false },
    ];
    expect(attributesAfterRating(before, [{ name: "First Touch", value: 12 }, { name: "Unknown", value: 3 }])).toEqual([
      { id: "tech-0", name: "First Touch", group: "technical", value: 10, enabled: true },
      { id: "tech-1", name: "Passing", group: "technical", value: 8, enabled: false },
    ]);
  });
});

describe("team analytics", () => {
  const events = [
    { id: "m1", type: "fixture" },
    { id: "t1", type: "training" },
    { id: "t2", type: "training" },
  ];

  it("counts attendance from confirmed availability or from playing, once per event", () => {
    const { attendance, players } = teamAnalytics({
      events,
      played: [
        { eventId: "m1", playerId: "a", minutes: 25, position: "Defender Left", captain: true },
        { eventId: "m1", playerId: "a", minutes: 25, position: "Midfielder Right", captain: true },
      ],
      confirmed: [
        { eventId: "m1", playerId: "a" },
        { eventId: "t1", playerId: "a" },
        { eventId: "t1", playerId: "b" },
        { eventId: "t2", playerId: "b" },
      ],
      recorded: [],
    });
    expect(attendance.total).toBe(4);
    expect(attendance.byType).toEqual([
      { type: "training", count: 3, percent: 75 },
      { type: "fixture", count: 1, percent: 25 },
    ]);
    expect(attendance.captain).toBe(1);
    const a = players.find((player) => player.playerId === "a");
    expect(a).toMatchObject({ appearances: 2, minutes: 50, captain: 1 });
    expect(a?.positions).toEqual([
      { position: "Defender Left", minutes: 25 },
      { position: "Midfielder Right", minutes: 25 },
    ]);
  });

  it("counts a player picked without a reply as attending, and ignores a selection with no minutes", () => {
    const { attendance } = teamAnalytics({
      events,
      played: [
        { eventId: "m1", playerId: "c", minutes: 50, position: null, captain: false },
        { eventId: "m1", playerId: "d", minutes: 0, position: null, captain: false },
      ],
      confirmed: [],
      recorded: [],
    });
    expect(attendance.total).toBe(1);
  });

  it("groups Game Day events by kind, including a kind added later", () => {
    const { gameDay, players } = teamAnalytics({
      events,
      played: [],
      confirmed: [],
      recorded: [
        { playerId: "a", type: "goal" },
        { playerId: "a", type: "goal" },
        { playerId: "b", type: "tackle" },
      ],
    });
    expect(gameDay).toEqual([
      { type: "goal", count: 2 },
      { type: "tackle", count: 1 },
    ]);
    expect(players.find((player) => player.playerId === "a")?.recorded).toEqual({ goal: 2 });
  });
});

describe("training", () => {
  it("measures a plan by the sessions done", () => {
    expect(planProgress([{ done: true }, { done: false }, { done: true }])).toEqual({ done: 2, total: 3, percent: 67 });
    expect(planProgress([])).toEqual({ done: 0, total: 0, percent: 0 });
  });

  it("refuses a session plan with an unnamed drill or an impossible length", () => {
    expect(sessionPlanProblem([{ name: "Rondo", minutes: 15 }])).toBeNull();
    expect(sessionPlanProblem([{ name: " ", minutes: 15 }])).toMatch(/name/);
    expect(sessionPlanProblem([{ name: "Rondo", minutes: 0 }])).toMatch(/between 1 and 180/);
  });
});

describe("team settings", () => {
  it("names a staff role the same from either list", () => {
    expect(staffRoleWord("team_manager")).toBe("Manager");
    expect(staffRoleWord("assistant_manager")).toBe("Assistant manager");
    expect(staffRoleWord("team_coach")).toBe("Coach");
  });

  it("gives a team that never set its privacy the website's defaults", () => {
    const fresh = privacyWithDefaults(null);
    expect(fresh.show_scores_to_parents).toBe(true);
    expect(fresh.hide_formation_from_parents).toBe(true);
    expect(fresh.hide_gameday_from_players).toBe(true);
    expect(fresh.hide_match_report_from_parents).toBe(false);
  });

  it("keeps what a team chose, including a switch turned off", () => {
    const chosen = privacyWithDefaults({ show_scores_to_parents: false, hide_formation_from_parents: false, hide_edit_button_from_parents: null });
    expect(chosen.show_scores_to_parents).toBe(false);
    expect(chosen.hide_formation_from_parents).toBe(false);
    expect(chosen.hide_edit_button_from_parents).toBe(false);
  });
});

describe("clubs", () => {
  it("is run by its admins and chair, and by a global admin", () => {
    expect(canManageClub({ globalAdmin: false, clubRoles: ["club_admin"] })).toBe(true);
    expect(canManageClub({ globalAdmin: false, clubRoles: ["club_chair"] })).toBe(true);
    expect(canManageClub({ globalAdmin: true, clubRoles: [] })).toBe(true);
  });

  it("is only seen by its secretary and members", () => {
    expect(canManageClub({ globalAdmin: false, clubRoles: ["club_secretary", "club_member"] })).toBe(false);
    expect(canManageClub({ globalAdmin: false, clubRoles: [] })).toBe(false);
    expect(clubRoleWord("club_chair")).toBe("Chair");
  });
});

describe("repeating events", () => {
  it("repeats weekly on the day it starts, for the number of events asked", () => {
    expect(repeatDates("2026-01-06", "weekly", { occurrences: 3 })).toEqual(["2026-01-06", "2026-01-13", "2026-01-20"]);
  });

  it("repeats every two weeks until the last day, that day included", () => {
    expect(repeatDates("2026-01-06", "biweekly", { until: "2026-02-03" })).toEqual(["2026-01-06", "2026-01-20", "2026-02-03"]);
  });

  it("repeats monthly on the same day, or the month's last day when it is shorter", () => {
    expect(repeatDates("2026-01-31", "monthly", { occurrences: 4 })).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });

  it("crosses a clock change without losing a day, and never passes 100 events", () => {
    expect(repeatDates("2026-03-24", "weekly", { occurrences: 2 })).toEqual(["2026-03-24", "2026-03-31"]);
    expect(repeatDates("2026-01-06", "weekly", { until: "2099-01-01" })).toHaveLength(100);
  });
});

describe("the forecast", () => {
  it("is asked for today and the next five days only", () => {
    expect(forecastInReach("2026-05-05", "2026-05-05")).toBe(true);
    expect(forecastInReach("2026-05-10", "2026-05-05")).toBe(true);
    expect(forecastInReach("2026-05-11", "2026-05-05")).toBe(false);
    expect(forecastInReach("2026-05-04", "2026-05-05")).toBe(false);
  });
});

describe("play styles", () => {
  it("makes a new style's key from its name", () => {
    expect(playStyleValue("  Box-to-Box Engine! ")).toBe("box_to_box_engine");
    expect(playStyleValue("🔥")).toBe("");
  });

  it("reads a player's styles from a stored list, keeping three at most", () => {
    const all = ["engine", "guardian", "rock", "finisher"];
    expect(playerPlayStyles('["engine","guardian","rock","finisher"]', all)).toEqual(["engine", "guardian", "rock"]);
  });

  it("drops repeats and styles that no longer exist, and reads an older single key", () => {
    expect(playerPlayStyles('["engine","engine","gone"]', ["engine"])).toEqual(["engine"]);
    expect(playerPlayStyles("engine", ["engine"])).toEqual(["engine"]);
    expect(playerPlayStyles(null, ["engine"])).toEqual([]);
  });
});

describe("team set-up", () => {
  it("fills in the number, collar and sleeves an older kit design never had", async () => {
    const { kitDesignOf, lineupKits } = await import("@/lib/phone-rules");
    expect(kitDesignOf({ shirtColor: "#ffffff" }, "home")).toMatchObject({ numberColor: "#000000", collarStyle: "crew", longSleeves: false });
    expect(kitDesignOf({ shirtColor: "#1e3a8a" }, "goalkeeper")).toMatchObject({ numberColor: "#ffffff", longSleeves: true });
    expect(kitDesignOf({ longSleeves: false, collarStyle: "v", numberColor: "#FACC15" }, "goalkeeper")).toMatchObject({ longSleeves: false, collarStyle: "v", numberColor: "#facc15" });
    const designs = { home: { shirtColor: "#dc2626" }, away: { shirtColor: "#ffffff" }, goalkeeper: { shirtColor: "#facc15" } };
    expect(lineupKits(designs, "away").kit.shirtColor).toBe("#ffffff");
    expect(lineupKits(designs, null)).toMatchObject({ kit: { shirtColor: "#dc2626" }, keeperKit: { shirtColor: "#facc15" } });
  });

  it("reads an older kit design that only says it has stripes", async () => {
    const { kitDesignOf, kitDesignToStore } = await import("@/lib/phone-rules");
    const design = kitDesignOf({ shirtColor: "#DC2626", hasStripes: true });
    expect(design.pattern).toBe("stripes");
    expect(design.shirtColor).toBe("#dc2626");
    expect(design.sleeveColor).toBe("#dc2626");
    expect(kitDesignToStore({ ...design, pattern: "hoops" }).hasStripes).toBe(false);
  });
  it("gives a team that never chose the standard attributes, all on, and keeps a team's own choices", async () => {
    const { teamAttributeGroups } = await import("@/lib/phone-rules");
    const standard = [{ id: "passing", name: "Passing", group: "technical" }];
    const fresh = teamAttributeGroups(null, standard);
    expect(fresh.map((entry) => entry.group)).toEqual(["goalkeeping", "technical", "physical", "mental"]);
    expect(fresh[1]?.items).toEqual([{ id: "passing", name: "Passing", enabled: true }]);
    const chosen = teamAttributeGroups({ technical: [{ id: "x", name: "Weak foot", enabled: false }] }, standard);
    expect(chosen[1]?.items).toEqual([{ id: "x", name: "Weak foot", enabled: false }]);
  });
});

describe("rating a player on the team's attributes", () => {
  it("offers only what the team has switched on, with the player's rating where there is one", async () => {
    const { attributesToRate } = await import("@/lib/phone-rules");
    const team = [{ group: "technical", items: [{ id: "p", name: "Passing", enabled: true }, { id: "d", name: "Dribbling", enabled: false }, { id: "w", name: "Weak foot", enabled: true }] }];
    expect(attributesToRate([{ name: "Passing", value: 8 }, { name: "Dribbling", value: 6 }], team)).toEqual([
      { id: "p", group: "technical", name: "Passing", value: 8 },
      { id: "w", group: "technical", name: "Weak foot", value: null },
    ]);
  });
  it("adds a first rating for a team attribute the player did not have, and ignores names the team does not rate", async () => {
    const { attributesAfterRating } = await import("@/lib/phone-rules");
    const after = attributesAfterRating([{ id: "p", name: "Passing", group: "technical", value: 5 }], [{ name: "Passing", value: 7 }, { name: "Weak foot", value: 12 }, { name: "Made up", value: 3 }], [
      { id: "w", name: "Weak foot", group: "technical" },
    ]);
    expect(after).toEqual([
      { id: "p", name: "Passing", group: "technical", value: 7 },
      { id: "w", name: "Weak foot", group: "technical", value: 10, enabled: true },
    ]);
  });
});

describe("club summary and facility bookings", () => {
  it("counts a club's teams and players by age group, youngest first, with unnamed age groups last", () => {
    expect(
      clubAgeGroups(
        [
          { id: "a", ageGroup: "U12" },
          { id: "b", ageGroup: "U8" },
          { id: "c", ageGroup: "U12" },
          { id: "d", ageGroup: null },
        ],
        ["a", "a", "b", "c", "d", "d", "d"],
      ),
    ).toEqual([
      { ageGroup: "U8", teams: 1, players: 1 },
      { ageGroup: "U12", teams: 2, players: 3 },
      { ageGroup: "Unspecified", teams: 1, players: 3 },
    ]);
  });

  it("refuses a booking that overlaps another on the same day, and allows one that starts as the other ends", () => {
    const booked = [{ startTime: "18:00:00", endTime: "19:00:00" }];
    expect(bookingClash(booked, { startTime: "18:30", endTime: "19:30" })).toBe(true);
    expect(bookingClash(booked, { startTime: "17:00", endTime: "20:00" })).toBe(true);
    expect(bookingClash(booked, { startTime: "19:00", endTime: "20:00" })).toBe(false);
    expect(bookingClash(booked, { startTime: "17:00", endTime: "18:00" })).toBe(false);
    expect(bookingClash([], { startTime: "18:00", endTime: "19:00" })).toBe(false);
  });
});

describe("a player's card", () => {
  it("reads the saved ratings, and says which are not set", () => {
    expect(cardRatings({ PAC: 84, SHO: 0, PAS: "71", DRI: 140 }, false).slice(0, 4)).toEqual([
      { key: "PAC", value: 84 },
      { key: "SHO", value: null },
      { key: "PAS", value: 71 },
      { key: "DRI", value: 99 },
    ]);
    expect(cardRatings(null, true)).toHaveLength(6);
    expect(cardRatings(null, true).every((entry) => entry.value === null)).toBe(true);
  });

  it("counts a birthday only once it has come", () => {
    expect(ageOn("2014-12-24", "2026-12-23")).toBe(11);
    expect(ageOn("2014-12-23", "2026-12-23")).toBe(12);
    expect(ageOn(null, "2026-12-23")).toBeNull();
    expect(ageOn("soon", "2026-12-23")).toBeNull();
  });

  it("falls back to a design it knows", () => {
    expect(cardDesignOf("galaxyGems")).toBe("galaxyGems");
    expect(cardDesignOf("not a design")).toBe(cardDesignOf(null));
  });
});

describe("kit sizes on a player's record", () => {
  it("leaves out the name for the shirt and anything empty", () => {
    expect(kitSizesOf({ nameOnShirt: "SMITH", Shirt: " YM ", Shorts: "", Socks: 3 })).toEqual([{ item: "Shirt", size: "YM" }]);
    expect(kitSizesOf(["YM"])).toEqual([]);
  });
});

describe("an event's words and times on the phone", () => {
  it("shows the website's description and notes as one, without repeating either", async () => {
    const { eventNotes } = await import("@/lib/phone-rules");
    expect(eventNotes("Grass pitch", " Park behind the school ")).toBe("Grass pitch\n\nPark behind the school");
    expect([eventNotes("Same", "Same"), eventNotes("", null), eventNotes(null, "Only notes")]).toEqual(["Same", null, "Only notes"]);
  });

  it("gives each team its own line only when they play at different times", async () => {
    const { teamTimes } = await import("@/lib/phone-rules");
    const row = (team_number: number, start: string | null, meet: string | null) => ({ team_number, start_time: start, meeting_time: meet });
    const none = new Map<number, string>();
    expect(teamTimes({ start_time: "10:00:00", meeting_time: null }, [row(2, "11:00:00", "10:30:00"), row(1, "10:00:00", "09:30:00")], new Map([[1, "Pumas"]]))).toEqual([
      { label: "Pumas", meetTime: "09:30", startTime: "10:00" },
      { label: "Team 2", meetTime: "10:30", startTime: "11:00" },
    ]);
    expect(teamTimes({ start_time: "10:00:00", meeting_time: null }, [row(1, "10:00:00", "09:30:00"), row(2, "10:00:00", "09:30:00")], none)).toEqual([{ label: null, meetTime: "09:30", startTime: "10:00" }]);
    expect(teamTimes({ start_time: "20:00:00", meeting_time: "19:15:00" }, [row(1, null, null)], none)).toEqual([{ label: null, meetTime: "19:15", startTime: "20:00" }]);
    expect(teamTimes({ start_time: null, meeting_time: null }, [], none)).toEqual([{ label: null, meetTime: null, startTime: null }]);
  });
});

describe("who sees one match's line-up", () => {
  const settings = { hide_formation_from_parents: false, hide_formation_from_players: true };
  it("goes by what was chosen for the match before the team's settings", () => {
    expect(lineupSeenBy(true, settings)).toEqual({ parents: true, players: true });
    expect(lineupSeenBy(false, settings)).toEqual({ parents: false, players: false });
  });
  it("follows the team's settings until then, and is kept to the staff when there are none", () => {
    expect(lineupSeenBy(null, settings)).toEqual({ parents: true, players: false });
    expect(lineupSeenBy(null, null)).toEqual({ parents: false, players: false });
  });
});
