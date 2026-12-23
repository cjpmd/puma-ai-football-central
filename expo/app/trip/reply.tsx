import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { FormScreen, Heading, Problem } from "@/components/FormScreen";
import { DateField } from "@/components/native";
import { body, small, Tick, useTripSave, WithTrip } from "@/components/trip/parts";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { dayWords, storedDay } from "@/lib/academy";
import { atTime } from "@/lib/format";
import type { Trip, TripDetails } from "@/lib/trip-words";

const blank: TripDetails = { treatmentOk: null, contactOneName: null, contactOnePhone: null, contactTwoName: null, contactTwoPhone: null, medical: null, dietary: null, passportUntil: null };

function Form({ trip, own }: { trip: Trip; own: Trip["own"][number] }) {
  const { busy, problem, setProblem, save } = useTripSave(trip.id);
  const [going, setGoing] = useState(own.going);
  const [form, setForm] = useState<TripDetails>(own.reply ?? blank);
  const set = (part: Partial<TripDetails>) => setForm((now) => ({ ...now, ...part }));
  const line = (label: string, key: "contactOneName" | "contactOnePhone" | "contactTwoName" | "contactTwoPhone") => (
    <Field label={label} value={form[key] ?? ""} maxLength={key.endsWith("Phone") ? 40 : 120} {...(key.endsWith("Phone") ? { keyboardType: "phone-pad" as const } : {})} onChangeText={(text) => set({ [key]: text })} />
  );
  const send = () => {
    if (going === null) return;
    if (going && (!form.contactOneName?.trim() || !form.contactOnePhone?.trim())) return setProblem("Add someone to call, with their phone number.");
    if (going && form.treatmentOk === null) return setProblem("Answer the question about urgent treatment.");
    if (going && trip.abroad && !form.passportUntil) return setProblem("Add the date the passport runs out.");
    void save({ kind: "reply", reply: { playerId: own.playerId, going, details: going ? form : null } }, "Reply sent");
  };
  return (
    <FormScreen title={`IS ${own.name.toUpperCase()} GOING?`}>
      <View className="mt-group rounded-card bg-card px-inset py-stack">
        <Tick label="Going" on={going === true} onChange={() => setGoing(true)} />
        <Tick label="Not going" on={going === false} onChange={() => setGoing(false)} />
      </View>
      {going ? (
        <>
          <Heading>WHO TO CALL IN AN EMERGENCY</Heading>
          <View className="gap-inset">
            {line("First contact", "contactOneName")}
            {line("First contact's phone", "contactOnePhone")}
            {line("Second contact", "contactTwoName")}
            {line("Second contact's phone", "contactTwoPhone")}
          </View>
          <Heading>HEALTH AND FOOD</Heading>
          <View className="gap-inset">
            <Field label="Conditions, allergies and medicines" hint="Include doses and times. Leave empty if there are none." value={form.medical ?? ""} maxLength={2000} multiline className="min-h-[100px]" style={{ textAlignVertical: "top" }} onChangeText={(medical) => set({ medical })} />
            <Field label="Food needs" value={form.dietary ?? ""} maxLength={1000} multiline className="min-h-[76px]" style={{ textAlignVertical: "top" }} onChangeText={(dietary) => set({ dietary })} />
          </View>
          <Text className={`mt-group ${body}`}>If {own.name} needs urgent treatment and nobody can reach you, may staff agree to it?</Text>
          <View className="mt-stack rounded-card bg-card px-inset py-stack">
            <Tick label="Yes, they may agree" on={form.treatmentOk === true} onChange={() => set({ treatmentOk: true })} />
            <Tick label="No, keep trying me" on={form.treatmentOk === false} onChange={() => set({ treatmentOk: false })} />
          </View>
          {trip.abroad ? (
            <>
              <Heading>PASSPORT</Heading>
              {form.passportUntil ? (
                <DateField label="Runs out on" value={atTime(form.passportUntil, null)} onChange={(day) => set({ passportUntil: storedDay(day) })} />
              ) : (
                <Button variant="tinted" onPress={() => set({ passportUntil: storedDay(new Date()) })}>Add the date it runs out</Button>
              )}
              {form.passportUntil && form.passportUntil < trip.endsOn ? <Problem>This date is before the trip ends. Check it, or renew the passport.</Problem> : null}
              <Text className={`mt-stack ${small}`}>You're due home on {dayWords(trip.endsOn)}. Some countries ask for several months beyond that, so check their rules.</Text>
            </>
          ) : null}
          <Text className={`mt-group ${small}`}>Only the coaches, physio and wellbeing staff looking after players can read this. It is deleted 28 days after the trip.</Text>
        </>
      ) : null}
      <Problem>{problem}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy || going === null} onPress={send}>
        {busy ? "Sending…" : "Send reply"}
      </Button>
    </FormScreen>
  );
}

export default function TripReplyScreen() {
  const { id, playerId } = useLocalSearchParams<{ id: string; playerId: string }>();
  return (
    <WithTrip id={id} title="REPLY">
      {({ trip }) => {
        const own = trip.own.find((entry) => entry.playerId === playerId);
        return own ? <Form trip={trip} own={own} /> : <FormScreen title="REPLY"><Text className={`mt-group ${body}`}>This player is no longer on the trip.</Text></FormScreen>;
      }}
    </WithTrip>
  );
}
