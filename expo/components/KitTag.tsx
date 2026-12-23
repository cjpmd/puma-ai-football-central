import { Text, View } from "react-native";

/** Whether kit is for playing or for the coaches, told by word and colour. */
export function KitTag({ coaching }: { coaching: boolean }) {
  return (
    <View className={`rounded-full px-[10px] py-[3px] ${coaching ? "bg-primary" : "bg-success"}`}>
      <Text maxFontSizeMultiplier={1.3} className="text-[12px] font-bold leading-[16px] text-primary-foreground">
        {coaching ? "Coaching" : "Playing"}
      </Text>
    </View>
  );
}

export function Tag({ children, strong = false }: { children: string; strong?: boolean }) {
  return (
    <View className={`rounded-full border px-[10px] py-[3px] ${strong ? "border-primary" : "border-border bg-secondary"}`}>
      <Text className="text-[13px] leading-[18px] text-foreground">{children}</Text>
    </View>
  );
}
