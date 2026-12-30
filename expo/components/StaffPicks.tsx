import { Pressable, Text, View } from "react-native";

import { Disclosure } from "@/components/Disclosure";
import { tick } from "@/lib/haptics";

interface StaffPicksProps {
  label?: string;
  people: readonly { id: string; name: string; roleLabel: string; going: boolean | null }[];
  chosen: readonly string[];
  onChange: (staff: string[]) => void;
}

/** Who from the staff is taking it: one line with their names, which opens to press each of them in or out. */
export function StaffPicks({ label = "Staff", people, chosen, onChange }: StaffPicksProps) {
  const names = people.filter((person) => chosen.includes(person.id)).map((person) => person.name);
  if (people.length === 0) return null;
  return (
    <Disclosure label={label} detail={names.length > 0 ? names.join(", ") : "Nobody put down yet"}>
      <View className="flex-row flex-wrap gap-stack">
        {people.map((person) => {
          const on = chosen.includes(person.id);
          const reply = person.going === true ? "Going" : person.going === false ? "Can't make it" : person.roleLabel;
          return (
            <Pressable
              key={person.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={`${person.name}, ${reply}`}
              onPress={() => {
                tick();
                onChange(on ? chosen.filter((id) => id !== person.id) : [...chosen, person.id]);
              }}
              className={`min-h-[48px] justify-center rounded-control px-4 ${on ? "bg-primary" : "bg-secondary active:bg-primary/15"}`}
            >
              <Text className={`text-[15px] font-semibold leading-[20px] ${on ? "text-primary-foreground" : "text-foreground"}`}>{person.name}</Text>
              <Text className={`text-[12px] leading-[15px] ${on ? "text-primary-foreground" : person.going === false ? "text-destructive" : "text-muted-foreground"}`}>{reply}</Text>
            </Pressable>
          );
        })}
      </View>
    </Disclosure>
  );
}
