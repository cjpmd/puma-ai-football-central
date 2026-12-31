import * as Linking from "expo-linking";
import { Text, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { type Gathering, linkLabel, linkSite, raisedWords } from "@/lib/gatherings";

/** What a social or a fundraiser costs, how the money is going, and the way to pay. */
export function GatheringCard({ type, gathering }: { type: string; gathering: Gathering }) {
  const toast = useToast();
  const { cost, link, raisingFor, target, raised } = gathering;
  const progress = raisedWords(gathering);
  if (!cost && !link && !raisingFor && !progress) return null;
  return (
    <View className="mt-inset gap-stack rounded-card bg-card p-inset">
      {raisingFor ? (
        <View accessible>
          <Text className="text-[13px] leading-[18px] text-muted-foreground">Raising money for</Text>
          <Text className="text-[17px] leading-[22px] text-foreground">{raisingFor}</Text>
        </View>
      ) : null}
      {progress ? (
        <View accessible accessibilityLabel={progress}>
          <Text className="font-display text-[28px] leading-[34px] text-foreground">{progress}</Text>
          {target !== null && raised !== null ? (
            <View className="mt-inline h-[6px] overflow-hidden rounded-full bg-secondary">
              <View className="h-full rounded-full bg-success" style={{ width: `${Math.min(100, (raised / target) * 100)}%` }} />
            </View>
          ) : null}
        </View>
      ) : null}
      {cost ? (
        <View accessible>
          <Text className="text-[13px] leading-[18px] text-muted-foreground">Cost</Text>
          <Text className="text-[17px] leading-[22px] text-foreground">{cost}</Text>
        </View>
      ) : null}
      {link ? (
        <View>
          <Button
            variant="tinted"
            className="mt-inline min-h-[52px]"
            accessibilityRole="link"
            onPress={() => void Linking.openURL(link).catch(() => toast.show({ message: "That page couldn't be opened on this phone." }))}
          >
            {linkLabel(type)}
          </Button>
          <Text className="mt-inline text-center text-[13px] leading-[18px] text-muted-foreground">{linkSite(link)}</Text>
        </View>
      ) : null}
    </View>
  );
}
