import { Text, View } from "react-native";

import { Button } from "@/components/ui/Button";

/** The shape of a fixtures or squad screen while the club's data is on its way. */
export function ListSkeleton({ hero = true }: { hero?: boolean }) {
  return (
    <View accessible accessibilityLabel="Loading" className="gap-inset px-margin">
      <View className="h-[20px] w-[160px] rounded-control bg-muted" />
      {hero ? <View className="h-[84px] w-full rounded-control bg-muted" /> : null}
      {hero ? <View className="h-[56px] w-full rounded-control bg-muted" /> : null}
      <View className="mt-group gap-item">
        {[0, 1, 2, 3].map((row) => (
          <View key={row} className="h-[52px] w-full rounded-control bg-muted" />
        ))}
      </View>
    </View>
  );
}

export function LoadFailed({ what, unavailable, onRetry }: { what: string; unavailable: boolean; onRetry: () => void }) {
  return (
    <View className="gap-item px-margin">
      <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px] text-foreground">
        {`COULDN'T LOAD ${what.toUpperCase()}`}
      </Text>
      <Text className="text-[17px] leading-[22px] text-muted-foreground">
        {unavailable ? "Your club's data can't be reached from here." : "Check your connection and try again."}
      </Text>
      {unavailable ? null : (
        <Button className="mt-stack" onPress={onRetry}>
          Try again
        </Button>
      )}
    </View>
  );
}
