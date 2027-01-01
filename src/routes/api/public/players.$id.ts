import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { fromAcademy, Passport } from "@/lib/academy/passport";
import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { FIFA_PLAY_STYLES } from "@/data/fifaPlayStyles";
import { dayFromToday, loadCaller, teamView } from "@/lib/phone-data.server";
import { withDetails } from "@/lib/player-details";
import { teamShowsCards } from "@/lib/player-cards";
import { ageOn, attributesToRate, cardDesignOf, cardRatings, parentAccess, playerPlayStyles, teamAttributeGroups } from "@/lib/phone-rules";
import { formatPlayerName } from "@/utils/nameUtils";
import { STANDARD_PLAYER_ATTRIBUTES } from "@/types/playerAttributes";

const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const str = (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value.trim() : null);
const list = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => !!item && typeof item === "object") : [];
const minutesByPosition = (value: unknown) =>
  value && typeof value === "object"
    ? Object.entries(value as Record<string, unknown>)
        .map(([position, minutes]) => ({ position, minutes: count(minutes) }))
        .filter((entry) => entry.minutes > 0)
        .sort((a, b) => b.minutes - a.minutes)
    : [];

const PositionMinutes = z.object({ position: z.string(), minutes: z.number() });

const Player = z.object({
  id: z.uuid(),
  // The name as it is stored, for the form that changes it; shownName is the same tidied up, for the top of the profile.
  name: z.string(),
  shownName: z.string(),
  squadNumber: z.number(),
  goalkeeper: z.boolean(),
  photoUrl: z.string().nullable(),
  // Fit to play, as the staff last set it: "green", "amber" or "red".
  fitness: z.string().nullable(),
  // Null when the team keeps match numbers from the caller.
  totals: z
    .object({
      games: z.number(),
      minutes: z.number(),
      goals: z.number(),
      assists: z.number(),
      saves: z.number(),
      yellowCards: z.number(),
      redCards: z.number(),
      captain: z.number(),
      playerOfTheMatch: z.number(),
    })
    .nullable(),
  positions: z.array(PositionMinutes),
  games: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      opponent: z.string().nullable(),
      minutes: z.number(),
      goals: z.number(),
      assists: z.number(),
      saves: z.number(),
      captain: z.boolean(),
      playerOfTheMatch: z.boolean(),
      substitute: z.boolean(),
      positions: z.array(PositionMinutes),
    }),
  ),
  attributes: z.array(z.object({ group: z.string(), name: z.string(), value: z.number() })),
  // What staff rate this player on: the attributes the team has switched on, with the rating so far or null. Empty for families.
  rateable: z.array(z.object({ group: z.string(), name: z.string(), value: z.number().nullable() })).default([]),
  objectives: z.array(z.object({ id: z.string().default(""), title: z.string(), description: z.string().nullable(), status: z.string().nullable(), reviewDate: z.string().nullable() })),
  comments: z.array(z.object({ text: z.string(), by: z.string().nullable(), date: z.string().nullable() })),
  // Up to three play styles the staff gave the player; emoji or imageUrl is the style's badge.
  playStyles: z.array(z.object({ value: z.string(), label: z.string(), emoji: z.string().nullable(), imageUrl: z.string().nullable() })).default([]),
  // The player's card, changed by the staff and the player's own family.
  card: z.object({
    // False when the team has turned cards off: show a plain profile.
    shown: z.boolean(),
    // Which of the six looks it has: "goldBallon", "orangeStadium", "blueChampions", "pinkVortex", "redCrystal" or "galaxyGems".
    design: z.string(),
    ratings: z.array(z.object({ key: z.string(), value: z.number().nullable() })),
    age: z.number().nullable(),
    // What the staff still have to fill in, in plain words. Empty for everyone else.
    missing: z.array(z.string()),
  }),
  // What the team's staff see and change. Null for everyone else.
  manage: z
    .object({
      teamId: z.uuid(),
      dateOfBirth: z.string(),
      // "full_squad", "training" or "trialist".
      subscriptionType: z.string().nullable(),
      nameOnShirt: z.string().nullable(),
      // The codes a player and a parent type to link their account.
      playerCode: z.string().nullable(),
      parentCode: z.string().nullable(),
      parentCodeExpires: z.string().nullable(),
    })
    .nullable()
    .default(null),
  // The player's parents and guardians: staff and parents see them, the player themselves does not.
  // The caller is the player or their family, and the player is in an academy squad: they have a plan to open.
  academyPlan: z.boolean().default(false),
  // They were in an academy before, and what they worked on there is still theirs to open.
  oldPassport: z.boolean().default(false),
  parents: z.array(z.object({ name: z.string(), email: z.string().nullable(), phone: z.string().nullable(), linked: z.boolean() })).default([]),
  // Null when nothing is recorded.
  medical: z.object({ conditions: z.string().nullable(), treatment: z.string().nullable() }).nullable(),
  // There may be notes this person can't read, which isn't the same as none.
  medicalHidden: z.boolean(),
});

