import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { isTeamStaff, loadCaller, requireTeamAccess, requireTeamStaff } from "@/lib/phone-data.server";
import { setTeamShowsCards, teamShowsCards } from "@/lib/player-cards";
import { PRIVACY_SWITCHES, privacyWithDefaults, type PrivacyKey } from "@/lib/phone-rules";

type Db = Parameters<Parameters<typeof apiGet>[0]["handler"]>[0]["supabase"];
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const FORMATS = ["3-a-side", "4-a-side", "5-a-side", "7-a-side", "9-a-side", "11-a-side"] as const;
const NAMES = ["firstName", "surname", "fullName", "initials"] as const;
const YEAR = 365 * 24 * 60 * 60 * 1000;
const PRIVACY_COLUMNS = PRIVACY_SWITCHES.map((entry) => entry.key).join(", ");

const Settings = z.object({
  teamId: z.uuid(),
  canEdit: z.boolean(),
  name: z.string(),
  ageGroup: z.string(),
  seasonStart: z.string().nullable(),
  seasonEnd: z.string().nullable(),
  gameFormat: z.string(),
  gameMinutes: z.number().nullable(),
  homeGround: z.string(),
  managerName: z.string(),
  managerEmail: z.string(),
  managerPhone: z.string(),
  // How player names are drawn: "firstName", "surname", "fullName" or "initials".
  nameDisplay: z.string(),
  // Players are shown as cards with ratings; off gives them a plain profile.
  playerCards: z.boolean().default(true),
  // The code new parents, players and staff type to join; shown to the team's staff only.
  joinCode: z.string().nullable(),
  joinCodeExpires: z.string().nullable(),
  // The plan the team is on, as a word: "free", "basic" and so on.
  plan: z.string().default("free"),
  // Each privacy switch with its wording, in the order to show them.
  privacy: z.array(z.object({ key: z.string(), label: z.string(), on: z.boolean() })),
});

async function readSettings(supabase: Db, userId: string, teamId: string): Promise<z.input<typeof Settings>> {
  const caller = await loadCaller(supabase, userId);
  requireTeamAccess(caller, teamId);
  const staff = caller.isAdmin || isTeamStaff(caller, teamId);
  const [team, privacy, playerCards] = await Promise.all([
    supabase
      .from("teams")
      .select("name, age_group, season_start, season_end, game_format, game_duration, home_location, manager_name, manager_email, manager_phone, name_display_option, team_join_code, team_join_code_expires_at, subscription_type")
      .eq("id", teamId)
      .maybeSingle(),
    supabase.from("team_privacy_settings").select(PRIVACY_COLUMNS).eq("team_id", teamId).maybeSingle(),
    teamShowsCards(supabase, teamId),
  ]);
  if (team.error) throw team.error;
  if (privacy.error) throw privacy.error;
  if (!team.data) throw apiError(404, "Team not found");
  const switches = privacyWithDefaults(privacy.data as Partial<Record<PrivacyKey, boolean | null>> | null);
  return {
    teamId,
    canEdit: staff,
    name: team.data.name,
    ageGroup: team.data.age_group ?? "",
    seasonStart: team.data.season_start,
    seasonEnd: team.data.season_end,
    gameFormat: team.data.game_format,
    gameMinutes: team.data.game_duration,
    homeGround: team.data.home_location ?? "",
    managerName: staff ? (team.data.manager_name ?? "") : "",
    managerEmail: staff ? (team.data.manager_email ?? "") : "",
    managerPhone: staff ? (team.data.manager_phone ?? "") : "",
    nameDisplay: team.data.name_display_option ?? "firstName",
    playerCards,
    joinCode: staff ? team.data.team_join_code : null,
    joinCodeExpires: staff ? team.data.team_join_code_expires_at : null,
    plan: team.data.subscription_type ?? "free",
    privacy: PRIVACY_SWITCHES.map((entry) => ({ key: entry.key, label: entry.label, on: switches[entry.key] })),
  };
}

