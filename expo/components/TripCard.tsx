import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { DayBlock } from "@/components/ResultCard";
import { dayWords, storedDay } from "@/lib/academy";
import { useClub } from "@/lib/club";
import { kindColour } from "@/lib/event-kinds";
import { atTime } from "@/lib/format";
import { owedOn, standing, type TripLine } from "@/lib/trip-list";

const dates = (trip: TripLine) => (trip.startsOn === trip.endsOn ? dayWords(trip.startsOn) : `${dayWords(trip.startsOn)} to ${dayWords(trip.endsOn)}`);

/** A trip among events. Each of the person's players who needs a reply has a button that opens the form for them. */
export function TripCard({ trip, chosen = null }: { trip: TripLine; /** Only this child's players, when one is picked. */ chosen?: readonly string[] | null }) {
  const { now } = useClub();
  const today = storedDay(now);
  const owed = owedOn(trip, today, chosen);
  const state = standing(trip, today);
  return (
    <View className="rounded-control bg-card p-item">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Trip, ${trip.name}, ${dates(trip)}. ${owed.length ? "Reply needed. " : ""}Open`}
        onPress={() => router.push({ pathname: "/trip/[id]", params: { id: trip.id } })}
        className="flex-row gap-item active:opacity-70"
      >
        <DayBlock date={atTime(trip.startsOn, null)} />
        <View className="w-[4px] self-stretch rounded-full" style={{ backgroundColor: kindColour.trip }} />
        <View className="flex-1">
          <Text className="text-[17px] font-semibold leading-[22px] text-foreground" numberOfLines={1}>
            {trip.name}
          </Text>
          <Text className="text-[15px] leading-[20px] text-foreground">{dates(trip)}</Text>
          <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
            {["Trip", trip.destination, trip.teamName].join(" · ")}
          </Text>
          {state ? <Text className="text-[13px] leading-[18px] text-muted-foreground">{state}</Text> : null}
        </View>
      </Pressable>
      {owed.map((player) => (
        <Pressable
          key={player.playerId}
          accessibilityRole="button"
          onPress={() => router.push({ pathname: "/trip/reply", params: { id: trip.id, playerId: player.playerId } })}
          className="mt-stack min-h-[44px] items-center justify-center rounded-control bg-primary px-inset active:opacity-70"
        >
          <Text className="text-[15px] font-semibold leading-[20px] text-primary-foreground">{`Reply for ${player.name}`}</Text>
        </Pressable>
      ))}
      {owed.length && trip.replyBy ? <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">{`Reply by ${dayWords(trip.replyBy)}`}</Text> : null}
    </View>
  );
}
