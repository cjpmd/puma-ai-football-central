import { describe, expect, it } from "vitest";

import { availabilityStatus, canSeeScores, goingFromStatus, isStaffRole, parseScores, seasonRecord } from "@/lib/phone-rules";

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
