import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { fixtureHeadline, fixturePlace } from "@/components/FixtureHero";
import { DayBlock } from "@/components/ResultCard";
import { useToast } from "@/components/ui/Toast";
import { type Fixture, type Reply, useClub } from "@/lib/club";
import { fixtureStart, longDay } from "@/lib/format";
import { success, tick } from "@/lib/haptics";

/** One person's reply on the card itself: two buttons, the chosen one filled. */
function QuickReply({ fixture, reply, named }: { fixture: Fixture; reply: Reply; named: boolean }) {
  const club = useClub();
  const toast = useToast();
  const who = reply.playerId === null ? "You" : reply.name;
  const answer = (going: boolean) => {
    if (reply.going === going) return;
    if (going) success();
    else tick();
    void club.reply(fixture.id, reply.key, going).then((saved) => {
      if (!saved) toast.show({ message: "That reply wasn't saved. Check your connection and try again." });
    });
  };
  const button = (going: boolean, label: string) => {
    const on = reply.going === going;
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        aria-checked={on}
        accessibilityLabel={`${who}: ${label}`}
        onPress={() => answer(going)}
        className={`min-h-[44px] flex-1 items-center justify-center rounded-control px-2 ${on ? (going ? "bg-success" : "bg-destructive") : "bg-secondary active:bg-border"}`}
      >
        <Text maxFontSizeMultiplier={1.4} className={`text-[15px] font-semibold leading-[20px] ${on ? "text-primary-foreground" : "text-foreground"}`}>
          {label}
        </Text>
      </Pressable>
    );
  };
  return (
    <View className="mt-stack">
      {named ? <Text className="mb-inline text-[13px] leading-[16px] text-muted-foreground">{who}</Text> : null}
      <View accessibilityRole="radiogroup" className="flex-row gap-stack">
        {button(true, "Going")}
        {button(false, "Can't make it")}
      </View>
    </View>
  );
}

/** A coming event on its own card: its day, a bar that shows where the replies stand, and the replies themselves. */
export function EventCard({ fixture, team: ownTeam = null, note = null }: { fixture: Fixture; /** Something to know before replying. */ note?: string | null; /** Named where several teams are listed together. */ team?: string | null }) {
  const { now } = useClub();
  const team = fixture.squad ? `Called up to ${fixture.squad}` : ownTeam;
  const start = fixtureStart(fixture);
  const title = fixtureHeadline(fixture);
  const replies = fixture.replies;
  const owed = replies.some((reply) => reply.going === null);
  const going = replies.some((reply) => reply.going === true);
  const bar = replies.length === 0 ? "bg-border" : owed ? "bg-primary" : going ? "bg-success" : "bg-destructive";
  const when = [longDay(start, now), fixture.startTime].filter(Boolean).join(" at ");
  return (
    <View className="rounded-control bg-card p-item">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${team ? `${team}, ` : ""}${when}. ${owed ? "Reply needed. " : ""}Open`}
        onPress={() => router.push({ pathname: "/event/[id]", params: { id: fixture.id } })}
        className="flex-row gap-item active:opacity-70"
      >
        <DayBlock date={start} />
        <View className={`w-[4px] self-stretch rounded-full ${bar}`} />
        <View className="flex-1">
          <Text className="text-[17px] font-semibold leading-[22px] text-foreground" numberOfLines={1}>
            {title}
          </Text>
          <Text className="text-[15px] leading-[20px] text-foreground" numberOfLines={2}>
            {when}
          </Text>
          <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
            {[team, fixturePlace(fixture) ?? fixture.typeLabel].filter(Boolean).join(" · ")}
          </Text>
        </View>
      </Pressable>
      {note ? <Text className="mt-stack text-[15px] font-semibold leading-[20px] text-destructive">{note}</Text> : null}
      {replies.map((reply) => (
        <QuickReply key={reply.key} fixture={fixture} reply={reply} named={replies.length > 1 || reply.playerId !== null} />
      ))}
    </View>
  );
}
