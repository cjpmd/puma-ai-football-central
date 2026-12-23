import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Platform, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormScreen, Heading } from "@/components/FormScreen";
import { SegmentedControl, useNow } from "@/components/native";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { body, Call, Row, small } from "@/components/trip/parts";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { dayWords, storedDay } from "@/lib/academy";
import { reasonOrSignal } from "@/lib/problem";
import { alertWords, dayName, itemTimes, kindWord, nextItem, tripDays, type Trip, type TripCopy } from "@/lib/trip-words";
import { actOnTrip, useTrip } from "@/lib/trips";

const card = "rounded-card bg-card px-inset py-stack";
declare const confirm: (question: string) => boolean;
/** Asks before something that can't be taken back. */
const ask = (title: string, detail: string, yes: string, go: () => void) =>
  Platform.OS === "web" ? confirm(`${title} ${detail}`) && go() : Alert.alert(title, detail, [{ text: "Not now", style: "cancel" }, { text: yes, onPress: go }]);

function Plan({ trip }: { trip: Trip }) {
  const router = useRouter();
  const now = useNow("minute");
  const next = trip.status === "shared" && storedDay(now) >= trip.startsOn ? nextItem(trip.items, now) : null;
  const edit = trip.runs;
  return (
    <>
      {next ? (
        <View className="mt-group rounded-card bg-primary/15 p-inset">
          <Text className={small}>{next.on ? "Now" : "Next"}</Text>
          <Text className="font-display text-[26px] leading-[32px] text-foreground">{next.item.title}</Text>
          <Text className={body}>{[next.item.day === storedDay(now) ? null : dayName(next.item.day), itemTimes(next.item), next.item.place].filter(Boolean).join(", ")}</Text>
        </View>
      ) : null}
      <Heading>WHO TO CALL</Heading>
      <View className={card}>
        <Call what="Wellbeing officer" name={trip.officerName} phone={trip.officerPhone} />
        <Call what="Contact at home" name={trip.homeContactName} phone={trip.homeContactPhone} />
        <Call what="Staying at" name={[trip.stayName, trip.stayAddress].filter(Boolean).join(", ") || null} phone={trip.stayPhone} />
        {!trip.officerName && !trip.homeContactName && !trip.stayName ? <Text className={`py-item ${small}`}>Nobody named yet.</Text> : null}
      </View>
      {edit ? (
        <Button variant="tinted" className="mt-stack" onPress={() => router.push({ pathname: "/trip/details", params: { id: trip.id } })}>
          Change the details
        </Button>
      ) : null}
      {tripDays(trip).map(({ day, items }) => (
        <View key={day}>
          <Heading>{dayName(day).toUpperCase()}</Heading>
          <View className={card}>
            {items.length === 0 ? <Text className={`py-item ${small}`}>Nothing planned.</Text> : null}
            {items.map((item) => (
              <View key={item.id} className="flex-row gap-item py-stack">
                <Text className="w-[56px] pt-[1px] text-[15px] leading-[22px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                  {item.startsAt.slice(0, 5)}
                </Text>
                <View className="flex-1">
                  <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{item.title}</Text>
                  <Text className={small}>{[kindWord(item.kind), item.endsAt ? `until ${item.endsAt.slice(0, 5)}` : null].filter(Boolean).join(", ")}</Text>
                  {item.detail ? <Text className="mt-inline text-[15px] leading-[21px] text-foreground">{item.detail}</Text> : null}
                  {item.place ? (
                    <Text accessibilityRole="link" className="py-stack text-[15px] leading-[21px] text-primary" onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.place ?? "")}`)}>
                      {item.place}
                    </Text>
                  ) : null}
                </View>
                {edit ? (
                  <Text accessibilityRole="button" accessibilityLabel={`Change ${item.title}`} className="px-stack py-stack text-[15px] leading-[21px] text-primary" onPress={() => router.push({ pathname: "/trip/item", params: { id: trip.id, itemId: item.id } })}>
                    Change
                  </Text>
                ) : null}
              </View>
            ))}
            {edit ? (
              <Button variant="ghost" onPress={() => router.push({ pathname: "/trip/item", params: { id: trip.id, day } })}>
                Add something
              </Button>
            ) : null}
          </View>
        </View>
      ))}
      {trip.kitList ? (
        <>
          <Heading>WHAT TO BRING</Heading>
          <View className={card}>
            {trip.kitList.split("\n").filter((line) => line.trim()).map((line, index) => (
              <Text key={index} className={`py-inline ${body}`}>{line.trim()}</Text>
            ))}
          </View>
        </>
      ) : null}
      {trip.info ? (
        <>
          <Heading>GOOD TO KNOW</Heading>
          <View className={card}><Text className={`py-stack ${body}`}>{trip.info}</Text></View>
        </>
      ) : null}
      {!trip.runs && trip.staff.length > 0 ? (
        <>
          <Heading>STAFF GOING</Heading>
          <View className={card}>{trip.staff.map((person) => <Row key={person.id} title={person.name} detail={person.job} />)}</View>
        </>
      ) : null}
    </>
  );
}

function People({ trip }: { trip: Trip }) {
  const router = useRouter();
  const people = trip.people ?? [];
  const groups = [
    { title: "NOT REPLIED", list: people.filter((person) => person.going === null) },
    { title: "GOING", list: people.filter((person) => person.going === true) },
    { title: "NOT GOING", list: people.filter((person) => person.going === false) },
  ];
  return (
    <>
      {groups.filter((group) => group.list.length > 0).map((group) => (
        <View key={group.title}>
          <Heading>{`${group.title}, ${group.list.length}`}</Heading>
          <View className={card}>
            {group.list.map((person) => {
              const passport = person.going === true && trip.abroad && person.passportOk !== true;
              return (
                <Row
                  key={person.playerId}
                  title={person.name}
                  detail={[person.room ? `Room ${person.room}` : null, person.details?.medical, person.details?.dietary].filter(Boolean).join("\n")}
                  {...(passport ? { trailing: "Passport", tone: "bad" as const, hint: "The passport date is missing or too soon" } : {})}
                  onPress={() => router.push({ pathname: "/trip/person", params: { id: trip.id, playerId: person.playerId } })}
                />
              );
            })}
          </View>
        </View>
      ))}
      <Button variant="tinted" className="mt-inset" onPress={() => router.push({ pathname: "/trip/players", params: { id: trip.id } })}>
        Choose players
      </Button>
      <Heading>STAFF</Heading>
      <View className={card}>
        {trip.staff.length === 0 ? <Text className={`py-item ${small}`}>Add every adult who is going.</Text> : null}
        {trip.staff.map((person) => (
          <Row key={person.id} title={person.name} detail={[person.job, person.firstAider ? "First aider" : null, person.phone].filter(Boolean).join(", ")} onPress={() => router.push({ pathname: "/trip/staff", params: { id: trip.id, staffId: person.id } })} />
        ))}
      </View>
      <Button variant="tinted" className="mt-stack" onPress={() => router.push({ pathname: "/trip/staff", params: { id: trip.id } })}>
        Add someone
      </Button>
    </>
  );
}

function Counts({ trip }: { trip: Trip }) {
  const router = useRouter();
  const names = new Map((trip.people ?? []).map((person) => [person.playerId, person.name]));
  const going = (trip.people ?? []).some((person) => person.going === true);
  return (
    <>
      <Button className="mt-group min-h-[52px]" disabled={!going} onPress={() => router.push({ pathname: "/trip/count", params: { id: trip.id } })}>
        Count now
      </Button>
      {!going ? <Text className={`mt-stack ${small}`}>You can count once somebody has said they are going.</Text> : null}
      <View className={`mt-group ${card}`}>
        {(trip.counts ?? []).length === 0 ? <Text className={`py-item ${small}`}>No counts yet.</Text> : null}
        {(trip.counts ?? []).map((count) => {
          const at = new Date(count.at);
          return (
            <Row
              key={count.id}
              title={count.label}
              detail={`${dayWords(count.at)} at ${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}, ${count.by}${count.missing.length ? `\nMissing: ${count.missing.map((id) => names.get(id) ?? "a player since removed").join(", ")}` : ""}`}
              trailing={`${count.present} of ${count.expected}`}
              {...(count.present < count.expected ? { tone: "bad" as const } : {})}
            />
          );
        })}
      </View>
    </>
  );
}

function Body({ copy: { trip, gaps } }: { copy: TripCopy }) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<"plan" | "people" | "counts">("plan");
  const [busy, setBusy] = useState(false);
  const over = trip.endsOn < storedDay(new Date());

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    try {
      toast.show({ message: await work() });
    } catch (error) {
      toast.show({ message: `Not done. ${reasonOrSignal(error)}.` });
    } finally {
      setBusy(false);
    }
  };
  const remind = () => run(async () => alertWords(await actOnTrip(trip.id, { kind: "alert", alert: "reminder" })));
  const setStatus = (status: "shared" | "cancelled") => run(async () => {
    await actOnTrip(trip.id, { kind: "change", change: { kind: "status", status } });
    return alertWords(await actOnTrip(trip.id, { kind: "alert", alert: status }));
  });
  const waiting = (trip.people ?? []).filter((person) => person.going === null).length;
  const ready = !!(trip.officerName && trip.officerPhone && trip.homeContactName && trip.homeContactPhone && trip.people?.length);

  return (
    <>
      <Text className={`mt-stack ${body}`}>
        {trip.destination}, {dayWords(trip.startsOn)}{trip.endsOn === trip.startsOn ? "" : ` to ${dayWords(trip.endsOn)}`}
      </Text>
      <Text className={small}>{trip.teamName}{trip.replyBy && trip.status === "shared" && !over ? `. Reply by ${dayWords(trip.replyBy)}` : ""}</Text>
      {trip.status === "cancelled" ? <Text className="mt-inset text-[17px] font-semibold leading-[22px] text-destructive">This trip is cancelled.</Text> : null}

      {trip.own.map((own) => (
        <View key={own.playerId} className={`mt-group ${card}`}>
          <Row
            title={own.name}
            detail={own.going === null ? (own.mayAnswer ? "No reply yet" : "Your parent or guardian needs to reply for you") : own.going ? `Going${own.room ? `. Room ${own.room}` : ""}` : "Not going"}
            {...(own.mayAnswer && !over && trip.status === "shared" ? { trailing: own.going === null ? "Reply" : "Change", onPress: () => router.push({ pathname: "/trip/reply", params: { id: trip.id, playerId: own.playerId } }) } : {})}
          />
        </View>
      ))}

      {trip.runs ? (
        <>
          {trip.status === "draft" ? (
            <View className="mt-group rounded-card bg-card p-inset">
              <Text className={body}>{ready ? "Families can't see this yet." : "Choose the players and name the two people to call, then you can share this with families."}</Text>
              <Button className="mt-item min-h-[52px]" disabled={busy || !ready} onPress={() => ask("Share with families?", "They see the plan, get an alert and are asked to reply.", "Share", () => void setStatus("shared"))}>
                Share with families
              </Button>
            </View>
          ) : null}
          {trip.status !== "cancelled" && !over && gaps.length > 0 ? (
            <>
              <Heading>STILL TO DO</Heading>
              <View className={card}>
                {gaps.map((gap) => <Text key={gap} className={`py-inline ${body}`}>{gap}</Text>)}
                {trip.status === "shared" && waiting > 0 ? <Button variant="ghost" disabled={busy} onPress={() => void remind()}>Remind families</Button> : null}
              </View>
            </>
          ) : null}
          <View className="mt-group">
            <SegmentedControl options={[{ label: "Plan", value: "plan" }, { label: "People", value: "people" }, { label: "Head counts", value: "counts" }]} value={tab} onChange={setTab} />
          </View>
        </>
      ) : null}
      {tab === "plan" ? <Plan trip={trip} /> : tab === "people" ? <People trip={trip} /> : <Counts trip={trip} />}
      {trip.runs && trip.status === "shared" && !over ? (
        <Button variant="ghost" className="mt-group" disabled={busy} onPress={() => ask("Cancel this trip?", "Families are alerted, and it can't be brought back.", "Cancel the trip", () => void setStatus("cancelled"))}>
          Cancel this trip
        </Button>
      ) : null}
    </>
  );
}

/** Stays in view over the plan, because a change is usually made far down it. */
function TellFamilies({ id, onDone }: { id: string; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    const sent = await actOnTrip(id, { kind: "alert", alert: "changed" }).catch(() => null);
    toast.show({ message: alertWords(sent) });
    setBusy(false);
    if (sent) onDone();
  };
  return (
    <View className="border-t border-border bg-card px-margin pt-inset" style={{ paddingBottom: insets.bottom + 16 }}>
      <Text accessibilityLiveRegion="polite" className={body}>Families can see the new plan. Alert them that it changed?</Text>
      <View className="mt-item flex-row gap-stack">
        <Button variant="tinted" className="flex-1" onPress={onDone}>Not now</Button>
        <Button className="flex-1" disabled={busy} onPress={() => void send()}>Send alert</Button>
      </View>
    </View>
  );
}

/** One trip: the plan for everyone, with people, replies and head counts for staff. Opens from the phone's own copy when there's no signal. */
export default function TripScreen() {
  const { id, changed } = useLocalSearchParams<{ id: string; changed?: string }>();
  const { data, failed, reload } = useTrip(id);
  // The change families have been told about, or that staff chose not to mention.
  const [told, setTold] = useState<string | undefined>(undefined);
  if (!data) {
    return (
      <FormScreen title="TRIP">
        <View className="mt-group">
          {failed === "gone" ? <Text className={body}>This trip isn't there, or isn't shared with you.</Text> : failed ? <LoadFailed what="this trip" unavailable={failed === "unavailable"} onRetry={() => void reload()} /> : <ListSkeleton hero={false} />}
        </View>
      </FormScreen>
    );
  }
  const at = new Date(data.at);
  return (
    <View className="flex-1 bg-background">
      <FormScreen title={data.copy.trip.name.toUpperCase()}>
        {failed ? (
          <Text accessibilityLiveRegion="polite" className={`mt-stack ${small}`}>
            No connection. This was saved on your phone on {dayWords(data.at)} at {String(at.getHours()).padStart(2, "0")}:{String(at.getMinutes()).padStart(2, "0")}.
          </Text>
        ) : null}
        <Body copy={data.copy} />
      </FormScreen>
      {data.copy.trip.runs && data.copy.trip.status === "shared" && changed && changed !== told ? <TellFamilies id={id} onDone={() => setTold(changed)} /> : null}
    </View>
  );
}
