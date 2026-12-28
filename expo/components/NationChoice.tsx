import { Text, View } from "react-native";

import { Picks } from "@/components/CareScreen";

const NATIONS = [
  { value: "scotland", label: "Scotland" },
  { value: "england", label: "England" },
  { value: "wales", label: "Wales" },
  { value: "northern_ireland", label: "Northern Ireland" },
] as const;
export type ClubNation = (typeof NATIONS)[number]["value"];

/** Which association a club plays under. It decides the heading limits and the playing formats suggested for each age. */
export function NationChoice({ value, onChange }: { value: ClubNation | null; onChange: (nation: ClubNation) => void }) {
  return (
    <View>
      <Text className="mb-stack text-[15px] font-semibold leading-[20px] text-foreground">Nation</Text>
      <Picks label="Nation" options={[...NATIONS]} value={value} onChange={onChange} />
      <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">Go by the association the club plays under. It sets the heading limits and playing formats.</Text>
    </View>
  );
}
