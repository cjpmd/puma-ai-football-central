import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { type Href, useFocusEffect, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EventCard } from "@/components/EventCard";
import { ChildPicker, FamilyNeeds, FamilyWeek, HomeHeading as Heading, useReplies, WaitingLine } from "@/components/FamilyHome";
import { useTabBarClearance } from "@/components/floating-tab-bar";
import { GettingStarted } from "@/components/GettingStarted";
import { MenuButton } from "@/components/native";
import { ReminderPrimer } from "@/components/ReminderPrimer";
import { TripCard } from "@/components/TripCard";
import { ResultCard } from "@/components/ResultCard";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useClub } from "@/lib/club";
import { dayWords, storedDay } from "@/lib/academy";
import { SameChild } from "@/components/SameChild";
import { MEDIA, useMediaSummary, useMyAcademies } from "@/lib/academy-app";
import { initials, longDay } from "@/lib/format";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { familyTrips, owedOn, teamTrips, together } from "@/lib/trip-list";
import { useTrips } from "@/lib/trips";

function Face({ name, photo, size }: { name: string; photo: string | null; size: number }) {
  const c = useThemeColors();
  return photo ? (
    <Image source={{ uri: photo }} contentFit="cover" style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.secondary }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2 }} className="items-center justify-center bg-secondary">
      <Text allowFontScaling={false} className="font-display text-foreground" style={{ fontSize: size * 0.4, lineHeight: size * 0.5 }}>
        {initials(name)}
      </Text>
    </View>
  );
}

interface Action {
  symbol: Parameters<typeof symbolProps>[0];
  label: string;
  to: Href;
}

/** The way in for people who work in an academy, including those with no team of their own, such as a physio. */
function AcademyCard() {
  const c = useThemeColors();
  const router = useRouter();
  const academies = useMyAcademies();
  return academies.length === 0 ? null : (
    <Pressable accessibilityRole="button" onPress={() => router.push("/academy/home")} className="mt-stack min-h-[56px] flex-row items-center gap-item rounded-control bg-card px-item py-stack active:bg-secondary">
      <SymbolView {...symbolProps("person.3")} size={24} tintColor={c.primary} />
      <View className="flex-1">
        <Text className="text-[17px] leading-[22px] text-foreground">Academy</Text>
        <Text className="text-[13px] leading-[18px] text-muted-foreground">{academies.length === 1 ? academies[0]!.name : `${academies.length} academies`}</Text>
      </View>
      <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
    </Pressable>
  );
}

/** The way in to match video, tracker numbers and permission for both, once the club uses them or the person works with a team. */
function MediaCard() {
  const c = useThemeColors();
  const router = useRouter();
  const summary = useMediaSummary();
  return summary?.shown ? (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/academy/area", params: { academyId: MEDIA, screen: "home" } })} className="mt-stack min-h-[56px] flex-row items-center gap-item rounded-control bg-card px-item py-stack active:bg-secondary">
      <SymbolView {...symbolProps("video")} size={24} tintColor={c.primary} />
      <View className="flex-1">
        <Text className="text-[17px] leading-[22px] text-foreground">Video and numbers</Text>
        {summary.waiting > 0 ? <Text className="text-[13px] leading-[18px] text-muted-foreground">Your answer is needed</Text> : null}
      </View>
      <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
    </Pressable>
  ) : null;
}

/** The way in to an academy's joining form, for each player it isn't finished for. */
function JoiningCard() {
  const c = useThemeColors();
  const router = useRouter();
  const summary = useMediaSummary();
  return summary?.joining.map((joiner) => (
    <Pressable key={joiner.player} accessibilityRole="button" onPress={() => router.push({ pathname: "/academy/area", params: { academyId: MEDIA, screen: "joining", id: joiner.player } })} className="mt-stack min-h-[56px] flex-row items-center gap-item rounded-control bg-card px-item py-stack active:bg-secondary">
      <SymbolView {...symbolProps("list.bullet.clipboard", { android: "assignment" })} size={24} tintColor={c.primary} />
      <View className="flex-1">
        <Text className="text-[17px] leading-[22px] text-foreground">{`Joining form for ${joiner.name}`}</Text>
        <Text className="text-[13px] leading-[18px] text-muted-foreground">{`${joiner.left} ${joiner.left === 1 ? "thing" : "things"} to do`}</Text>
      </View>
      <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
    </Pressable>
  ));
}

