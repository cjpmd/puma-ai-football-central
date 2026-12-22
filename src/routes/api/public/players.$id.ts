import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { loadCaller, teamView } from "@/lib/phone-data.server";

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
  name: z.string(),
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
  objectives: z.array(z.object({ title: z.string(), description: z.string().nullable(), status: z.string().nullable(), reviewDate: z.string().nullable() })),
  comments: z.array(z.object({ text: z.string(), by: z.string().nullable(), date: z.string().nullable() })),
  // Null when nothing is recorded.
  medical: z.object({ conditions: z.string().nullable(), treatment: z.string().nullable() }).nullable(),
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
            .select("id, name, squad_number, type, photo_url, team_id, availability, match_stats, attributes, objectives, comments, medical_conditions, medical_treatment")
            .eq("id", input.id)
            .maybeSingle();
          if (found.error) throw found.error;
          if (!found.data) throw apiError(404, "Player not found");
          const player = found.data;

          const caller = await loadCaller(supabase, userId);
          const view = await teamView(supabase, caller, player.team_id);
          // A profile is for the team's staff and for the player's own family, never for the rest of the squad.
          if (!view.staff && !caller.players.some((linked) => linked.id === player.id)) throw apiError(403, "This player's profile is not shared with you");

          const stats = (player.match_stats && typeof player.match_stats === "object" ? player.match_stats : {}) as Record<string, unknown>;
          const showStats = view.playerStats;
          const medical = { conditions: str(player.medical_conditions), treatment: str(player.medical_treatment) };

          return {
            id: player.id,
            name: player.name,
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
            attributes: list(player.attributes)
              .filter((attribute) => attribute["enabled"] !== false && str(attribute["name"]))
              .map((attribute) => ({ group: str(attribute["group"]) ?? "other", name: str(attribute["name"]) ?? "", value: count(attribute["value"]) })),
            objectives: list(player.objectives)
              .filter((objective) => str(objective["title"]))
              .map((objective) => ({
                title: str(objective["title"]) ?? "",
                description: str(objective["description"]),
                status: str(objective["status"]),
                reviewDate: str(objective["reviewDate"]),
              })),
            comments: list(player.comments)
              .filter((comment) => str(comment["text"]))
              .map((comment) => ({ text: str(comment["text"]) ?? "", by: str(comment["createdBy"]), date: str(comment["createdAt"]) }))
              .reverse(),
            medical: medical.conditions || medical.treatment ? medical : null,
          };
        },
      }),
    ),
  },
});
