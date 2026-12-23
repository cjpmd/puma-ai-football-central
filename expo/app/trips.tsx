import { useRouter } from "expo-router";
import { Text, View } from "react-native";

import { FormScreen, Heading } from "@/components/FormScreen";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Row, small } from "@/components/trip/parts";
import { Button } from "@/components/ui/Button";
import { dayWords, storedDay } from "@/lib/academy";
import type { ListTripsOutput } from "@/lib/api.gen";
import { useTrips } from "@/lib/trips";

/** Trips coming up and gone, for staff and families. */
export default function TripsScreen() {
  const router = useRouter();
  const { data, failed, reload } = useTrips();
  const today = storedDay(new Date());
  const row = (trip: ListTripsOutput["trips"][number]) => (
    <Row
      key={trip.id}
      title={trip.name}
      detail={`${trip.destination}, ${dayWords(trip.startsOn)}${trip.endsOn === trip.startsOn ? "" : ` to ${dayWords(trip.endsOn)}`}\n${trip.teamName}`}
      {...(trip.status === "cancelled"
        ? { trailing: "Cancelled", tone: "bad" as const }
        : trip.status === "draft"
          ? { trailing: "Not shared" }
          : trip.waiting > 0 && trip.endsOn >= today
            ? { trailing: trip.runs ? `${trip.waiting} to reply` : "Reply needed" }
            : {})}
      onPress={() => router.push({ pathname: "/trip/[id]", params: { id: trip.id } })}
    />
  );
  const ahead = (data?.trips ?? []).filter((trip) => trip.endsOn >= today).reverse();
  const past = (data?.trips ?? []).filter((trip) => trip.endsOn < today);
  return (
    <FormScreen title="TRIPS AWAY">
      {!data ? (
        <View className="mt-group">{failed ? <LoadFailed what="trips" unavailable={failed === "unavailable"} onRetry={() => void reload()} /> : <ListSkeleton hero={false} />}</View>
      ) : (
        <>
          {failed ? <Text className={`mt-stack ${small}`}>No connection. These are the trips saved on this phone.</Text> : null}
          <View className="mt-group rounded-card bg-card px-inset py-stack">{ahead.length > 0 ? ahead.map(row) : <Text className={`py-item ${small}`}>No trips coming up.</Text>}</View>
          {data.teams.length > 0 ? (
            <Button className="mt-inset min-h-[52px]" onPress={() => router.push("/trip/details")}>
              Plan a trip
            </Button>
          ) : null}
          {past.length > 0 ? (
            <>
              <Heading>PAST TRIPS</Heading>
              <View className="rounded-card bg-card px-inset py-stack">{past.map(row)}</View>
            </>
          ) : null}
        </>
      )}
    </FormScreen>
  );
}
