import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import type { Json } from "@/integrations/supabase/types";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { KitDesign } from "@/lib/api-schemas/phone";
import { isTeamStaff, loadCaller, playerNames, requireTeamAccess, requireTeamStaff } from "@/lib/phone-data.server";
import {
  ATTRIBUTE_GROUPS,
  EQUIPMENT_CONDITIONS,
  HEADER_DISPLAYS,
  KIT_KEYS,
  kitDesignOf,
  kitDesignToStore,
  kitSizesOf,
  teamAttributeGroups,
} from "@/lib/phone-rules";
import { STANDARD_PLAYER_ATTRIBUTES } from "@/types/playerAttributes";

type Db = Parameters<Parameters<typeof apiGet>[0]["handler"]>[0]["supabase"];
const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
// A JPEG no larger than 1024 pixels on its longer side, as base64 without a prefix.
const Photo = z.string().min(100).max(1_500_000);
// Phones built before these three could be chosen send a design without them.
const KitDesignSent = KitDesign.partial({ numberColor: true, collarStyle: true, longSleeves: true });
const KIT_LABELS = { home: "Home", away: "Away", training: "Training", goalkeeper: "Goalkeeper" } as const;
const GROUP_LABELS = { goalkeeping: "Goalkeeping", technical: "Technical", physical: "Physical", mental: "Mental" } as const;

const Setup = z.object({
  teamId: z.uuid(),
  canEdit: z.boolean(),
  logoUrl: z.string().nullable(),
  // What the website shows at the top for this team: "logo_and_name", "logo_only", "none" or "custom_image".
  headerDisplay: z.string(),
  headerImageUrl: z.string().nullable(),
  kits: z.array(z.object({ key: z.string(), label: z.string(), design: KitDesign })),
  attributes: z.array(z.object({ group: z.string(), label: z.string(), items: z.array(z.object({ id: z.string(), name: z.string(), enabled: z.boolean() })) })),
  categories: z.array(z.object({ id: z.uuid(), name: z.string(), description: z.string() })),
  equipment: z.array(z.object({ id: z.uuid(), name: z.string(), description: z.string(), quantity: z.number(), condition: z.string() })),
  // "clothing", "boots" or "equipment"; kitType is "playing", "coaching" or "both".
  kitItems: z.array(z.object({ id: z.uuid(), name: z.string(), category: z.string(), kitType: z.string(), sizes: z.array(z.string()) })),
  // The sizes the team has set up, to choose from when adding an item.
  sizes: z.array(z.object({ name: z.string(), category: z.string() })),
  // coaching is true for kit given to staff rather than players.
  kitIssues: z.array(z.object({ id: z.uuid(), itemName: z.string(), size: z.string().nullable(), quantity: z.number(), date: z.string(), people: z.array(z.string()), coaching: z.boolean() })),
  // The team's staff, to hand coaching kit to.
  staff: z.array(z.object({ id: z.uuid(), name: z.string(), role: z.string() })),
  // kitSizes: what each player takes, by the name of the kit item.
  players: z.array(z.object({ id: z.uuid(), name: z.string(), squadNumber: z.number(), kitSizes: z.array(z.object({ item: z.string(), size: z.string() })) })),
  club: z.object({ id: z.uuid(), name: z.string(), serialNumber: z.string().nullable() }).nullable(),
});

