import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Picks } from "@/components/CareScreen";
import { DateField, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { storedDay } from "@/lib/academy";
import type { Form } from "@/lib/academy-app";
import { asDate, asTime, chosen, toggled } from "@/lib/academy-form";
import { symbolProps } from "@/lib/symbols";
import { hairline, useThemeColors } from "@/lib/theme";

type Asked = Form["fields"][number];
interface Props {
  field: Asked;
  value: string;
  onChange: (value: string) => void;
}
const label = "mb-stack text-[15px] font-semibold leading-[20px] text-foreground";
const hint = "mt-stack text-[13px] leading-[18px] text-muted-foreground";

/** One line of a list that can be chosen. */
function Line({ text, on, role, onPress }: { text: string; on: boolean; role: "radio" | "checkbox"; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole={role} accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} className="min-h-[48px] flex-row items-center gap-item px-inset py-stack active:bg-secondary">
      <SymbolView {...symbolProps(on ? "checkmark.circle" : "circle")} size={22} tintColor={on ? c.primary : c.mutedForeground} />
      <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{text}</Text>
    </Pressable>
  );
}

/** A few short choices sit side by side. More of them, or longer ones, open as a list. */
function Choice({ field, value, onChange }: Props) {
  const c = useThemeColors();
  const [open, setOpen] = useState(false);
  const current = field.options.find((option) => option.value === value);
  if (field.options.length <= 4 && field.options.every((option) => option.label.length <= 24)) {
    return (
      <View>
        <Text className={label}>{field.label}</Text>
        <Picks label={field.label} options={field.options} value={value} onChange={onChange} />
        {field.hint ? <Text className={hint}>{field.hint}</Text> : null}
      </View>
    );
  }
  return (
    <View>
      <Text className={label}>{field.label}</Text>
      <View className="overflow-hidden rounded-control bg-input">
        <Pressable accessibilityRole="button" accessibilityLabel={`${field.label}, ${current?.label ?? "nothing chosen"}`} accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => setOpen((now) => !now)} className="min-h-[52px] flex-row items-center gap-item px-inset active:opacity-70">
          <Text className={`flex-1 text-[17px] leading-[22px] ${current ? "text-foreground" : "text-muted-foreground"}`}>{current?.label ?? "Choose"}</Text>
          <SymbolView {...symbolProps(open ? "chevron.up" : "chevron.down")} size={16} tintColor={c.mutedForeground} />
        </Pressable>
        {open ? (
          <View accessibilityRole="radiogroup" className="border-border" style={{ borderTopWidth: hairline }}>
            {field.options.map((option) => (
              <Line key={option.value} role="radio" text={option.label} on={option.value === value} onPress={() => { onChange(option.value); setOpen(false); }} />
            ))}
          </View>
        ) : null}
      </View>
      {field.hint ? <Text className={hint}>{field.hint}</Text> : null}
    </View>
  );
}

function People({ field, value, onChange }: Props) {
  const picked = chosen(value);
  const all = field.options.length > 0 && field.options.every((option) => picked.includes(option.value));
  return (
    <View>
      <Text className={label}>{`${field.label}, ${picked.length}`}</Text>
      <View className="overflow-hidden rounded-control bg-input">
        <Line role="checkbox" text="Everyone" on={all} onPress={() => onChange(all ? "" : field.options.map((option) => option.value).join(","))} />
        <View className="border-border" style={{ borderTopWidth: hairline }}>
          {field.options.map((option) => (
            <Line key={option.value} role="checkbox" text={option.label} on={picked.includes(option.value)} onPress={() => onChange(toggled(value, option.value))} />
          ))}
        </View>
      </View>
      {field.hint ? <Text className={hint}>{field.hint}</Text> : null}
    </View>
  );
}

function When({ field, value, onChange }: Props) {
  const store = (date: Date) => onChange(field.kind === "time" ? asTime(date) : storedDay(date));
  return (
    <View>
      {value ? (
        <View className="flex-row items-center gap-stack">
          <View className="flex-1">
            <DateField label={field.label} mode={field.kind === "time" ? "time" : "date"} value={asDate(field.kind, value)} onChange={store} />
          </View>
          {field.needed ? null : (
            <Button variant="ghost" accessibilityLabel={`Clear ${field.label}`} onPress={() => onChange("")}>
              Clear
            </Button>
          )}
        </View>
      ) : (
        <View className="flex-row items-center justify-between gap-item">
          <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{field.label}</Text>
          <Button variant="tinted" accessibilityLabel={`Add ${field.label}`} onPress={() => store(asDate(field.kind, ""))}>
            {field.kind === "time" ? "Add a time" : "Add a date"}
          </Button>
        </View>
      )}
      {field.hint ? <Text className={hint}>{field.hint}</Text> : null}
    </View>
  );
}

const keyboards = { number: "decimal-pad", email: "email-address", phone: "phone-pad", link: "url" } as const;

/** One question on an academy form, drawn with the control that suits it. */
export function AcademyField(props: Props) {
  const { field, value, onChange } = props;
  if (field.kind === "choice") return <Choice {...props} />;
  if (field.kind === "people") return <People {...props} />;
  if (field.kind === "date" || field.kind === "time") return <When {...props} />;
  if (field.kind === "tick") return <Toggle label={field.label} {...(field.hint ? { detail: field.hint } : {})} value={value === "yes"} onChange={(on) => onChange(on ? "yes" : "")} />;
  const keyboard = keyboards[field.kind as keyof typeof keyboards];
  const plain = field.kind === "email" || field.kind === "link";
  return (
    <Field
      label={field.label}
      value={value}
      onChangeText={onChange}
      {...(field.hint ? { hint: field.hint } : {})}
      {...(field.max ? { maxLength: field.max } : {})}
      {...(keyboard ? { keyboardType: keyboard } : {})}
      {...(plain ? { autoCapitalize: "none" as const, autoCorrect: false } : {})}
      {...(field.kind === "long" ? { multiline: true, className: "min-h-[120px]", style: { textAlignVertical: "top" as const } } : {})}
    />
  );
}
