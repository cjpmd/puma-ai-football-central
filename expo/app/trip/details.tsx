import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { FormScreen, Heading, Problem } from "@/components/FormScreen";
import { DateField, Toggle } from "@/components/native";
import { small, Tick, useTripSave, WithTrip } from "@/components/trip/parts";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { storedDay } from "@/lib/academy";
import { addTrip } from "@/lib/api.gen";
import { atTime } from "@/lib/format";
import { reasonOrSignal } from "@/lib/problem";
import type { Trip, TripPlan } from "@/lib/trip-words";
import { useTrips } from "@/lib/trips";

const planOf = (trip: Trip): TripPlan => ({
  name: trip.name, destination: trip.destination, startsOn: trip.startsOn, endsOn: trip.endsOn, abroad: trip.abroad, replyBy: trip.replyBy,
  stayName: trip.stayName, stayAddress: trip.stayAddress, stayPhone: trip.stayPhone, officerName: trip.officerName, officerPhone: trip.officerPhone,
  homeContactName: trip.homeContactName, homeContactPhone: trip.homeContactPhone, kitList: trip.kitList, info: trip.info,
});

function Form({ start, isNew, busy, problem, onSave }: { start: TripPlan; isNew: boolean; busy: boolean; problem: string | null; onSave: (plan: TripPlan) => void }) {
  const [plan, setPlan] = useState(start);
  const set = (part: Partial<TripPlan>) => setPlan((now) => ({ ...now, ...part }));
  const line = (label: string, key: "stayName" | "stayAddress" | "stayPhone" | "officerName" | "officerPhone" | "homeContactName" | "homeContactPhone", maxLength: number, hint?: string) => (
    <Field label={label} value={plan[key] ?? ""} maxLength={maxLength} hint={hint} {...(key.endsWith("Phone") ? { keyboardType: "phone-pad" as const } : {})} onChangeText={(text) => set({ [key]: text })} />
  );
  return (
    <>
      <View className="mt-group gap-inset">
        <Field label="Name" value={plan.name} maxLength={120} placeholder="Easter tournament" onChangeText={(name) => set({ name })} />
        <Field label="Where to" value={plan.destination} maxLength={200} onChangeText={(destination) => set({ destination })} />
        <DateField label="First day" value={atTime(plan.startsOn, null)} onChange={(day) => { const startsOn = storedDay(day); set({ startsOn, ...(startsOn > plan.endsOn ? { endsOn: startsOn } : {}) }); }} />
        <DateField label="Last day" value={atTime(plan.endsOn, null)} onChange={(day) => set({ endsOn: storedDay(day) })} />
        <Toggle label="This trip is abroad" detail="Families are asked when passports run out" value={plan.abroad} onChange={(abroad) => set({ abroad })} />
        <Toggle label="Ask for replies by a date" value={plan.replyBy !== null} onChange={(on) => set({ replyBy: on ? plan.startsOn : null })} />
        {plan.replyBy ? <DateField label="Reply by" value={atTime(plan.replyBy, null)} onChange={(day) => set({ replyBy: storedDay(day) })} /> : null}
      </View>
      <Heading>WHO TO CALL</Heading>
      <View className="gap-inset">
        {line("Wellbeing officer", "officerName", 120)}
        {line("Wellbeing officer's phone", "officerPhone", 40)}
        {line("Contact at home", "homeContactName", 120, "Someone not on the trip, who can reach every family.")}
        {line("Home contact's phone", "homeContactPhone", 40)}
      </View>
      <Heading>WHERE YOU'RE STAYING</Heading>
      <View className="gap-inset">
        {line("Hotel or hostel", "stayName", 200)}
        {line("Address", "stayAddress", 400)}
        {line("Hotel's phone", "stayPhone", 40)}
      </View>
      <Heading>FOR FAMILIES</Heading>
      <View className="gap-inset">
        <Field label="What to bring" hint="One thing on each line." value={plan.kitList ?? ""} maxLength={3000} multiline className="min-h-[120px]" style={{ textAlignVertical: "top" }} onChangeText={(kitList) => set({ kitList })} />
        <Field label="Anything else they should know" value={plan.info ?? ""} maxLength={5000} multiline className="min-h-[100px]" style={{ textAlignVertical: "top" }} onChangeText={(info) => set({ info })} />
      </View>
      <Problem>{problem}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy || !plan.name.trim() || !plan.destination.trim()} onPress={() => onSave(plan)}>
        {busy ? "Saving…" : isNew ? "Start planning" : "Save details"}
      </Button>
    </>
  );
}

function Change({ id, trip }: { id: string; trip: Trip }) {
  const { busy, problem, save } = useTripSave(id);
  return (
    <FormScreen title="TRIP DETAILS">
      <Form start={planOf(trip)} isNew={false} busy={busy} problem={problem} onSave={(plan) => void save({ kind: "change", change: { kind: "plan", plan } }, "Details saved")} />
    </FormScreen>
  );
}

function Start() {
  const router = useRouter();
  const { data } = useTrips();
  const teams = data?.teams ?? [];
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [today] = useState(() => storedDay(new Date()));
  const team = chosen ?? (teams.length === 1 ? teams[0]!.id : null);
  const create = async (plan: TripPlan) => {
    if (!team) return setProblem("Choose a team first.");
    setBusy(true);
    setProblem(null);
    try {
      const { id } = await addTrip({ teamId: team, plan });
      router.replace({ pathname: "/trip/[id]", params: { id } });
    } catch (error) {
      setProblem(`Not saved. ${reasonOrSignal(error)}.`);
      setBusy(false);
    }
  };
  return (
    <FormScreen title="PLAN A TRIP">
      <Text className={`mt-stack ${small}`}>Families see nothing until you share it.</Text>
      {teams.length > 1 ? (
        <View className="mt-group rounded-card bg-card px-inset py-stack">
          {teams.map((entry) => <Tick key={entry.id} label={entry.club ? `${entry.name} (${entry.club})` : entry.name} on={entry.id === team} onChange={() => setChosen(entry.id)} />)}
        </View>
      ) : null}
      <Form
        start={{ name: "", destination: "", startsOn: today, endsOn: today, abroad: false, replyBy: null, stayName: null, stayAddress: null, stayPhone: null, officerName: null, officerPhone: null, homeContactName: null, homeContactPhone: null, kitList: null, info: null }}
        isNew
        busy={busy}
        problem={problem}
        onSave={(plan) => void create(plan)}
      />
    </FormScreen>
  );
}

/** Starts a trip, or changes the details of one. */
export default function TripDetailsScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id ? <WithTrip id={id} title="TRIP DETAILS">{({ trip }) => <Change id={id} trip={trip} />}</WithTrip> : <Start />;
}
