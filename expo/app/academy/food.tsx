import { useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";

import { CareScreen } from "@/components/CareScreen";
import { Disclosure } from "@/components/Disclosure";
import { momentWords } from "@/lib/academy-care";

/** The academy's food guides, as its nutritionist approved them. */
export default function FoodScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  return (
    <CareScreen playerId={playerId} title="FOOD">
      {(care) => (
        <View className="mt-group">
          {care.food.length === 0 ? <Text className="text-[17px] leading-[22px] text-muted-foreground">No guides yet.</Text> : null}
          {care.food.map((guide) => (
            <Disclosure key={guide.id} label={guide.title} {...(momentWords[guide.moment] ? { detail: momentWords[guide.moment] } : {})}>
              <Text className="text-[17px] leading-[24px] text-foreground">{guide.body}</Text>
              <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">
                Approved by {guide.approvedBy}, {guide.qualification}. General advice: follow your own doctor or dietitian first.
              </Text>
            </Disclosure>
          ))}
        </View>
      )}
    </CareScreen>
  );
}
