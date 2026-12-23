import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const showsCards = vi.hoisted(() => ({ value: true as boolean | undefined }));
const access = vi.hoisted(() => ({ staff: false }));
vi.mock("@/hooks/useTeamCards", () => ({ useTeamCards: () => showsCards.value }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => stable.auth }));
vi.mock("@/contexts/AuthorizationContext", () => ({ useAuthorization: () => stable.authz }));

import { FifaStylePlayerCard } from "@/components/players/FifaStylePlayerCard";
import { teamShowsCards } from "@/lib/player-cards";
import type { Player } from "@/types";

const stable = { auth: { user: { id: "u" }, profile: { id: "u" }, loading: false }, authz: { hasPermission: () => access.staff, loading: false } };
const player = { id: "p", name: "Rory Smith", squadNumber: 7, team_id: "t", type: "outfield", funStats: { PAC: 84 } } as unknown as Player;

describe("a team's choice of player cards", () => {
  let host: HTMLElement;
  let root: Root;
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });
  const draw = () => act(() => root.render(<FifaStylePlayerCard player={player} onManageAttributes={() => {}} onViewStats={() => {}} />));

  it("draws the card with its ratings when cards are on", () => {
    showsCards.value = true;
    draw();
    expect(host.textContent).toContain("PAC");
  });

  it("draws a plain profile without ratings when cards are off, and gives the buttons only to those who manage the player", () => {
    showsCards.value = false;
    draw();
    expect(host.textContent).toContain("#7");
    expect(host.textContent).not.toContain("PAC");
    expect(host.textContent).not.toContain("Attributes");
    access.staff = true;
    act(() => root.unmount());
    root = createRoot(host);
    draw();
    expect(host.textContent).toContain("Attributes");
  });

  it("shows neither until the choice is known", () => {
    showsCards.value = undefined;
    draw();
    expect(host.textContent).toBe("");
  });

  it("counts cards as on while the database has no such setting, and passes any other failure on", async () => {
    const answering = (answer: unknown) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => answer }) }) }) }) as unknown as Parameters<typeof teamShowsCards>[0];
    expect(await teamShowsCards(answering({ data: null, error: { code: "42703" } }), "t")).toBe(true);
    expect(await teamShowsCards(answering({ data: { player_cards: false }, error: null }), "t")).toBe(false);
    await expect(teamShowsCards(answering({ data: null, error: { code: "500" } }), "t")).rejects.toMatchObject({ code: "500" });
  });
});