const Change = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("logo"), photoBase64: Photo.nullable() }),
  z.object({ kind: z.literal("header"), display: z.enum(HEADER_DISPLAYS), photoBase64: Photo.optional() }),
  z.object({ kind: z.literal("kit"), which: z.enum(KIT_KEYS), design: KitDesignSent }),
  z.object({
    kind: z.literal("attributes"),
    groups: z.array(z.object({ group: z.enum(ATTRIBUTE_GROUPS), items: z.array(z.object({ id: z.string().min(1).max(80), name: z.string().trim().min(1).max(60), enabled: z.boolean() })).max(60) })).length(4),
  }),
  z.object({ kind: z.literal("category"), id: z.uuid().optional(), name: z.string().trim().min(1).max(60), description: z.string().trim().max(300) }),
  z.object({ kind: z.literal("removeCategory"), id: z.uuid() }),
  z.object({ kind: z.literal("equipment"), id: z.uuid().optional(), name: z.string().trim().min(1).max(80), description: z.string().trim().max(300), quantity: z.number().int().min(0).max(9999), condition: z.enum(EQUIPMENT_CONDITIONS) }),
  z.object({ kind: z.literal("removeEquipment"), id: z.uuid() }),
  z.object({ kind: z.literal("kitItem"), id: z.uuid().optional(), name: z.string().trim().min(1).max(80), category: z.enum(["clothing", "boots", "equipment"]), kitType: z.enum(["playing", "coaching", "both"]), sizes: z.array(z.string().trim().min(1).max(20)).max(40) }),
  z.object({ kind: z.literal("removeKitItem"), id: z.uuid() }),
  z.object({ kind: z.literal("issueKit"), itemId: z.uuid(), size: z.string().trim().max(20).nullable(), quantity: z.number().int().min(1).max(999), playerIds: z.array(z.uuid()).max(100),
    // Staff the kit goes to instead: coaching kit. Either players or staff, not both.
    staffIds: z.array(z.uuid()).max(50).optional(),
    date: Day,
  }),
  z.object({ kind: z.literal("removeKitIssue"), id: z.uuid() }),
  // The size a player takes in one kit item, for ordering; null clears it.
  z.object({ kind: z.literal("playerKitSize"), playerId: z.uuid(), item: z.string().trim().min(1).max(80), size: z.string().trim().min(1).max(20).nullable() }),
  z.object({ kind: z.literal("linkClub"), serialNumber: z.string().trim().min(3).max(20) }),
  z.object({ kind: z.literal("unlinkClub") }),
]);

