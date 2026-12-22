import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
// Tonight's teamsheet, lit like a scoreboard: night-purple ground, floodlight lilac, pitch green for "going".
// Display face: Barlow Condensed (fonts below); motion verb: snap.
const night = {
    background: "#120823",
    foreground: "#f4eefb",
    card: "#1e1136",
    cardForeground: "#f4eefb",
    primary: "#bc96f2",
    primaryForeground: "#120823",
    secondary: "#241936",
    secondaryForeground: "#f4eefb",
    muted: "#241936",
    mutedForeground: "#b9a9d4",
    destructive: "#ff7a7a",
    destructiveForeground: "#120823",
    border: "#302542",
    input: "#241936",
    success: "#6fe3a0",
  } as const;

export const palette = { light: night, dark: night } as const;

export const fonts = { display: "BarlowCondensed_700Bold", displaySemi: "BarlowCondensed_600SemiBold" } as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
// The app is the same night ground in both appearances, so everything that asks reads dark.
export function useAppColorScheme(): ColorScheme {
  return "dark";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};