export const Route = createFileRoute("/api/public/players/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPlayer",
        summary: "One player's profile: match numbers, recent games, attributes, objectives and coach comments. Staff of the team, or the account linked to the player",
        input: z.object({ id: z.uuid() }),
        output: Player,
        handler: async ({ input, supabase, userId }) => {
          const found = await supabase
            .from("players")
            .select(
              "id, name, squad_number, type, photo_url, team_id, availability, subscription_type, kit_sizes, play_style, card_design_id, fun_stats",
            )
            .eq("id", input.id)
            .maybeSingle();
          if (found.error) throw found.error;
          if (!found.data) throw apiError(404, "Player not found");
          const record = found.data;

          const caller = await loadCaller(supabase, userId);
          const view = await teamView(supabase, caller, record.team_id);
          // A profile is for the team's staff and for the player's own family, never for the rest of the squad.
          if (!view.staff && !caller.players.some((linked) => linked.id === record.id)) throw apiError(403, "This player's profile is not shared with you");
          const player = await withDetails(supabase, record);

          const [teamAttributes, showsCards, notes, codes, sees] = await Promise.all([
            supabase.from("teams").select("player_attributes").eq("id", player.team_id).maybeSingle(),
            teamShowsCards(supabase, player.team_id),
            supabase.from("player_medical").select("conditions, treatment").eq("player_id", player.id).maybeSingle(),
            view.staff ? supabase.from("player_codes").select("linking_code, parent_linking_code, parent_linking_code_expires_at").eq("player_id", player.id).maybeSingle() : null,
            supabase.rpc("sees_player_medical", { p_player: player.id }),
          ]);
          if (sees.error) throw sees.error;
          if (notes.error) throw notes.error;
          if (codes?.error) throw codes.error;
          const access = parentAccess({ staff: view.staff, relationship: caller.players.find((linked) => linked.id === player.id)?.relationship ?? null });
          let parents: { name: string; email: string | null; phone: string | null; linked: boolean }[] = [];
          if (access !== "none") {
            const [listed, links] = await Promise.all([
              supabase.from("parents").select("name, email, phone").eq("player_id", player.id),
              supabase.from("user_players").select("user_id").eq("player_id", player.id).eq("relationship", "parent"),
            ]);
            if (listed.error) throw listed.error;
            if (links.error) throw links.error;
            const ids = links.data.map((link) => link.user_id);
            const profiles = ids.length > 0 ? await supabase.from("profiles").select("id, name, email, phone").in("id", ids) : { data: [], error: null };
            if (profiles.error) throw profiles.error;
            parents = [
              ...profiles.data.map((profile) => ({ name: str(profile.name) ?? "Parent", email: access === "manage" ? str(profile.email) : null, phone: access === "manage" ? str(profile.phone) : null, linked: true })),
              ...listed.data.map((parent) => ({ name: str(parent.name) ?? "Parent", email: access === "manage" ? str(parent.email) : null, phone: access === "manage" ? str(parent.phone) : null, linked: false })),
            ];
          }
          const styles = await supabase.from("play_styles").select("value, label, icon_type, icon_emoji, icon_image_url").eq("is_active", true);
          if (styles.error) throw styles.error;
          // The website's own styles are drawn by the app, so they come with a name and no picture; an admin's have theirs.
          const styleByValue = new Map<string, { label: string; icon_type: string | null; icon_emoji: string | null; icon_image_url: string | null }>(styles.data.map((style) => [style.value, style]));
          for (const { value, label } of FIFA_PLAY_STYLES) if (!styleByValue.has(value)) styleByValue.set(value, { label, icon_type: null, icon_emoji: null, icon_image_url: null });
          // Left false when it can't be read, so a profile never fails to open because of the academy.
          const plan = caller.players.some((linked) => linked.id === player.id) ? await supabase.rpc("academy_family_plan", { p_player: player.id }) : null;
          const before = plan && !plan.error && plan.data === null ? Passport.safeParse((await supabase.rpc("player_passport", { p_player: player.id })).data).data : null;
          const kit = (player.kit_sizes && typeof player.kit_sizes === "object" ? player.kit_sizes : {}) as Record<string, unknown>;

          const stats = (player.match_stats && typeof player.match_stats === "object" ? player.match_stats : {}) as Record<string, unknown>;
          const showStats = view.playerStats;
          const medical = { conditions: str(notes.data?.conditions), treatment: str(notes.data?.treatment) };

          return {
            id: player.id,
            academyPlan: !!plan && !plan.error && plan.data !== null,
            oldPassport: !!before && fromAcademy(before),
            name: player.name,
            shownName: formatPlayerName(player.name, "fullName"),
            squadNumber: player.squad_number,
            goalkeeper: player.type === "goalkeeper",
            photoUrl: player.photo_url,
            fitness: str(player.availability),
            totals: showStats
              ? {
                  games: count(stats["totalGames"]),
                  minutes: count(stats["totalMinutes"]),
                  goals: count(stats["totalGoals"]),
                  assists: count(stats["totalAssists"]),
                  saves: count(stats["totalSaves"]),
                  yellowCards: count(stats["yellowCards"]),
                  redCards: count(stats["redCards"]),
                  captain: count(stats["captainGames"]),
                  playerOfTheMatch: count(stats["playerOfTheMatchCount"]),
                }
              : null,
            positions: showStats ? minutesByPosition(stats["minutesByPosition"]) : [],
            games: showStats
              ? list(stats["recentGames"])
                  .slice(0, 20)
                  .map((game, index) => ({
                    id: str(game["id"]) ?? String(index),
                    date: str(game["date"]) ?? "",
                    opponent: str(game["opponent"]),
                    minutes: count(game["minutes"]),
                    goals: count(game["goals"]),
                    assists: count(game["assists"]),
                    saves: count(game["saves"]),
                    captain: game["captain"] === true,
                    playerOfTheMatch: game["playerOfTheMatch"] === true,
                    substitute: game["wasSubstitute"] === true,
                    positions: minutesByPosition(game["minutesByPosition"]),
                  }))
              : [],
            rateable: view.staff ? attributesToRate(player.attributes, teamAttributeGroups(teamAttributes.data?.player_attributes, STANDARD_PLAYER_ATTRIBUTES)).map(({ group, name, value }) => ({ group, name, value })) : [],
            attributes: list(player.attributes)
              .filter((attribute) => attribute["enabled"] !== false && str(attribute["name"]))
              .map((attribute) => ({ group: str(attribute["group"]) ?? "other", name: str(attribute["name"]) ?? "", value: count(attribute["value"]) })),
            objectives: list(player.objectives)
              .filter((objective) => str(objective["title"]))
              .map((objective) => ({
                id: str(objective["id"]) ?? "",
                title: str(objective["title"]) ?? "",
                description: str(objective["description"]),
                status: str(objective["status"]),
                reviewDate: str(objective["reviewDate"]),
              })),
            comments: list(player.comments)
              .filter((comment) => str(comment["text"]))
              .map((comment) => ({ text: str(comment["text"]) ?? "", by: str(comment["createdBy"]), date: str(comment["createdAt"]) }))
              .reverse(),
            playStyles: playerPlayStyles(player.play_style, styleByValue.keys()).flatMap((value) => {
              const style = styleByValue.get(value);
              if (!style) return [];
              const image = style.icon_type === "image" ? str(style.icon_image_url) : null;
              return [{ value, label: style.label, emoji: image ? null : str(style.icon_emoji), imageUrl: image }];
            }),
            card: {
              shown: showsCards,
              design: cardDesignOf(player.card_design_id),
              ratings: cardRatings(player.fun_stats, player.type === "goalkeeper"),
              age: ageOn(player.date_of_birth, dayFromToday(0)),
              missing: view.staff
                ? [
                    player.name.trim().split(/\s+/).length < 2 ? "surname" : null,
                    player.date_of_birth ? null : "date of birth",
                    player.squad_number ? null : "squad number",
                    str(kit["nameOnShirt"]) ? null : "name on shirt",
                  ].filter((entry): entry is string => entry !== null)
                : [],
            },
            manage: view.staff
              ? {
                  teamId: player.team_id,
                  dateOfBirth: player.date_of_birth ?? "",
                  subscriptionType: player.subscription_type,
                  nameOnShirt: str(kit["nameOnShirt"]),
                  playerCode: str(codes?.data?.linking_code),
                  parentCode: str(codes?.data?.parent_linking_code),
                  parentCodeExpires: codes?.data?.parent_linking_code_expires_at ?? null,
                }
              : null,
            parents,
            medical: medical.conditions || medical.treatment ? medical : null,
            medicalHidden: !sees.data && !caller.players.some((linked) => linked.id === player.id),
          };
        },
      }),
    ),
  },
});
