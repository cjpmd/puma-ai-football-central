import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { loadCaller, requireTeamStaff } from "@/lib/phone-data.server";
import { EVENT_TYPES, eventTitle } from "@/lib/phone-rules";

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const text = (max: number) => z.string().trim().max(max);
const filled = (value: string | null | undefined) => (value && value.trim() !== "" ? value.trim() : null);

// Roles that count as a team's staff when inviting everyone, as the website's event form reads them.
const INVITED_STAFF_ROLES = ["team_manager", "team_assistant_manager", "team_coach", "manager", "coach", "staff", "helper", "team_helper"];

export const Route = createFileRoute("/api/public/events")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "saveEvent",
        summary: "Creates an event for a team and invites everyone in it, or changes an existing event; the team's staff only",
        input: z.object({
          // Present to change an event, absent to create one.
          id: z.uuid().optional(),
          teamId: z.uuid(),
          type: z.enum(EVENT_TYPES),
          title: text(200).optional(),
          opponent: text(200).optional(),
          date: Day,
          startTime: Clock.nullable().optional(),
          endTime: Clock.nullable().optional(),
          meetTime: Clock.nullable().optional(),
          place: text(300).optional(),
          home: z.boolean().optional(),
          notes: text(4000).optional(),
        }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          const caller = await loadCaller(supabase, userId);
          requireTeamStaff(caller, input.teamId);

          const game = input.type !== "training";
          const fields = {
            title: eventTitle(input.type, input.title, input.opponent),
            event_type: input.type,
            date: input.date,
            start_time: input.startTime ?? null,
            end_time: input.endTime ?? null,
            meeting_time: input.meetTime ?? null,
            location: filled(input.place),
            opponent: game ? filled(input.opponent) : null,
            is_home: game ? (input.home ?? true) : null,
            description: filled(input.notes),
          };

          if (input.id) {
            const changed = await supabase.from("events").update(fields).eq("id", input.id).eq("team_id", input.teamId).select("id").maybeSingle();
            if (changed.error) throw changed.error;
            if (!changed.data) throw apiError(404, "Event not found");
            return { id: changed.data.id };
          }

          const team = await supabase.from("teams").select("game_format, game_duration").eq("id", input.teamId).maybeSingle();
          if (team.error) throw team.error;
          const created = await supabase
            .from("events")
            .insert({ ...fields, team_id: input.teamId, game_format: team.data?.game_format ?? null, game_duration: team.data?.game_duration ?? null })
            .select("id")
            .single();
          if (created.error) throw created.error;
          const eventId = created.data.id;

          // The website gives every event one team entry and an invitation for each player and member of staff.
          const [entry, players, staff, members] = await Promise.all([
            supabase.from("event_teams").insert({ event_id: eventId, team_id: input.teamId, team_number: 1, start_time: fields.start_time, meeting_time: fields.meeting_time }),
            supabase.from("players").select("id").eq("team_id", input.teamId).eq("status", "active"),
            supabase.from("team_staff").select("id").eq("team_id", input.teamId),
            supabase.from("user_teams").select("user_id").eq("team_id", input.teamId).in("role", INVITED_STAFF_ROLES),
          ]);
          if (entry.error) console.error("event team entry not saved", entry.error.message);
          if (players.error || staff.error || members.error) {
            console.error("invitations not created", players.error?.message ?? staff.error?.message ?? members.error?.message);
            return { id: eventId };
          }
          const playerIds = players.data.map((player) => player.id);
          const staffIds = staff.data.map((member) => member.id);
          const [playerUsers, staffUsers] = await Promise.all([
            playerIds.length > 0 ? supabase.from("user_players").select("user_id, player_id").in("player_id", playerIds) : Promise.resolve({ data: [], error: null }),
            staffIds.length > 0 ? supabase.from("user_staff").select("user_id, staff_id").in("staff_id", staffIds) : Promise.resolve({ data: [], error: null }),
          ]);

          const invitations: { event_id: string; user_id: string | null; invitee_type: string; player_id?: string | null; staff_id?: string | null }[] = [];
          const linkedPlayers = new Set<string>();
          for (const link of playerUsers.data ?? []) {
            linkedPlayers.add(link.player_id);
            invitations.push({ event_id: eventId, user_id: link.user_id, invitee_type: "player", player_id: link.player_id });
          }
          for (const id of playerIds) if (!linkedPlayers.has(id)) invitations.push({ event_id: eventId, user_id: null, invitee_type: "player", player_id: id });
          const invitedUsers = new Set<string>();
          const linkedStaff = new Set<string>();
          for (const link of staffUsers.data ?? []) {
            linkedStaff.add(link.staff_id);
            if (invitedUsers.has(link.user_id)) continue;
            invitedUsers.add(link.user_id);
            invitations.push({ event_id: eventId, user_id: link.user_id, invitee_type: "staff", staff_id: link.staff_id });
          }
          for (const id of staffIds) if (!linkedStaff.has(id)) invitations.push({ event_id: eventId, user_id: null, invitee_type: "staff", staff_id: id });
          for (const member of members.data) {
            if (invitedUsers.has(member.user_id)) continue;
            invitedUsers.add(member.user_id);
            invitations.push({ event_id: eventId, user_id: member.user_id, invitee_type: "staff", staff_id: null });
          }
          if (invitations.length > 0) {
            const invited = await supabase.from("event_invitations").insert(invitations);
            if (invited.error) console.error("invitations not saved", invited.error.message);
          }
          return { id: eventId };
        },
      }),
      apiDelete({
        name: "deleteEvent",
        summary: "Removes an event from a team's calendar; the team's staff only",
        input: z.object({ id: z.uuid() }),
        output: z.object({ deleted: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const found = await supabase.from("events").select("team_id").eq("id", input.id).maybeSingle();
          if (found.error) throw found.error;
          if (!found.data) throw apiError(404, "Event not found");
          requireTeamStaff(await loadCaller(supabase, userId), found.data.team_id);
          const removed = await supabase.from("events").delete().eq("id", input.id).select("id");
          if (removed.error) throw removed.error;
          if (removed.data.length === 0) throw apiError(403, "This event can't be removed from your account");
          return { deleted: true };
        },
      }),
    ),
  },
});