export const Route = createFileRoute("/api/public/team-settings")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getTeamSettings",
        summary: "A team's settings: its details, how names are shown, its join code and its privacy switches",
        input: z.object({ teamId: z.uuid() }),
        output: Settings,
        handler: ({ input, supabase, userId }) => readSettings(supabase, userId, input.teamId),
      }),
      apiPost({
        name: "saveTeamSettings",
        summary: "Changes a team's details, one or more privacy switches, whether players have cards, or makes a new join code; the team's staff only",
        input: z.object({
          teamId: z.uuid(),
          details: z
            .object({
              name: z.string().trim().min(1).max(120),
              ageGroup: z.string().trim().max(40),
              seasonStart: Day.nullable(),
              seasonEnd: Day.nullable(),
              gameFormat: z.enum(FORMATS),
              gameMinutes: z.number().int().min(1).max(200),
              homeGround: z.string().trim().max(300),
              managerName: z.string().trim().max(120),
              managerEmail: z.string().trim().max(200),
              managerPhone: z.string().trim().max(40),
              nameDisplay: z.enum(NAMES),
            })
            .optional(),
          privacy: z.array(z.object({ key: z.enum(PRIVACY_SWITCHES.map((entry) => entry.key) as [PrivacyKey, ...PrivacyKey[]]), on: z.boolean() })).optional(),
          playerCards: z.boolean().optional(),
          newJoinCode: z.boolean().optional(),
        }),
        output: Settings,
        handler: async ({ input, supabase, userId }) => {
          requireTeamStaff(await loadCaller(supabase, userId), input.teamId);
          const refused = apiError(403, "Only the team's manager and coaches can change its settings");

          if (input.details) {
            const d = input.details;
            if (d.seasonStart && d.seasonEnd && d.seasonEnd < d.seasonStart) throw apiError(400, "The season ends before it starts");
            const saved = await supabase
              .from("teams")
              .update({
                name: d.name,
                age_group: d.ageGroup,
                ...(d.seasonStart ? { season_start: d.seasonStart } : {}),
                ...(d.seasonEnd ? { season_end: d.seasonEnd } : {}),
                game_format: d.gameFormat,
                game_duration: d.gameMinutes,
                home_location: d.homeGround || null,
                manager_name: d.managerName || null,
                manager_email: d.managerEmail || null,
                manager_phone: d.managerPhone || null,
                name_display_option: d.nameDisplay,
              })
              .eq("id", input.teamId)
              .select("id");
            if (saved.error) throw saved.error;
            if (saved.data.length === 0) throw refused;
          }

          if (input.privacy && input.privacy.length > 0) {
            // A team that has never set its privacy gets the website's defaults for the switches not named here.
            const stored = await supabase.from("team_privacy_settings").select(PRIVACY_COLUMNS).eq("team_id", input.teamId).maybeSingle();
            if (stored.error) throw stored.error;
            const switches = privacyWithDefaults(stored.data as Partial<Record<PrivacyKey, boolean | null>> | null);
            for (const entry of input.privacy) switches[entry.key] = entry.on;
            const saved = await supabase.from("team_privacy_settings").upsert({ team_id: input.teamId, ...switches }, { onConflict: "team_id" }).select("id");
            if (saved.error?.code === "42501" || (!saved.error && saved.data.length === 0)) throw refused;
            if (saved.error) throw saved.error;
          }

          if (input.playerCards !== undefined && !(await setTeamShowsCards(supabase, input.teamId, input.playerCards))) throw refused;

          if (input.newJoinCode) {
            const team = await supabase.from("teams").select("name").eq("id", input.teamId).single();
            if (team.error) throw team.error;
            const code = await supabase.rpc("generate_team_join_code", { team_name: team.data.name });
            if (code.error || !code.data) throw code.error ?? apiError(500, "No code could be made");
            const saved = await supabase
              .from("teams")
              .update({ team_join_code: code.data, team_join_code_expires_at: new Date(Date.now() + YEAR).toISOString() })
              .eq("id", input.teamId)
              .select("id");
            if (saved.error) throw saved.error;
            if (saved.data.length === 0) throw refused;
          }
          return readSettings(supabase, userId, input.teamId);
        },
      }),
    ),
  },
});
