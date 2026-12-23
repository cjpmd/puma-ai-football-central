import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { MenuButton, SegmentedControl, Stepper } from "@/components/native";
import { KitTag, Tag } from "@/components/KitTag";
import { RemoveButton, SetupFrame, SetupLabel, SetupProblem, type TeamSetup, useTeamSetup } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { atTime, monthShort } from "@/lib/format";

const two = (n: number) => String(n).padStart(2, "0");
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

/** Kit handed to players, and coaching kit handed to staff: record who got what, and see what has gone out. */
export default function KitIssuedScreen() {
  const router = useRouter();
  const state = useTeamSetup();
  const { change, busy, problem, setProblem, setup } = state;
  const [itemId, setItemId] = useState<string | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [chosen, setChosen] = useState<string[]>([]);
  const [to, setTo] = useState<"players" | "staff">("players");
  const [open, setOpen] = useState<string | null>(null);

  const staff = setup?.staff ?? [];
  const forStaff = to === "staff" && staff.length > 0;
  // Coaching kit goes to staff, playing kit to players; an item marked "both" goes to either.
  const items = (setup?.kitItems ?? []).filter((entry) => entry.kitType === "both" || (entry.kitType === "coaching") === forStaff);
  const people = forStaff ? staff : (setup?.players ?? []);
  const item = items.find((entry) => entry.id === itemId) ?? null;
  const ready = item !== null && chosen.length > 0 && (item.sizes.length === 0 || size !== null);

  const header = (
    <View className="mb-inset">
      {staff.length > 0 ? (
        <View className="mt-item">
          <SegmentedControl
            options={[
              { label: "Players", value: "players" },
              { label: "Staff", value: "staff" },
            ]}
            value={to}
            onChange={(next) => {
              setTo(next);
              setChosen([]);
              setItemId(null);
              setSize(null);
              setProblem(null);
            }}
          />
        </View>
      ) : null}
      {items.length === 0 ? (
        <View>
          <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">
            {forStaff ? "Add a coaching kit item first, then record which staff it goes to." : "Add the team's kit items first, then record who they go to."}
          </Text>
          <Button variant="tinted" className="mt-inset min-h-[48px]" onPress={() => router.push("/team/kit-items")}>
            Add kit items
          </Button>
        </View>
      ) : (
        <View>
          <SetupLabel>HAND OUT KIT</SetupLabel>
          <View className="min-h-[48px] flex-row items-center justify-between" style={{ zIndex: 3 }}>
            <Text className="text-[17px] leading-[22px] text-foreground">Item</Text>
            <MenuButton
              label={item?.name ?? "Choose"}
              actions={items.map((entry) => ({
                label: entry.name,
                onPress: () => {
                  setProblem(null);
                  setItemId(entry.id);
                  setSize(null);
                },
              }))}
            />
          </View>
          {item && item.sizes.length > 0 ? (
            <View className="min-h-[48px] flex-row items-center justify-between" style={{ zIndex: 2 }}>
              <Text className="text-[17px] leading-[22px] text-foreground">Size</Text>
              <MenuButton label={size ?? "Choose"} actions={item.sizes.map((entry) => ({ label: entry, onPress: () => setSize(entry) }))} />
            </View>
          ) : null}
          <Stepper label="How many each" value={quantity} min={1} max={20} onChange={setQuantity} />
          <SetupLabel>TO</SetupLabel>
          <View className="flex-row flex-wrap gap-stack">
            {people.map((person) => {
              const on = chosen.includes(person.id);
              return (
                <Pressable
                  key={person.id}
                  accessibilityRole="checkbox"
                  aria-checked={on}
                  accessibilityLabel={person.name}
                  onPress={() => setChosen((before) => (on ? before.filter((id) => id !== person.id) : [...before, person.id]))}
                  className={on ? "min-h-[44px] justify-center rounded-control bg-primary px-4 active:opacity-80" : "min-h-[44px] justify-center rounded-control bg-secondary px-4 active:opacity-80"}
                >
                  <Text className={on ? "text-[15px] font-semibold leading-[20px] text-primary-foreground" : "text-[15px] leading-[20px] text-foreground"}>{person.name}</Text>
                </Pressable>
              );
            })}
          </View>
          {people.length === 0 ? <Text className="text-[17px] leading-[22px] text-muted-foreground">The team has no players yet.</Text> : null}
          <SetupProblem problem={problem} />
          <Button
            className="mt-inset min-h-[52px]"
            disabled={busy || !ready}
            accessibilityState={{ disabled: busy || !ready }}
            onPress={() => {
              if (!item) return;
              void change({ kind: "issueKit", itemId: item.id, size, quantity, playerIds: forStaff ? [] : chosen, ...(forStaff ? { staffIds: chosen } : {}), date: today() }, forStaff ? "Coaching kit recorded as handed out" : "Kit recorded as handed out").then((ok) => {
                if (ok) setChosen([]);
              });
            }}
          >
            {busy ? "Saving…" : chosen.length > 1 ? `Record for ${chosen.length} ${forStaff ? "staff" : "players"}` : "Record"}
          </Button>
        </View>
      )}
      <Button variant="tinted" className="mt-group" onPress={() => router.push("/team/kit-sizes")}>
        Squad sizes
      </Button>
      <SetupLabel>{forStaff ? "COACHING KIT HANDED OUT" : "PLAYING KIT HANDED OUT"}</SetupLabel>
    </View>
  );

  return (
    <SetupFrame<TeamSetup["kitIssues"][number]>
      title="KIT HANDED OUT"
      state={state}
      what="the team's kit"
      data={(setup?.kitIssues ?? []).filter((issue) => issue.coaching === forStaff)}
      keyOf={(issue) => issue.id}
      header={header}
      empty={forStaff ? "No coaching kit has been handed out yet." : "No playing kit has been handed out yet."}
      row={(issue) => {
        const date = atTime(issue.date, null);
        return (
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open === issue.id }}
              accessibilityLabel={`${issue.itemName}${issue.size ? `, size ${issue.size}` : ""}, ${issue.quantity} each, ${date.getDate()} ${monthShort(date)}, to ${issue.people.join(", ") || "nobody named"}`}
              onPress={() => setOpen(open === issue.id ? null : issue.id)}
              className="my-inline rounded-control bg-card p-item active:bg-secondary"
            >
              <View className="flex-row items-start gap-item">
                <View className="flex-1">
                  <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{issue.itemName}</Text>
                  <Text className="text-[13px] leading-[18px] text-muted-foreground">
                    {date.getDate()} {monthShort(date)} {date.getFullYear()}
                  </Text>
                </View>
                <KitTag coaching={issue.coaching} />
              </View>
              <View className="mt-stack flex-row flex-wrap gap-[6px]">
                {issue.size ? <Tag strong>{`Size ${issue.size}`}</Tag> : null}
                <Tag strong>{`${issue.quantity} each`}</Tag>
                {(issue.people.length > 0 ? issue.people : ["Nobody named"]).map((person, index) => (
                  <Tag key={`${person}-${index}`}>{person}</Tag>
                ))}
              </View>
            </Pressable>
            {open === issue.id ? (
              <View className="pb-item">
                <RemoveButton label="Remove this record" confirmLabel="Remove" busy={busy} onRemove={() => void change({ kind: "removeKitIssue", id: issue.id }, "Record removed")} />
              </View>
            ) : null}
          </View>
        );
      }}
    />
  );
}