async function readSetup(supabase: Db, userId: string, teamId: string): Promise<z.input<typeof Setup>> {
  const caller = await loadCaller(supabase, userId);
  requireTeamAccess(caller, teamId);
  const staff = caller.isAdmin || isTeamStaff(caller, teamId);
  const [team, categories, equipment, items, sizes, issues, players, coaches, shown] = await Promise.all([
    supabase.from("teams").select("logo_url, header_display_type, header_image_url, kit_designs, player_attributes, club_id").eq("id", teamId).maybeSingle(),
    supabase.from("performance_categories").select("id, name, description").eq("team_id", teamId).order("name"),
    supabase.from("team_equipment").select("id, name, description, quantity, condition").eq("team_id", teamId).order("name"),
    supabase.from("team_kit_items").select("id, name, category, kit_type, available_sizes").eq("team_id", teamId).order("name"),
    supabase.from("team_clothing_sizes").select("size_name, category, display_order").eq("team_id", teamId).order("category").order("display_order"),
    supabase.from("team_kit_issues").select("id, kit_item_name, kit_size, quantity, date_issued, kit_type, player_ids, staff_ids").eq("team_id", teamId).order("date_issued", { ascending: false }).limit(200),
    supabase.from("players").select("id, name, squad_number, kit_sizes").eq("team_id", teamId).eq("status", "active").order("name").limit(200),
    supabase.from("team_staff").select("id, name, role").eq("team_id", teamId).order("name").limit(100),
    playerNames(supabase, [teamId]),
  ]);
  if (team.error) throw team.error;
  if (!team.data) throw apiError(404, "Team not found");
  const club = team.data.club_id ? await supabase.from("clubs").select("id, name, serial_number").eq("id", team.data.club_id).maybeSingle() : null;
  const designs = (team.data.kit_designs && typeof team.data.kit_designs === "object" ? team.data.kit_designs : {}) as Record<string, unknown>;
  const names = new Map((players.data ?? []).map((player) => [player.id, shown(player)]));
  const staffIds = [...new Set((issues.data ?? []).flatMap((issue) => (Array.isArray(issue.staff_ids) ? issue.staff_ids.map(String) : [])))];
  for (const coach of coaches.data ?? []) names.set(coach.id, coach.name);
  const known = new Set((coaches.data ?? []).map((coach) => coach.id));
  const gone = staffIds.filter((id) => !known.has(id));
  if (staff && gone.length > 0) {
    const others = await supabase.from("team_staff").select("id, name").in("id", gone);
    for (const coach of others.data ?? []) names.set(coach.id, coach.name);
  }
  return {
    teamId,
    canEdit: staff,
    logoUrl: team.data.logo_url,
    headerDisplay: team.data.header_display_type ?? "logo_and_name",
    headerImageUrl: team.data.header_image_url,
    kits: KIT_KEYS.map((key) => ({ key, label: KIT_LABELS[key], design: kitDesignOf(designs[key], key) })),
    attributes: teamAttributeGroups(team.data.player_attributes, STANDARD_PLAYER_ATTRIBUTES).map((entry) => ({ ...entry, label: GROUP_LABELS[entry.group] })),
    categories: (categories.data ?? []).map((row) => ({ id: row.id, name: row.name, description: row.description ?? "" })),
    // Equipment, kit and who it was issued to are the staff's records.
    equipment: staff ? (equipment.data ?? []).map((row) => ({ id: row.id, name: row.name, description: row.description ?? "", quantity: row.quantity, condition: row.condition })) : [],
    kitItems: staff
      ? (items.data ?? []).map((row) => ({ id: row.id, name: row.name, category: row.category, kitType: row.kit_type ?? "playing", sizes: Array.isArray(row.available_sizes) ? row.available_sizes.map(String) : [] }))
      : [],
    sizes: staff ? (sizes.data ?? []).map((row) => ({ name: row.size_name, category: row.category })) : [],
    kitIssues: staff
      ? (issues.data ?? []).map((row) => ({
          id: row.id,
          itemName: row.kit_item_name,
          size: row.kit_size,
          quantity: row.quantity,
          date: row.date_issued,
          people: [...(Array.isArray(row.player_ids) ? row.player_ids : []), ...(Array.isArray(row.staff_ids) ? row.staff_ids : [])].map((id) => names.get(String(id)) ?? "Someone who has left"),
          coaching: row.kit_type === "coaching" || (Array.isArray(row.staff_ids) && row.staff_ids.length > 0),
        }))
      : [],
    staff: staff ? (coaches.data ?? []).map((coach) => ({ id: coach.id, name: coach.name, role: coach.role })) : [],
    players: staff ? (players.data ?? []).map((player) => ({ id: player.id, name: shown(player), squadNumber: player.squad_number, kitSizes: kitSizesOf(player.kit_sizes) })) : [],
    club: club?.data ? { id: club.data.id, name: club.data.name, serialNumber: club.data.serial_number } : null,
  };
}

function bytesOf(base64: string): Uint8Array {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw apiError(400, "That picture is not a JPEG");
  return bytes;
}

async function storePicture(supabase: Db, path: string, base64: string): Promise<string> {
  const uploaded = await supabase.storage.from("logos").upload(path, bytesOf(base64), { contentType: "image/jpeg", upsert: false });
  if (uploaded.error) throw apiError(502, "The picture could not be stored");
  return supabase.storage.from("logos").getPublicUrl(path).data.publicUrl;
}

