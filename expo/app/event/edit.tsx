import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField, SegmentedControl, Stepper, Toggle } from "@/components/native";
import { ListSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, getFixture, getSquad, type GetSquadOutput, saveEvent } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { atTime } from "@/lib/format";
import { EMPTY_FORM, formOf, type Gathering, type GatheringForm, isGathering, readGathering } from "@/lib/gatherings";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

const TYPES = [
  { value: "training", label: "Training" },
  { value: "fixture", label: "Fixture" },
  { value: "friendly", label: "Friendly" },
  { value: "tournament", label: "Tournament" },
  { value: "festival", label: "Festival" },
  { value: "social", label: "Social" },
  { value: "fundraising", label: "Fundraising" },
] as const;
type EventType = (typeof TYPES)[number]["value"];

const two = (n: number) => String(n).padStart(2, "0");
const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const clockOf = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;

function Label({ children }: { children: string }) {
  return <Text className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">{children}</Text>;
}

/** A time that may be left unset: off means "to be confirmed". */
function OptionalTime({ label, day, value, fallback, onChange }: { label: string; day: string; value: string | null; fallback: string; onChange: (v: string | null) => void }) {
  return (
    <View>
      <Toggle label={label} value={value !== null} onChange={(on) => onChange(on ? fallback : null)} />
      {value !== null ? <DateField label="Time" mode="time" value={atTime(day, value)} onChange={(d) => onChange(clockOf(d))} /> : null}
    </View>
  );
}

/** A clock time so many minutes later or earlier, kept within the day. */
const shifted = (time: string, minutes: number) => {
  const [h = 0, m = 0] = time.split(":").map(Number);
  const at = Math.min(23 * 60 + 59, Math.max(0, h * 60 + m + minutes));
  return `${two(Math.floor(at / 60))}:${two(at % 60)}`;
};

