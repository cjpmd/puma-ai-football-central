import { type ReactNode, type Ref, useState } from "react";
import { Pressable, Text, type TextInputInstance, type TextInputProps, View } from "react-native";

import { Input } from "./Input";

interface FieldProps extends Omit<TextInputProps, "accessibilityLabel"> {
  label: string;
  /** Said under the box until something is wrong. */
  hint?: string | undefined;
  /** What is wrong with what was typed, in plain words. Takes the hint's place. */
  problem?: string | null | undefined;
  className?: string;
  ref?: Ref<TextInputInstance>;
}

/** A text box with its name always in view above it, and its own message below. */
export function Field({ label, hint, problem, className, ref, children, ...props }: FieldProps & { children?: ReactNode }) {
  return (
    <View>
      <Text className="mb-stack text-[15px] font-semibold leading-[20px] text-foreground">{label}</Text>
      <View className="justify-center">
        <Input
          ref={ref}
          accessibilityLabel={label}
          {...(hint && !problem ? { accessibilityHint: hint } : {})}
          className={`min-h-[52px] border text-[17px] ${problem ? "border-destructive" : "border-transparent"} ${className ?? ""}`}
          {...props}
        />
        {children}
      </View>
      {problem || hint ? (
        <Text accessibilityLiveRegion="polite" className={`mt-stack text-[13px] leading-[18px] ${problem ? "text-destructive" : "text-muted-foreground"}`}>
          {problem ?? hint}
        </Text>
      ) : null}
    </View>
  );
}

/** A password that can be read back, so it is typed once and typed right. */
export function PasswordField({ label = "Password", ...props }: Omit<FieldProps, "label" | "secureTextEntry"> & { label?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <Field label={label} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false} className="pr-[76px]" {...props}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={shown ? "Hide password" : "Show password"}
        onPress={() => setShown((now) => !now)}
        className="absolute right-0 top-0 h-full min-w-[64px] items-center justify-center px-4 active:opacity-60"
      >
        <Text className="text-[15px] font-semibold leading-[20px] text-primary">{shown ? "Hide" : "Show"}</Text>
      </Pressable>
    </Field>
  );
}
