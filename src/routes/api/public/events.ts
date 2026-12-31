import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { Gathering } from "@/lib/api-schemas/phone";
import { isGathering, toRow } from "@/lib/gatherings";
import { apiDelete, apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { loadCaller, requireTeamStaff } from "@/lib/phone-data.server";
import { sendEventAlert } from "@/lib/event-alerts";
import { EVENT_TYPES, eventTitle, repeatDates } from "@/lib/phone-rules";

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
          // Which of the team's kits a match is played in; left as it was, or home for a new event, when absent.
          kit: z.enum(["home", "away", "training"]).optional(),
          // What a social or a fundraiser adds; null for any other event. Builds from before it existed leave it out.
          gathering: Gathering.nullable().optional(),
          // The three below apply to a new event only.
          // How many of the club's teams play in a game; each gets its own line-up and score.
          teams: z.number().int().min(1).max(8).optional(),
          // Who is asked; everyone in the team when left out. A picked squad names its players, and brings the staff unless told otherwise.
          invite: z
            .discriminatedUnion("kind", [
              z.object({ kind: z.literal("everyone") }),
              z.object({ kind: z.literal("players") }),
              z.object({ kind: z.literal("staff") }),
              z.object({ kind: z.literal("picked"), playerIds: z.array(z.uuid()).min(1).max(200), staff: z.boolean().optional() }),
            ])
            .optional(),
          // Repeats the event from its date: for a number of events, or until a last day.
          repeat: z.object({ pattern: z.enum(["weekly", "biweekly", "monthly"]), occurrences: z.number().int().min(2).max(52).optional(), until: Day.optional() }).optional(),
        }),
        // created: how many events were made; more than one for a repeating event.
        output: z.object({ id: z.uuid(), created: z.number().default(1) }),
        handler: async ({ input, supabase, userId }) => {
          const caller = await loadCaller(supabase, userId);
          requireTeamStaff(caller, input.teamId);

          const game = input.type !== "training" && !isGathering(input.type);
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
            ...(input.kit ? { kit_selection: input.kit } : {}),
            ...(input.gathering === undefined ? {} : toRow(isGathering(input.type) ? input.gathering : null)),
          };

          if (input.id) {
            // The phone shows the website's description and notes as one text, so what comes back holds both.
            // An older build can't show a social or a fundraiser and would send it back as training: it stays what it is.
            const before = input.gathering === undefined ? await supabase.from("events").select("event_type").eq("id", input.id).eq("team_id", input.teamId).maybeSingle() : null;
            if (before?.error) throw before.error;
            const kept = before?.data && isGathering(before.data.event_type) ? { event_type: before.data.event_type } : {};
            const changed = await supabase.from("events").update({ ...fields, ...kept, notes: null }).eq("id", input.id).eq("team_id", input.teamId).select("id").maybeSingle();
            if (changed.error) throw changed.error;
            if (!changed.data) throw apiError(404, "Event not found");
            // The website reads times from the event's teams. Teams that play at different times keep the times they were given.
            const rows = await supabase.from("event_teams").select("id, start_time, meeting_time").eq("event_id", input.id).eq("team_id", input.teamId);
            const [first] = rows.data ?? [];
            if (first && rows.data!.every((row) => row.start_time === first.start_time && row.meeting_time === first.meeting_time)) {
              const moved = await supabase.from("event_teams").update({ start_time: fields.start_time, meeting_time: fields.meeting_time }).eq("event_id", input.id).eq("team_id", input.teamId);
              if (moved.error) console.error("event team times not saved", moved.error.message);
            } else if (rows.error) console.error("event team times not read", rows.error.message);
            return { id: changed.data.id, created: 0 };
          }

          const team = await supabase.from("teams").select("game_format, game_duration").eq("id", input.teamId).maybeSingle();
          if (team.error) throw team.error;

          // One event, or one for each day it repeats on; a repeating set shares a group id, as on the website.
          const repeat = input.repeat;
          const dates = repeat ? repeatDates(input.date, repeat.pattern, repeat.until ? { until: repeat.until } : { occurrences: repeat.occurrences ?? 10 }) : [input.date];
          if (dates.length === 0) throw apiError(400, "The repeat ends before the first event");
          const teams = game ? (input.teams ?? 1) : 1;
          const group = repeat ? crypto.randomUUID() : null;
          const created = await supabase
            .from("events")
            .insert(
              dates.map((date) => ({
                ...fields,
                date,
                team_id: input.teamId,
                game_format: team.data?.game_format ?? null,
                game_duration: team.data?.game_duration ?? null,
                ...(teams > 1 ? { teams: Array.from({ length: teams }, (_, index) => ({ id: input.teamId, team_number: index + 1, start_time: fields.start_time, meeting_time: null })) } : {}),
                ...(repeat && group
                  ? { is_recurring: true, recurrence_pattern: repeat.pattern, recurrence_day_of_week: new Date(`${input.date}T00:00:00Z`).getUTCDay(), recurring_group_id: group }
                  : {}),
              })),
            )
            .select("id");
          if (created.error?.code === "42501") throw apiError(403, "Only the team's manager and coaches can add events");
          if (created.error) throw created.error;
          const eventIds = created.data.map((event) => event.id);
          const eventId = eventIds[0];
          if (!eventId) throw apiError(500, "The event was not created");

          // The website gives every event an entry for each of its teams, and an invitation for each person asked.
          const invite = input.invite ?? { kind: "everyone" as const };
          const wantPlayers = invite.kind !== "staff";
          const wantStaff = invite.kind === "everyone" || invite.kind === "staff" || (invite.kind === "picked" && invite.staff !== false);
          const [entry, players, staff, members] = await Promise.all([
            supabase.from("event_teams").insert(
              eventIds.flatMap((id) =>
                Array.from({ length: teams }, (_, index) => ({ event_id: id, team_id: input.teamId, team_number: index + 1, start_time: fields.start_time, meeting_time: fields.meeting_time })),
              ),
            ),
            wantPlayers ? supabase.from("players").select("id").eq("team_id", input.teamId).eq("status", "active") : Promise.resolve({ data: [], error: null }),
            wantStaff ? supabase.from("team_staff").select("id").eq("team_id", input.teamId) : Promise.resolve({ data: [], error: null }),
            wantStaff ? supabase.from("user_teams").select("user_id").eq("team_id", input.teamId).eq("through_academy", false).in("role", INVITED_STAFF_ROLES) : Promise.resolve({ data: [], error: null }),
          ]);
          if (entry.error) console.error("event team entry not saved", entry.error.message);
          if (players.error || staff.error || members.error) {
            console.error("invitations not created", players.error?.message ?? staff.error?.message ?? members.error?.message);
            return { id: eventId, created: eventIds.length };
          }
          // A picked squad invites only the players named, and only those who are in this team.
          const picked = invite.kind === "picked" ? new Set(invite.playerIds) : null;
          const playerIds = players.data.map((player) => player.id).filter((id) => !picked || picked.has(id));
          const staffIds = staff.data.map((member) => member.id);
          const [playerUsers, staffUsers] = await Promise.all([
            playerIds.length > 0 ? supabase.from("user_players").select("user_id, player_id").in("player_id", playerIds) : Promise.resolve({ data: [], error: null }),
            staffIds.length > 0 ? supabase.from("user_staff").select("user_id, staff_id").in("staff_id", staffIds) : Promise.resolve({ data: [], error: null }),
          ]);

          const asked: { user_id: string | null; invitee_type: string; player_id?: string | null; staff_id?: string | null }[] = [];
          const linkedPlayers = new Set<string>();
          for (const link of playerUsers.data ?? []) {
            linkedPlayers.add(link.player_id);
            asked.push({ user_id: link.user_id, invitee_type: "player", player_id: link.player_id });
          }
          for (const id of playerIds) if (!linkedPlayers.has(id)) asked.push({ user_id: null, invitee_type: "player", player_id: id });
          const invitedUsers = new Set<string>();
          const linkedStaff = new Set<string>();
          for (const link of staffUsers.data ?? []) {
            linkedStaff.add(link.staff_id);
            if (invitedUsers.has(link.user_id)) continue;
            invitedUsers.add(link.user_id);
            asked.push({ user_id: link.user_id, invitee_type: "staff", staff_id: link.staff_id });
          }
          for (const id of staffIds) if (!linkedStaff.has(id)) asked.push({ user_id: null, invitee_type: "staff", staff_id: id });
          for (const member of members.data) {
            if (invitedUsers.has(member.user_id)) continue;
            invitedUsers.add(member.user_id);
            asked.push({ user_id: member.user_id, invitee_type: "staff", staff_id: null });
          }
          if (asked.length > 0) {
            const invitations = eventIds.flatMap((id) => asked.map((person) => ({ ...person, event_id: id })));
            // Long repeating sets are written in slices, so one request never carries thousands of rows.
            for (let at = 0; at < invitations.length; at += 500) {
              const invited = await supabase.from("event_invitations").insert(invitations.slice(at, at + 500));
              if (invited.error) {
                console.error("invitations not saved", invited.error.message);
                break;
              }
            }
          }
          // One alert however often the event repeats, and none to whoever has just made it.
          const alerted = [...new Set(asked.flatMap((person) => (person.user_id && person.user_id !== userId ? [person.user_id] : [])))];
          await sendEventAlert(supabase, { id: eventId, title: fields.title, opponent: fields.opponent, date: dates[0]!, startTime: fields.start_time, place: fields.location, count: dates.length }, alerted);
          return { id: eventId, created: eventIds.length };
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