/** The way in to what an academy has sent this person. It isn't there until something has been. */
function NoticesCard() {
  const c = useThemeColors();
  const router = useRouter();
  const summary = useMediaSummary();
  return summary?.notices ? (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/academy/area", params: { academyId: MEDIA, screen: "notices" } })} className="mt-stack min-h-[56px] flex-row items-center gap-item rounded-control bg-card px-item py-stack active:bg-secondary">
      <SymbolView {...symbolProps("bell")} size={24} tintColor={c.primary} />
      <View className="flex-1">
        <Text className="text-[17px] leading-[22px] text-foreground">Notices</Text>
        <Text className="text-[13px] leading-[18px] text-muted-foreground">{summary.newNotices > 0 ? `${summary.newNotices} to read` : "All read"}</Text>
      </View>
      <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
    </Pressable>
  ) : null;
}

/** The first screen: what needs an answer, the person's players, what is coming and how the last games went. */
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const c = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  const { data: trips } = useTrips(60_000);
  const { status, me, team, selectTeam, upcoming, results, family, refresh, refreshing, refreshIfStale, now } = useClub();
  const [child, setChild] = useState<string | null>(null);
  const chosenChild = family?.children.find((entry) => entry.id === child) ?? null;
  const chosen = chosenChild?.playerIds ?? null;
  const { first: toAnswer, rest } = useReplies(family, chosen);
  const top = (Platform.OS === "ios" ? 0 : insets.top) + space.inset;

  useFocusEffect(
    useCallback(() => {
      refreshIfStale();
    }, [refreshIfStale]),
  );
  const pulled = () => {
    void refresh().then((ok) => {
      if (!ok) toast.show({ message: "Couldn't refresh. Check your connection." });
    });
  };

  let body;
  // The family's screen stays while another team is read for the other tabs.
  if (status === "loading" && !family) {
    body = <ListSkeleton />;
  } else if ((status !== "ready" && !family) || !me) {
    body = <LoadFailed what="your team" unavailable={status === "unavailable"} onRetry={pulled} />;
  } else if (!team) {
    body = (
      <>
        <View className="mb-group px-margin">
          <AcademyCard />
          <JoiningCard />
          <NoticesCard />
          <MediaCard />
        </View>
        <GettingStarted onCheck={pulled} />
      </>
    );
  } else {
    const first = me.name.includes("@") ? null : me.name.split(" ")[0]!;
    const owed = upcoming.reduce((sum, fixture) => sum + fixture.replies.filter((reply) => reply.going === null).length, 0);
    // Every player linked to this account, whichever team is chosen, with the chosen team's first.
    const mine = me.players.filter((player) => !chosen || chosen.includes(player.id)).sort((a, b) => Number(b.teamId === team.id) - Number(a.teamId === team.id));
    const severalTeams = new Set(me.players.map((player) => player.teamId)).size > 1;
    const teamOf = (teamId: string) => (severalTeams ? (me.teams.find((option) => option.id === teamId)?.name ?? null) : null);
    const today = storedDay(now);
    const trip = trips?.trips.filter((entry) => entry.endsOn >= today && entry.status === "shared").at(-1) ?? null;
    const ownTrips = familyTrips(trips?.trips ?? [], today, chosen);
    const owes = (entry: (typeof ownTrips)[number]) => owedOn(entry, today, chosen).length;
    const coming = together(upcoming, teamTrips(trips?.trips ?? [], team.id, me.teams.map((option) => option.id)).filter((entry) => entry.status === "shared" && entry.endsOn >= today), today);
    const actions: Action[] = team.isStaff
      ? [
          { symbol: "plus", label: "Add event", to: "/event/edit" },
          { symbol: "calendar", label: "Calendar", to: "/calendar" },
          { symbol: "shippingbox", label: "Kit", to: "/team/kit-issued" },
          { symbol: "gearshape", label: "Settings", to: "/team-settings" },
        ]
      : [
          { symbol: "calendar", label: "Calendar", to: "/calendar" },
          { symbol: "person.3", label: "Squad", to: "/squad" },
          { symbol: "house", label: "Clubs", to: "/clubs" },
          { symbol: "person.circle", label: "Account", to: "/edit-profile" },
        ];
    const teamCard = (
        <View className="mt-inset min-h-[64px] flex-row items-center gap-item rounded-control bg-card px-item py-stack" style={{ zIndex: 1 }}>
          <Face name={team.name} photo={team.logoUrl} size={40} />
          <View className="flex-1">
            <Text className="text-[17px] font-semibold leading-[22px] text-foreground" numberOfLines={1}>
              {team.name}
            </Text>
            <Text className="text-[13px] leading-[18px] text-muted-foreground">{team.role}</Text>
          </View>
          {me.teams.length > 1 ? (
            <MenuButton label="Change" actions={me.teams.filter((option) => option.id !== team.id).map((option) => ({ label: option.name, onPress: () => selectTeam(option.id) }))} />
          ) : null}
        </View>
    );
    const owedLine = (
        <Pressable
          accessibilityRole={owed > 0 ? "button" : undefined}
          accessible
          disabled={owed === 0}
          onPress={() => router.push("/fixtures")}
          className="mt-stack min-h-[56px] flex-row items-center gap-item rounded-control bg-card px-item active:bg-secondary"
        >
          <SymbolView {...symbolProps(owed > 0 ? "bell.badge" : "checkmark.circle.fill")} size={26} tintColor={owed > 0 ? c.primary : c.success} />
          <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{owed > 0 ? `${owed} ${owed === 1 ? "reply" : "replies"} needed` : me.teams.length > 1 ? `All replies in for ${team.name}` : "All replies in"}</Text>
          {owed > 0 ? <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} /> : null}
        </Pressable>
    );
    body = (
      <View className="px-margin">
        <View className="flex-row items-end gap-item">
          <View className="flex-1">
            <Text className="text-[15px] leading-[20px] text-muted-foreground">{longDay(now, new Date(0))}</Text>
            <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {first ? `HELLO, ${first.toUpperCase()}` : "WELCOME"}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Your details" onPress={() => router.push("/edit-profile")} className="mb-inline active:opacity-70">
            <Face name={me.name} photo={me.avatarUrl} size={48} />
          </Pressable>
        </View>

        {/* Above what follows, so the team menu opens over it. */}
        {family ? null : teamCard}
        {family ? (
          <>
            {family.children.length > 1 ? (
              <ChildPicker
                children={family.children}
                chosen={chosenChild?.id ?? null}
                onChoose={(next) => {
                  setChild(next?.id ?? null);
                  // The other tabs follow the child.
                  const theirs = family.players.filter((player) => next?.playerIds.includes(player.id)).map((player) => player.teamId);
                  if (theirs[0] && !theirs.includes(team.id)) selectTeam(theirs[0]);
                }}
              />
            ) : null}
            <SameChild family={family} onChanged={() => void refresh()} />
            <WaitingLine family={family} chosen={chosen} trips={ownTrips.reduce((sum, entry) => sum + owes(entry), 0)} />
            <FamilyNeeds family={family} chosen={chosen} events={toAnswer} trips={ownTrips.filter((entry) => owes(entry) > 0)} />
          </>
        ) : (
          owedLine
        )}

        {mine.length > 0 ? (
          <>
            <Heading>{mine.length > 1 ? "YOUR PLAYERS" : "YOUR PLAYER"}</Heading>
            <View className="flex-row flex-wrap gap-stack">
              {mine.map((player) => (
                <Pressable
                  key={player.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${[player.name, `number ${player.squadNumber}`, teamOf(player.teamId)].filter(Boolean).join(", ")}. Open their profile`}
                  onPress={() => router.push({ pathname: "/player/[id]", params: { id: player.id } })}
                  // With several teams each has a row to itself, so the team's name fits.
                  className={`min-h-[52px] max-w-full flex-row items-center gap-stack rounded-full bg-card py-1 pl-1 pr-inset active:bg-secondary ${severalTeams ? "w-full" : ""}`}
                >
                  <Face name={player.name} photo={player.photoUrl ?? null} size={44} />
                  <View className={severalTeams ? "flex-1" : "shrink"}>
                    <Text numberOfLines={1} className="text-[17px] font-semibold leading-[22px] text-foreground">
                      {player.name}
                    </Text>
                    {teamOf(player.teamId) ? (
                      <Text numberOfLines={1} className="text-[13px] leading-[16px] text-muted-foreground">
                        {teamOf(player.teamId)}
                      </Text>
                    ) : null}
                  </View>
                  <Text className="font-display text-[20px] leading-[24px] text-primary">{player.squadNumber}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {family && family.players.length > 1 ? (
          <Button variant="ghost" className="mt-stack" onPress={() => router.push("/family")}>
            One child in more than one team?
          </Button>
        ) : null}
        {family && me.teams.length > 1 ? <View className="mt-group" style={{ zIndex: 1 }}>{teamCard}</View> : null}
        <View className="mt-group flex-row gap-stack">
          {actions.map((action) => (
            <Pressable
              key={action.label}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              onPress={() => router.push(action.to)}
              className="min-h-[76px] flex-1 items-center justify-center gap-inline rounded-control bg-card px-[2px] active:bg-secondary"
            >
              <SymbolView {...symbolProps(action.symbol)} size={26} tintColor={c.primary} />
              <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="text-[12px] font-semibold leading-[16px] text-foreground">
                {action.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <AcademyCard />
        <JoiningCard />
        <NoticesCard />
        <MediaCard />

        {trips && (trips.trips.length > 0 || trips.teams.length > 0) ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/trips")}
            className="mt-stack min-h-[56px] flex-row items-center gap-item rounded-control bg-card px-item py-stack active:bg-secondary"
          >
            <SymbolView {...symbolProps("bus")} size={24} tintColor={c.primary} />
            <View className="flex-1">
              <Text className="text-[17px] leading-[22px] text-foreground">Trips away</Text>
              {trip ? <Text className="text-[13px] leading-[18px] text-muted-foreground">{`${trip.name}, ${dayWords(trip.startsOn)}${ownTrips.some(owes) ? ". Reply needed" : ""}`}</Text> : null}
            </View>
            <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
          </Pressable>
        ) : null}

        {family ? (
          <FamilyWeek family={family} chosen={chosen} events={rest} trips={ownTrips.filter((entry) => owes(entry) === 0)} today={today} onPast={() => router.push("/past")} />
        ) : (
          <>
        <Heading>COMING UP</Heading>
        <View className="gap-stack">
          {coming.slice(0, 3).map(({ event, trip: away }) => (away ? <TripCard key={away.id} trip={away} /> : <EventCard key={event.id} fixture={event} />))}
          {coming.length === 0 ? <Text className="text-[17px] leading-[22px] text-muted-foreground">Nothing yet. New matches and training appear here.</Text> : null}
          {coming.length > 3 ? (
            <Button variant="tinted" onPress={() => router.push("/fixtures")}>
              Full schedule
            </Button>
          ) : null}
        </View>

        {results.length > 0 ? (
          <>
            <Heading>RECENT RESULTS</Heading>
            <View className="gap-stack">
              {results.slice(0, 5).map((event) => (
                <ResultCard key={event.id} event={event} />
              ))}
              <Button variant="tinted" onPress={() => router.push("/past")}>
                All past events
              </Button>
            </View>
          </>
        ) : null}
          </>
        )}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <ReminderPrimer />
      <LinearGradient pointerEvents="none" colors={[`${c.primary}38`, `${c.primary}00`]} style={[StyleSheet.absoluteFill, { height: 360 }]} />
      <ScrollView
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pulled} tintColor={c.primary} />}
        contentContainerStyle={[readable, { paddingTop: top, paddingBottom: clearance + space.group }]}
      >
        {body}
      </ScrollView>
    </View>
  );
}
