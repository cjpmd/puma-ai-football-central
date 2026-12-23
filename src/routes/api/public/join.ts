import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { playerNames } from "@/lib/phone-data.server";
import { joinGrants, rolesAfterJoining } from "@/lib/phone-rules";
import { formatPlayerName } from "@/utils/nameUtils";

const TeamCode = z.string().trim().min(4).max(20);
const PlayerCode = z.string().trim().min(4).max(20);
const duplicate = (error: { code?: string } | null) => error?.code === "23505";

export const Route = createFileRoute("/api/public/join")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "findTeamByCode",
        summary: "The team a join code belongs to, so the person can check it before joining",
        input: z.object({ code: TeamCode }),
        output: z.object({ teamId: z.uuid(), teamName: z.string(), clubName: z.string().nullable(), expired: z.boolean() }),
        handler: async ({ input, supabase }) => {
          const found = await supabase.rpc("get_team_by_join_code", { _code: input.code.toUpperCase() });
          if (found.error) throw found.error;
          const team = found.data?.[0];
          if (!team) throw apiError(404, "No team uses that code");
          const expires = team.team_join_code_expires_at;
          return { teamId: team.id, teamName: team.name, clubName: team.club_name ?? null, expired: !!expires && new Date(expires) < new Date() };
        },
      }),
      apiPost({
        name: "joinTeam",
        summary: "Joins a team with its code: a parent or player links to a player with that player's code, staff ask the team to approve them",
        input: z.object({
          teamCode: TeamCode,
          as: z.enum(["parent", "player", "staff"]),
          // The player's own code, or their parent code: needed to join as a player or a parent.
          playerCode: PlayerCode.optional(),
        }),
        output: z.object({
          teamName: z.string(),
          // True when the team's staff still have to approve the request.
          pending: z.boolean(),
          playerName: z.string().nullable(),
        }),
        handler: async ({ input, supabase, userId }) => {
          const code = input.teamCode.toUpperCase();
          const found = await supabase.rpc("get_team_by_join_code", { _code: code });
          if (found.error) throw found.error;
          const team = found.data?.[0];
          if (!team) throw apiError(404, "No team uses that code");
          if (team.team_join_code_expires_at && new Date(team.team_join_code_expires_at) < new Date()) {
            throw apiError(400, "That team code has expired");
          }

          const grants = joinGrants(input.as);
          const profile = await supabase.from("profiles").select("name, email, roles").eq("id", userId).maybeSingle();
          if (profile.error) throw profile.error;
          let playerName: string | null = null;

          if (input.as === "staff") {
            const member = await supabase.from("user_teams").select("id").eq("team_id", team.id).eq("user_id", userId).limit(1);
            if (member.error) throw member.error;
            if (member.data.length > 0) throw apiError(409, "You are already part of this team");
            const waiting = await supabase
              .from("staff_requests")
              .select("id")
              .eq("team_id", team.id)
              .eq("user_id", userId)
              .eq("status", "pending")
              .limit(1);
            if (waiting.error) throw waiting.error;
            if (waiting.data.length === 0) {
              const email = profile.data?.email ?? "";
              const asked = await supabase.from("staff_requests").insert({
                team_id: team.id,
                user_id: userId,
                name: profile.data?.name?.trim() || email || "Origin Sports member",
                email,
                status: "pending",
              });
              if (asked.error) throw asked.error;
            }
          } else {
            if (!input.playerCode) throw apiError(400, "Enter the player's code");
            // Parents use the player's parent code, players their own code: two different lookups.
            let player: { player_id: string; player_name: string; team_id: string } | undefined;
            if (input.as === "parent") {
              const looked = await supabase.rpc("verify_parent_linking_code", { code: input.playerCode.toUpperCase() });
              if (looked.error) throw looked.error;
              const row = looked.data?.[0];
              if (row?.is_expired) throw apiError(400, "That parent code has expired");
              player = row;
            } else {
              const looked = await supabase.rpc("verify_player_linking_code", { code: input.playerCode.toUpperCase() });
              if (looked.error) throw looked.error;
              player = looked.data?.[0];
            }
            if (!player) throw apiError(404, "No player has that code");
            // A parent is never linked to a player of another team than the one they are joining.
            if (player.team_id !== team.id) throw apiError(400, "That player is in a different team");

            const linked = await supabase.from("user_players").insert({
              user_id: userId,
              player_id: player.player_id,
              relationship: grants.relationship ?? "parent",
              created_by: userId,
              creation_method: "signup_code",
            });
            if (linked.error && !duplicate(linked.error)) throw linked.error;

            if (grants.teamRole) {
              const joined = await supabase.from("user_teams").insert({ team_id: team.id, user_id: userId, role: grants.teamRole });
              // As on the website: the link to the player is what opens the team; a refused membership row is not fatal.
              if (joined.error && !duplicate(joined.error)) console.error("[api] joinTeam: membership not saved", joined.error.code);
            }
            // Read once linked, when the team's choice of name is open to them. A name that can't be read never undoes the join.
            const shown = await playerNames(supabase, [team.id]).catch(() => null);
            playerName = shown ? shown({ id: player.player_id, name: player.player_name }) : formatPlayerName(player.player_name);
          }

          const roles = rolesAfterJoining(profile.data?.roles, grants.profileRole);
          if (JSON.stringify(roles) !== JSON.stringify(profile.data?.roles ?? [])) {
            const updated = await supabase.from("profiles").update({ roles }).eq("id", userId);
            if (updated.error) console.error("[api] joinTeam: profile role not saved", updated.error.code);
          }

          const tracked = await supabase.from("team_code_usage").insert({
            team_id: team.id,
            code_used: code,
            user_id: userId,
            role_joined: input.as,
            user_agent: "Origin Sports app",
          });
          if (tracked.error) console.error("[api] joinTeam: code use not recorded", tracked.error.code);

          return { teamName: team.name, pending: input.as === "staff", playerName };
        },
      }),
    ),
  },
});
