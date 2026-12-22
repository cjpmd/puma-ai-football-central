import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { clubProblem } from "@/components/ClubSetup";
import { DateField, MenuButton, SegmentedControl } from "@/components/native";
import { RemoveButton, SetupFrame, SetupLabel, SetupProblem } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { changeFacilityBooking, listFacilityBookings, type ListFacilityBookingsOutput } from "@/lib/api.gen";
import { atTime, monthShort, weekdayShort } from "@/lib/format";
import { BackendUnavailableError } from "@/lib/lovable-api";

type Booking = ListFacilityBookingsOutput["bookings"][number];
type Kind = "training" | "match" | "other";
const KINDS: { label: string; value: Kind }[] = [
  { label: "Training", value: "training" },
  { label: "Match", value: "match" },
  { label: "Other", value: "other" },
];
const two = (n: number) => String(n).padStart(2, "0");
const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const clockOf = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;
const typeWord = (type: string | null) => (type ? type.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase()) : null);

/** One club facility: what is booked from today on, and booking it for a team. */
export default function FacilityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [from] = useState(() => dayOf(new Date()));
  const [data, setData] = useState<ListFacilityBookingsOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [date, setDate] = useState(from);
  const [start, setStart] = useState("18:00");
  const [end, setEnd] = useState("19:00");
  const [teamId, setTeamId] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>("training");
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setData(await listFacilityBookings({ facilityId: id, from }));
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, [id, from]);
  useEffect(() => {
    void load();
  }, [load]);

  const change = async (work: Parameters<typeof changeFacilityBooking>[0]["change"], done: string) => {
    setBusy(true);
    setProblem(null);
    try {
      setData(await changeFacilityBooking({ facilityId: id, from, change: work }));
      toast.show({ message: done });
    } catch (error) {
      setProblem(clubProblem(error).replace("admins and chair", "admins, chair and secretary"));
    } finally {
      setBusy(false);
    }
  };

  const canEdit = data?.canEdit ?? false;
  const team = data?.teams.find((entry) => entry.id === teamId) ?? null;
  const header = (
    <View className="mb-inset">
      {data?.facility.description ? <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">{data.facility.description}</Text> : null}
      {canEdit ? (
        <View>
          <SetupLabel>BOOK IT</SetupLabel>
          <DateField label="Date" value={atTime(date, null)} onChange={(d) => setDate(dayOf(d))} />
          <DateField label="From" mode="time" value={atTime(date, start)} onChange={(d) => setStart(clockOf(d))} />
          <DateField label="Until" mode="time" value={atTime(date, end)} onChange={(d) => setEnd(clockOf(d))} />
          <View className="min-h-[48px] flex-row items-center justify-between" style={{ zIndex: 2 }}>
            <Text className="flex-1 text-[17px] leading-[22px] text-foreground">For</Text>
            <MenuButton
              label={team?.name ?? "The club"}
              actions={[{ label: "The club", onPress: () => setTeamId(null) }, ...(data?.teams ?? []).map((entry) => ({ label: entry.name, onPress: () => setTeamId(entry.id) }))]}
            />
          </View>
          <View className="mt-stack">
            <SegmentedControl options={KINDS} value={kind} onChange={setKind} />
          </View>
          <SetupProblem problem={problem} />
          <Button
            className="mt-inset min-h-[52px]"
            disabled={busy}
            accessibilityState={{ disabled: busy }}
            onPress={() => {
              if (end <= start) return setProblem("The finish time is before the start time.");
              void change({ kind: "add", date, startTime: start, endTime: end, teamId, type: kind }, "Booked");
            }}
          >
            {busy ? "Saving…" : "Book"}
          </Button>
        </View>
      ) : null}
      <SetupLabel>BOOKED FROM TODAY</SetupLabel>
    </View>
  );

  return (
    <SetupFrame<Booking>
      title={(data?.facility.name ?? "FACILITY").toUpperCase()}
      state={{ setup: data, failed, load }}
      what="this facility"
      openToAll
      data={data?.bookings ?? []}
      keyOf={(booking) => booking.id}
      header={header}
      empty="Nothing is booked from today on."
      row={(booking) => {
        const day = atTime(booking.date, null);
        return (
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open === booking.id }}
              disabled={!canEdit}
              onPress={() => setOpen(open === booking.id ? null : booking.id)}
              className="min-h-[56px] justify-center py-2 active:bg-secondary"
            >
              <Text className="text-[17px] leading-[22px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                {weekdayShort(day)} {day.getDate()} {monthShort(day)} · {booking.startTime}–{booking.endTime}
              </Text>
              <Text className="text-[15px] leading-[20px] text-muted-foreground">{[booking.teamName ?? "The club", typeWord(booking.type)].filter(Boolean).join(" · ")}</Text>
            </Pressable>
            {open === booking.id && canEdit ? (
              <View className="pb-item">
                <RemoveButton label="Remove this booking" confirmLabel="Remove" busy={busy} onRemove={() => void change({ kind: "remove", id: booking.id }, "Booking removed")} />
              </View>
            ) : null}
          </View>
        );
      }}
    />
  );
}
