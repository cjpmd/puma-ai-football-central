import { Pressable, ScrollView, Text, View } from "react-native";

import { Input } from "@/components/ui/Input";
import type { Drill } from "@/lib/drills";
import { space } from "@/lib/theme";

/** What a drill is, in a line under its name. */
export const drillLine = (drill: Drill) => [drill.mine ? "My drill" : null, drill.ageGroup, drill.minutes ? `${drill.minutes} min` : null, drill.board ? "Animated" : null, drill.hasVideo ? "Video" : null, ...drill.tags.map((tag) => tag.name)].filter(Boolean).join(" · ") || "Drill";

interface DrillFinderProps {
  drills: Drill[];
  search: string;
  onSearch: (text: string) => void;
  tag: string | null;
  onTag: (tag: string | null) => void;
  /** Offers "My drills", which works together with a type. */
  mine?: { on: boolean; onChange: (on: boolean) => void } | undefined;
}

/** Search, and the library's subjects on one line that slides sideways, however many there are. */
export function DrillFinder({ drills, search, onSearch, tag, onTag, mine }: DrillFinderProps) {
  const tags = [...new Map(drills.flatMap((drill) => drill.tags).map((entry) => [entry.id, entry])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const chip = (key: string, name: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      className={`min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-4 ${on ? "bg-primary" : "bg-secondary active:bg-primary/15"}`}
    >
      <Text className={on ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{name}</Text>
    </Pressable>
  );
  return (
    <View>
      <Input className="mx-margin" accessibilityLabel="Search drills" value={search} onChangeText={onSearch} placeholder="Search drills" returnKeyType="search" autoCorrect={false} />
      {tags.length > 0 || mine ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.stack, paddingHorizontal: space.margin, paddingVertical: space.item }}>
          {mine ? chip("mine", "My drills", mine.on, () => mine.onChange(!mine.on)) : null}
          {mine ? <View className="my-stack w-px bg-border" /> : null}
          {[{ id: null, name: mine ? "All types" : "All" }, ...tags].map((entry) => chip(entry.id ?? "all", entry.name, tag === entry.id, () => onTag(tag === entry.id ? null : entry.id)))}
        </ScrollView>
      ) : null}
    </View>
  );
}