export const Route = createFileRoute("/api/public/team-setup")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getTeamSetup",
        summary: "A team's logo and header, kit designs, rated attributes, performance categories, equipment, kit and who it was issued to, and its club",
        input: z.object({ teamId: z.uuid() }),
        output: Setup,
        handler: ({ input, supabase, userId }) => readSetup(supabase, userId, input.teamId),
      }),
      apiPost({
        name: "changeTeamSetup",
        summary: "Makes one change to a team's set-up (logo, header, a kit design, attributes, a category, equipment, kit, a kit issue or its club); the team's staff only",
        input: z.object({ teamId: z.uuid(), change: Change }),
        output: Setup,
        handler: async ({ input, supabase, userId }) => {
          requireTeamStaff(await loadCaller(supabase, userId), input.teamId);
          const teamId = input.teamId;
          const change = input.change;
          const refused = apiError(403, "Only the team's manager and coaches can change this");
          const stamp = Date.now();

          const updateTeam = async (patch: Record<string, unknown>) => {
            const saved = await supabase.from("teams").update(patch as never).eq("id", teamId).select("id");
            if (saved.error) throw saved.error;
            if (saved.data.length === 0) throw refused;
          };
          // Rows another team owns are never touched: every write names this team as well as the row.
          const check = (result: { error: { code?: string } | null; data: unknown[] | null }) => {
            if (result.error?.code === "42501") throw refused;
            if (result.error) throw result.error;
            if (!result.data || result.data.length === 0) throw apiError(404, "That is no longer there");
          };

          if (change.kind === "logo") {
            await updateTeam({ logo_url: change.photoBase64 ? await storePicture(supabase, `teams/${teamId}-${stamp}.jpg`, change.photoBase64) : null });
          } else if (change.kind === "header") {
            const patch: Record<string, unknown> = { header_display_type: change.display };
            if (change.photoBase64) patch["header_image_url"] = await storePicture(supabase, `headers/${teamId}-header-${stamp}.jpg`, change.photoBase64);
            else if (change.display === "custom_image") {
              const now = await supabase.from("teams").select("header_image_url").eq("id", teamId).maybeSingle();
              if (!now.data?.header_image_url) throw apiError(400, "Choose a picture for the header first");
            }
            await updateTeam(patch);
          } else if (change.kind === "kit") {
            const now = await supabase.from("teams").select("kit_designs").eq("id", teamId).maybeSingle();
            if (now.error) throw now.error;
            const stored = (now.data?.kit_designs && typeof now.data.kit_designs === "object" && !Array.isArray(now.data.kit_designs) ? now.data.kit_designs : {}) as Record<string, unknown>;
            // A team that has only designed one kit still gets all four stored, as the website writes them.
            const sent = change.design;
            // What the phone left out of the design stays as it was stored.
            const all = Object.fromEntries(
              KIT_KEYS.map((key) => {
                const before = stored[key] && typeof stored[key] === "object" ? stored[key] : {};
                return [key, kitDesignToStore(kitDesignOf(key === change.which ? { ...before, ...sent } : before, key))];
              }),
            );
            await updateTeam({ kit_designs: all as Json });
          } else if (change.kind === "attributes") {
            const stored = Object.fromEntries(
              change.groups.map((entry) => [entry.group, entry.items.map((item) => ({ id: item.id, name: item.name, group: entry.group, value: 5, enabled: item.enabled }))]),
            );
            if (ATTRIBUTE_GROUPS.some((group) => !(group in stored))) throw apiError(400, "Every attribute group must be sent");
            await updateTeam({ player_attributes: stored as Json });
          } else if (change.kind === "category") {
            if (change.id) {
              check(await supabase.from("performance_categories").update({ name: change.name, description: change.description || null }).eq("id", change.id).eq("team_id", teamId).select("id"));
            } else {
              check(await supabase.from("performance_categories").insert({ team_id: teamId, name: change.name, description: change.description || null }).select("id"));
            }
          } else if (change.kind === "removeCategory") {
            const count = await supabase.from("performance_categories").select("id", { count: "exact", head: true }).eq("team_id", teamId);
            if ((count.count ?? 0) <= 1) throw apiError(400, "A team keeps at least one performance category");
            check(await supabase.from("performance_categories").delete().eq("id", change.id).eq("team_id", teamId).select("id"));
          } else if (change.kind === "equipment") {
            const row = { name: change.name, description: change.description || null, quantity: change.quantity, condition: change.condition };
            if (change.id) check(await supabase.from("team_equipment").update(row).eq("id", change.id).eq("team_id", teamId).select("id"));
            else check(await supabase.from("team_equipment").insert({ team_id: teamId, ...row }).select("id"));
          } else if (change.kind === "removeEquipment") {
            check(await supabase.from("team_equipment").delete().eq("id", change.id).eq("team_id", teamId).select("id"));
          } else if (change.kind === "kitItem") {
            const row = { name: change.name, category: change.category, size_category: change.category === "boots" ? "boots" : "clothing", kit_type: change.kitType, available_sizes: change.sizes as Json };
            if (change.id) check(await supabase.from("team_kit_items").update(row as never).eq("id", change.id).eq("team_id", teamId).select("id"));
            else check(await supabase.from("team_kit_items").insert({ team_id: teamId, ...row } as never).select("id"));
          } else if (change.kind === "removeKitItem") {
            check(await supabase.from("team_kit_items").delete().eq("id", change.id).eq("team_id", teamId).select("id"));
          } else if (change.kind === "issueKit") {
            const playerIds = [...new Set(change.playerIds)];
            const staffIds = [...new Set(change.staffIds ?? [])];
            if (playerIds.length === 0 && staffIds.length === 0) throw apiError(400, "Choose who the kit goes to");
            if (playerIds.length > 0 && staffIds.length > 0) throw apiError(400, "Record kit for players and for staff separately");
            const [item, players, coaches] = await Promise.all([
              supabase.from("team_kit_items").select("id, name").eq("id", change.itemId).eq("team_id", teamId).maybeSingle(),
              playerIds.length > 0 ? supabase.from("players").select("id").eq("team_id", teamId).in("id", playerIds) : Promise.resolve({ data: [] }),
              staffIds.length > 0 ? supabase.from("team_staff").select("id").eq("team_id", teamId).in("id", staffIds) : Promise.resolve({ data: [] }),
            ]);
            if (!item.data) throw apiError(404, "That kit item is no longer there");
            if ((players.data ?? []).length !== playerIds.length) throw apiError(400, "Kit can only go to this team's players");
            if ((coaches.data ?? []).length !== staffIds.length) throw apiError(400, "Coaching kit can only go to this team's staff");
            check(
              await supabase
                .from("team_kit_issues")
                .insert({
                  team_id: teamId,
                  kit_item_id: item.data.id,
                  kit_item_name: item.data.name,
                  kit_size: change.size || null,
                  quantity: change.quantity,
                  player_ids: playerIds,
                  staff_ids: staffIds,
                  issued_by: userId,
                  date_issued: change.date,
                  kit_type: staffIds.length > 0 ? "coaching" : "playing",
                })
                .select("id"),
            );
          } else if (change.kind === "removeKitIssue") {
            check(await supabase.from("team_kit_issues").delete().eq("id", change.id).eq("team_id", teamId).select("id"));
          } else if (change.kind === "playerKitSize") {
            const now = await supabase.from("players").select("kit_sizes").eq("id", change.playerId).eq("team_id", teamId).maybeSingle();
            if (now.error) throw now.error;
            if (!now.data) throw apiError(404, "That player is no longer in the team");
            const sizes = { ...((now.data.kit_sizes && typeof now.data.kit_sizes === "object" ? now.data.kit_sizes : {}) as Record<string, Json>) };
            if (change.size) sizes[change.item] = change.size;
            else delete sizes[change.item];
            check(await supabase.from("players").update({ kit_sizes: sizes }).eq("id", change.playerId).eq("team_id", teamId).select("id"));
          } else if (change.kind === "linkClub") {
            const club = await supabase.from("clubs").select("id").eq("serial_number", change.serialNumber.toUpperCase()).maybeSingle();
            if (club.error) throw club.error;
            if (!club.data) throw apiError(404, "No club has that serial number");
            await updateTeam({ club_id: club.data.id });
            // The club's own list of teams; a link that is already there is fine.
            await supabase.from("club_teams").insert({ club_id: club.data.id, team_id: teamId });
          } else {
            const now = await supabase.from("teams").select("club_id").eq("id", teamId).maybeSingle();
            if (now.data?.club_id) await supabase.from("club_teams").delete().eq("team_id", teamId).eq("club_id", now.data.club_id);
            await updateTeam({ club_id: null });
          }
          return readSetup(supabase, userId, teamId);
        },
      }),
    ),
  },
});