/** The staff's form for a new event or a change to one. Everyone in the team is invited to a new event. */
export default function EditEventScreen() {
  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const id = params.id || null;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { team, refresh } = useClub();

  const [ready, setReady] = useState(!id);
  // A saved event keeps its own team; a new one is for the team being looked at, which may still be loading.
  const [ownTeam, setTeamId] = useState<string | null>(null);
  const teamId = ownTeam ?? (id ? null : (team?.id ?? null));
  const [type, setType] = useState<EventType>("training");
  const [title, setTitle] = useState("");
  const [opponent, setOpponent] = useState("");
  const [date, setDate] = useState(params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : dayOf(new Date()));
  const [startTime, setStartTime] = useState<string | null>("18:00");
  const [endTime, setEndTime] = useState<string | null>(null);
  const [meetTime, setMeetTime] = useState<string | null>(null);
  const [place, setPlace] = useState("");
  const [home, setHome] = useState<"home" | "away">("home");
  const [kit, setKit] = useState<"home" | "away" | "training">("home");
  const [ownTimes, setOwnTimes] = useState(false);
  const [notes, setNotes] = useState("");
  const [money, setMoney] = useState<GatheringForm>(EMPTY_FORM);
  const [teams, setTeams] = useState(1);
  const [invite, setInvite] = useState<"everyone" | "players" | "staff" | "picked">("everyone");
  const [squad, setSquad] = useState<GetSquadOutput["players"]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [withStaff, setWithStaff] = useState(true);
  const [repeat, setRepeat] = useState<"never" | "weekly" | "biweekly" | "monthly">("never");
  const [occurrences, setOccurrences] = useState(10);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let live = true;
    getFixture({ id })
      .then(({ fixture, entered, times, gathering }) => {
        if (!live) return;
        const known = TYPES.find((option) => option.value === entered?.type);
        setTeamId(fixture.teamId);
        setType(known ? known.value : fixture.isMatch ? "fixture" : "training");
        setTitle(entered?.title ?? "");
        setOpponent(fixture.opponent ?? "");
        setDate(fixture.date);
        setStartTime(fixture.startTime);
        setEndTime(fixture.endTime);
        setMeetTime(fixture.meetTime);
        setPlace(fixture.place ?? "");
        setHome(fixture.home === false ? "away" : "home");
        setKit(entered && entered.kit !== "__unknown__" ? entered.kit : "home");
        setOwnTimes(times.length > 1);
        setNotes(fixture.notes ?? "");
        setMoney(formOf(gathering));
        setReady(true);
      })
      .catch(() => {
        if (live) setProblem("This event couldn't be opened. Check your connection and go back to try again.");
      });
    return () => {
      live = false;
    };
  }, [id]);

  // A social or a fundraiser has no opponent, kit, meeting time or teams.
  const gatheringType = isGathering(type) ? type : null;
  const game = type !== "training" && !gatheringType;
  const moneyInput = (key: keyof GatheringForm, label: string, placeholder: string, extra: { maxLength?: number; keyboardType?: "decimal-pad" | "url"; autoCapitalize?: "none" | "sentences" } = {}) => (
    <Input accessibilityLabel={label} value={money[key]} onChangeText={(text) => setMoney((before) => ({ ...before, [key]: text }))} placeholder={placeholder} {...extra} />
  );

  // The squad is read the first time a picked squad is chosen.
  useEffect(() => {
    if (invite !== "picked" || squad.length > 0 || !teamId) return;
    let live = true;
    void getSquad({ teamId })
      .then((found) => {
        if (live) setSquad(found.players);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [invite, squad.length, teamId]);

  const save = async () => {
    if (!teamId) return;
    if (endTime && startTime && endTime <= startTime) {
      setProblem("The finish time is before the start time.");
      return;
    }
    if (!gatheringType && meetTime && startTime && meetTime > startTime) {
      setProblem("The meeting time is after the start time.");
      return;
    }
    if (!id && invite === "picked" && picked.length === 0) {
      setProblem("Pick at least one player to invite.");
      return;
    }
    let gathering: Gathering | null = null;
    if (gatheringType) {
      const read = readGathering(gatheringType, money);
      if ("problem" in read) {
        setProblem(read.problem);
        return;
      }
      gathering = read.gathering;
    }
    setBusy(true);
    setProblem(null);
    try {
      const saved = await saveEvent({
        ...(id ? { id } : {}),
        teamId,
        type,
        title,
        opponent,
        date,
        startTime,
        endTime,
        meetTime: gatheringType ? null : meetTime,
        place,
        home: home === "home",
        ...(game ? { kit } : {}),
        notes,
        gathering,
        ...(id
          ? {}
          : {
              ...(game && teams > 1 ? { teams } : {}),
              invite: invite === "picked" ? { kind: "picked" as const, playerIds: picked, staff: withStaff } : { kind: invite },
              ...(repeat === "never" ? {} : { repeat: { pattern: repeat, occurrences } }),
            }),
      });
      void refresh();
      const asked = invite === "everyone" ? "Everyone in the team is invited." : invite === "players" ? "The players are invited." : invite === "staff" ? "The staff are invited." : `${picked.length} ${picked.length === 1 ? "player is" : "players are"} invited.`;
      toast.show({ message: id ? "Event updated" : saved.created > 1 ? `${saved.created} events added. ${asked}` : `Event added. ${asked}` });
      router.back();
    } catch (error) {
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Only the team's manager and coaches can change its events."
          : "That wasn't saved. Check your connection and try again.",
      );
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
          {id ? "EDIT EVENT" : "NEW EVENT"}
        </Text>
        {team && !id ? <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">{team.name}</Text> : null}

        {!ready ? (
          problem ? (
            <Text className="mt-group text-[17px] leading-[22px] text-destructive">{problem}</Text>
          ) : (
            <View className="-mx-margin mt-group">
              <ListSkeleton hero={false} />
            </View>
          )
        ) : (
          <>
            <Label>TYPE</Label>
            <View className="flex-row flex-wrap gap-stack">
              {TYPES.map((option) => {
                const on = option.value === type;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => setType(option.value)}
                    className={
                      on
                        ? "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-primary px-4"
                        : "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-secondary px-4 active:bg-primary/15"
                    }
                  >
                    <Text className={on ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {game ? (
              <>
                <Label>OPPONENT</Label>
                <Input accessibilityLabel="Opponent" value={opponent} onChangeText={setOpponent} placeholder="Who you're playing" autoCapitalize="words" />
                <View className="mt-item">
                  <SegmentedControl
                    options={[
                      { label: "Home", value: "home" },
                      { label: "Away", value: "away" },
                    ]}
                    value={home}
                    onChange={setHome}
                  />
                </View>
                <Label>KIT</Label>
                <SegmentedControl
                  options={[
                    { label: "Home kit", value: "home" },
                    { label: "Away kit", value: "away" },
                    { label: "Training", value: "training" },
                  ]}
                  value={kit}
                  onChange={setKit}
                />
              </>
            ) : null}

            {gatheringType ? (
              <>
                <Label>WHAT IS IT</Label>
                <Input accessibilityLabel="What is it" value={title} onChangeText={setTitle} placeholder={gatheringType === "social" ? "End of season party" : "Race night"} autoCapitalize="sentences" />
              </>
            ) : null}

            <Label>WHEN</Label>
            <DateField label="Date" value={atTime(date, null)} onChange={(d) => setDate(dayOf(d))} />
            {gatheringType ? null : <OptionalTime label="Meeting time" day={date} value={meetTime} fallback={shifted(startTime ?? "18:00", -30)} onChange={setMeetTime} />}
            <OptionalTime label="Start time" day={date} value={startTime} fallback="18:00" onChange={setStartTime} />
            <OptionalTime label="Finish time" day={date} value={endTime} fallback={shifted(startTime ?? "18:00", gatheringType ? 180 : game ? 90 : 60)} onChange={setEndTime} />
            {ownTimes ? <Text className="mt-stack text-[15px] leading-[20px] text-muted-foreground">Your teams play at different times. Change each team's own times on the website.</Text> : null}

            <Label>WHERE</Label>
            <Input accessibilityLabel="Place" value={place} onChangeText={setPlace} placeholder={gatheringType ? "Venue or address" : "Pitch or address"} />

            {gatheringType === "fundraising" ? (
              <>
                <Label>RAISING MONEY FOR</Label>
                {moneyInput("raisingFor", "Raising money for", "New goals, a trip, a local charity", { maxLength: 120 })}
                <Label>TARGET (£)</Label>
                {moneyInput("target", "Target in pounds", "500", { keyboardType: "decimal-pad" })}
                {id ? (
                  <>
                    <Label>RAISED SO FAR (£)</Label>
                    {moneyInput("raised", "Raised so far in pounds", "320", { keyboardType: "decimal-pad" })}
                  </>
                ) : null}
              </>
            ) : null}
            {gatheringType ? (
              <>
                <Label>COST</Label>
                {moneyInput("cost", "Cost", "£5 a child, adults free", { maxLength: 80 })}
                <Label>{gatheringType === "fundraising" ? "LINK TO DONATE" : "LINK TO PAY"}</Label>
                {moneyInput("link", gatheringType === "fundraising" ? "Link to donate" : "Link to pay", "Paste your payment page's address", { maxLength: 500, keyboardType: "url", autoCapitalize: "none" })}
                <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">Families open it from the event. Origin doesn't take the money.</Text>
              </>
            ) : (
              <>
                <Label>TITLE (OPTIONAL)</Label>
                <Input
                  accessibilityLabel="Title"
                  value={title}
                  onChangeText={setTitle}
                  placeholder={game ? (opponent.trim() ? `vs ${opponent.trim()}` : "Match") : "Training"}
                />
              </>
            )}

            <Label>NOTES</Label>
            <Input
              accessibilityLabel="Notes"
              value={notes}
              onChangeText={setNotes}
              placeholder={gatheringType ? "What's happening, and what to bring" : "Pitch type, parking, what to bring"}
              multiline
              className="min-h-[96px]"
              style={{ textAlignVertical: "top" }}
            />

            {!id ? (
              <>
                {game ? (
                  <>
                    <Label>TEAMS</Label>
                    <Stepper label="Teams playing" detail="Each gets its own line-up and score" value={teams} min={1} max={8} onChange={setTeams} />
                  </>
                ) : null}

                <Label>WHO TO INVITE</Label>
                <SegmentedControl
                  options={[
                    { label: "Everyone", value: "everyone" },
                    { label: "Players", value: "players" },
                    { label: "Staff", value: "staff" },
                    { label: "Pick", value: "picked" },
                  ]}
                  value={invite}
                  onChange={setInvite}
                />
                {invite === "picked" ? (
                  <>
                    <View className="mt-item flex-row flex-wrap gap-stack">
                      {squad.map((player) => {
                        const on = picked.includes(player.id);
                        return (
                          <Pressable
                            key={player.id}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: on }}
                            aria-checked={on}
                            accessibilityLabel={player.name}
                            onPress={() => setPicked((before) => (on ? before.filter((other) => other !== player.id) : [...before, player.id]))}
                            className={
                              on
                                ? "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-primary px-4"
                                : "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-secondary px-4 active:bg-primary/15"
                            }
                          >
                            <Text className={on ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{player.name}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {squad.length === 0 ? <Text className="mt-item text-[15px] leading-[20px] text-muted-foreground">Loading the squad…</Text> : null}
                    <View className="mt-item">
                      <Toggle label="Invite the staff too" value={withStaff} onChange={setWithStaff} />
                    </View>
                  </>
                ) : null}

                <Label>REPEAT</Label>
                <SegmentedControl
                  options={[
                    { label: "Never", value: "never" },
                    { label: "Weekly", value: "weekly" },
                    { label: "Fortnightly", value: "biweekly" },
                    { label: "Monthly", value: "monthly" },
                  ]}
                  value={repeat}
                  onChange={setRepeat}
                />
                {repeat !== "never" ? (
                  <Stepper label="How many events" detail="The first is on the date above" value={occurrences} min={2} max={52} onChange={setOccurrences} />
                ) : null}
              </>
            ) : null}

            {problem ? (
              <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
                {problem}
              </Text>
            ) : null}
            <Button className="mt-group min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void save()}>
              {busy ? "Saving…" : id ? "Save changes" : "Add event"}
            </Button>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
