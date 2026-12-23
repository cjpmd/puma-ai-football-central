import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { FormScreen, Heading, Problem } from "@/components/FormScreen";
import { body, Call, small, useTripSave, WithTrip } from "@/components/trip/parts";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { dayWords } from "@/lib/academy";
import type { Trip, TripPerson } from "@/lib/trip-words";

function Person({ trip, person }: { trip: Trip; person: TripPerson }) {
  const { busy, problem, save } = useTripSave(trip.id);
  const [room, setRoom] = useState(person.room ?? "");
  const { details } = person;
  return (
    <FormScreen title={person.name.toUpperCase()}>
      <Text className={`mt-stack ${body}`}>{person.going === null ? "The family hasn't replied." : person.going ? "Going" : "Not going"}</Text>
      {person.repliedBy && person.repliedAt ? <Text className={small}>Answered by {person.repliedBy}, {dayWords(person.repliedAt)}</Text> : null}
      {person.going && trip.abroad && person.passportOk !== true ? (
        <Text className="mt-inset text-[17px] font-semibold leading-[22px] text-destructive">{person.passportOk === false ? "The passport runs out before you're home." : "No passport date was given."}</Text>
      ) : null}
      {person.going && details ? (
        <>
          <Heading>HEALTH AND FOOD</Heading>
          <View className="gap-stack rounded-card bg-card p-inset">
            <Text className={body}>{details.medical || "No health needs given."}</Text>
            <Text className={body}>{details.dietary || "No food needs given."}</Text>
            <Text className={details.treatmentOk ? body : "text-[17px] font-semibold leading-[24px] text-destructive"}>
              {details.treatmentOk ? "Staff may agree to urgent treatment if the family can't be reached." : details.treatmentOk === false ? "Staff may not agree to treatment. Keep calling the family." : "The question about urgent treatment wasn't answered."}
            </Text>
          </View>
          <Heading>WHO TO CALL</Heading>
          <View className="rounded-card bg-card px-inset py-stack">
            <Call what="First contact" name={details.contactOneName} phone={details.contactOnePhone} />
            <Call what="Second contact" name={details.contactTwoName} phone={details.contactTwoPhone} />
          </View>
        </>
      ) : person.going && !trip.cares ? (
        <Text className={`mt-inset ${small}`}>Health and contact details are only shown to the staff looking after players.</Text>
      ) : null}
      {person.going === false ? null : (
        <View className="mt-group gap-inset">
          <Field label="Room" value={room} maxLength={60} onChangeText={setRoom} />
          <Problem>{problem}</Problem>
          <Button disabled={busy || room.trim() === (person.room ?? "")} onPress={() => void save({ kind: "change", change: { kind: "room", playerId: person.playerId, room } }, "Room saved")}>
            {busy ? "Saving…" : "Save room"}
          </Button>
        </View>
      )}
    </FormScreen>
  );
}

export default function TripPersonScreen() {
  const { id, playerId } = useLocalSearchParams<{ id: string; playerId: string }>();
  return (
    <WithTrip id={id} title="PLAYER">
      {({ trip }) => {
        const person = trip.people?.find((entry) => entry.playerId === playerId);
        return person ? <Person trip={trip} person={person} /> : <FormScreen title="PLAYER"><Text className={`mt-group ${body}`}>This player is no longer on the trip.</Text></FormScreen>;
      }}
    </WithTrip>
  );
}
