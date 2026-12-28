import { everyRow, everyRowFor } from "@/lib/every-row";
import { supabase } from "@/integrations/supabase/client";
import { insertPlayerAvailability } from "@/services/playerAvailabilityInsert";

export type ReplyStatus = "pending" | "available" | "unavailable";

/** One answer someone can give to an event: for one named child, for themselves as a player, or as staff. */
export interface EventReply {
  role: "player" | "staff";
  playerId: string | null;
  name: string | null;
  photoUrl: string | null;
  status: ReplyStatus;
}

/** Who each event asks, among the people this account answers for. */
const askedIn = (eventIds: string[]) => everyRow((from, to) => supabase.rpc("events_asking_me", { p_events: eventIds }).order("event_id").order("player_id").range(from, to));

/** Which of these events asked this person, whether by name or by asking everyone. */
export async function loadInvitedEventIds(eventIds: string[]): Promise<Set<string>> {
  if (eventIds.length === 0) return new Set();
  return new Set((await askedIn(eventIds)).map((row) => row.event_id));
}

async function load(eventIds: string[], userId: string): Promise<Map<string, EventReply[]>> {
  const asked = await askedIn(eventIds);
  const playerIds = [...new Set(asked.flatMap((row) => row.player_id ?? []))];
  const [players, answers] = await Promise.all([
    playerIds.length ? supabase.from("players").select("id, name, photo_url").in("id", playerIds) : Promise.resolve({ data: [], error: null }),
    everyRowFor(eventIds, (some, from, to) => supabase.from("event_availability").select("event_id, user_id, player_id, role, status").in("event_id", some)
      .or([`user_id.eq.${userId}`, ...(playerIds.length ? [`player_id.in.(${playerIds.join(",")})`] : [])].join(",")).order("id").range(from, to)),
  ]);
  if (players.error) throw players.error;

  const replies = new Map<string, EventReply[]>();
  for (const { event_id, player_id } of asked) {
    const player = players.data!.find((row) => row.id === player_id);
    const answer = answers.find((row) => row.event_id === event_id && (player_id ? row.role === "player" && row.player_id === player_id : row.role === "staff" && row.user_id === userId));
    replies.set(event_id, [...(replies.get(event_id) ?? []), {
      role: player_id ? "player" : "staff",
      playerId: player_id,
      name: player?.name ?? null,
      photoUrl: player?.photo_url ?? null,
      status: (answer?.status ?? "pending") as ReplyStatus,
    }]);
  }
  for (const list of replies.values()) list.sort((a, b) => a.role.localeCompare(b.role) || (a.name ?? "").localeCompare(b.name ?? ""));
  return replies;
}

let waiting: { userId: string; ids: Set<string>; loaded: Promise<Map<string, EventReply[]>> } | null = null;

/** The answers someone can give to an event. Every event asked about at the same moment is read in one go. */
export async function loadEventReplies(eventId: string, userId: string): Promise<EventReply[]> {
  if (waiting?.userId !== userId) {
    const ids = new Set<string>();
    const batch = {
      userId,
      ids,
      loaded: new Promise((done) => setTimeout(done, 20)).then(() => {
        if (waiting === batch) waiting = null;
        return load([...ids], userId);
      }),
    };
    waiting = batch;
  }
  waiting!.ids.add(eventId);
  return (await waiting!.loaded).get(eventId) ?? [];
}

/** Saves an answer against exactly the child, or staff member, it was shown beside. */
export async function saveEventReply(eventId: string, userId: string, reply: Pick<EventReply, "role" | "playerId">, status: "available" | "unavailable") {
  const now = new Date().toISOString();
  const answer = { status, last_updated_by: userId, responded_at: now, updated_at: now };
  if (reply.role === "staff") {
    const { error } = await supabase
      .from("event_availability")
      .upsert({ ...answer, event_id: eventId, user_id: userId, role: "staff" }, { onConflict: "event_id,user_id,role" });
    if (error) throw error;
    return;
  }
  if (!reply.playerId) throw new Error("No player to answer for");
  const changed = await supabase.from("event_availability").update(answer)
    .eq("event_id", eventId).eq("player_id", reply.playerId).eq("role", "player").select("id");
  if (changed.error) throw changed.error;
  if (!changed.data.length) {
    // An old answer saved before answers named their player.
    const old = await supabase.from("event_availability").update({ ...answer, player_id: reply.playerId })
      .eq("event_id", eventId).eq("user_id", userId).eq("role", "player").is("player_id", null).select("id");
    if (old.error) throw old.error;
    if (!old.data.length) {
      const { error } = await insertPlayerAvailability({ ...answer, event_id: eventId, user_id: userId, player_id: reply.playerId, role: "player" });
      if (error) throw error;
    }
  }
  // Someone who can't make it comes out of the squad and formation.
  if (status === "unavailable") {
    const { error } = await supabase.rpc("remove_unavailable_player_from_event", { p_event_id: eventId, p_user_id: userId, p_player_id: reply.playerId });
    if (error) throw error;
  }
}
