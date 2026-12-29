import { LinearGradient } from "expo-linear-gradient";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { SymbolView } from "expo-symbols";
import { Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassSurface } from "@/components/ui/GlassSurface";
import { tick } from "@/lib/haptics";
import { tabs } from "@/lib/tabs";
import { useThemeColors } from "@/lib/theme";
import { useToastClearance } from "@/lib/toast-clearance";

const BAR = 64;
const HOME = 72;
/** Home while another place is open: still raised, no longer lit. */
const HOME_REST = "#3a2a5c";
/** How far Home stands out above the bar. */
const RISE = 12;
const GAP = 12;
/** The bar sits on the home indicator's own space on an iPhone, which needs less of a gap. */
const under = (bottom: number) => (bottom > 0 ? Math.max(bottom - 8, GAP) : GAP);

/** Bottom space a tab screen's scroll content needs to clear the bar. */
export function useTabBarClearance(): number {
  const { bottom } = useSafeAreaInsets();
  // An iPhone's scroll views already keep clear of the home indicator.
  return BAR + RISE + GAP + under(bottom) - (Platform.OS === "ios" ? bottom : 0);
}

/**
 * The app's own tab bar, on every platform: Home larger in the middle, two places either side. The phones' own bars
 * draw every place the same size, so this one is drawn here, on their glass.
 */
export function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const c = useThemeColors();
  const { bottom } = useSafeAreaInsets();
  useToastClearance(BAR + RISE + under(bottom) - bottom);
  const current = state.routes[state.index]?.name;

  const place = (tab: (typeof tabs)[number]) => {
    const route = state.routes.find((entry) => entry.name === tab.name);
    if (!route) return null;
    const on = current === tab.name;
    const home = tab.name === "index";
    const color = on ? (home ? c.primaryForeground : c.primary) : c.foreground;
    const press = () => {
      const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
      if (on || event.defaultPrevented) return;
      tick();
      navigateToTab(route.key);
    };
    return (
      <Pressable
        key={tab.name}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        aria-selected={on}
        accessibilityLabel={tab.title}
        onPress={press}
        className="active:opacity-70"
        style={
          home
            ? { width: HOME, height: HOME, borderRadius: HOME / 2, marginTop: -RISE, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.primary : HOME_REST, borderWidth: 4, borderColor: c.background }
            : { flex: 1, height: BAR, alignItems: "center", justifyContent: "center", gap: 2 }
        }
      >
        <SymbolView name={{ ios: on ? tab.sf.selected : tab.sf.default, android: tab.md, web: tab.web }} tintColor={color} size={home ? 30 : 24} />
        <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, fontWeight: on ? "700" : "600", color }}>
          {tab.title}
        </Text>
      </Pressable>
    );
  };

  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingBottom: under(bottom), paddingTop: RISE + 28, paddingHorizontal: 16, alignItems: "center" }}>
      {/* What scrolls fades into the ground under the bar, so a row never reads through it. */}
      <LinearGradient pointerEvents="none" colors={[`${c.background}00`, c.background]} locations={[0, 0.62]} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
      <View accessibilityRole="tablist" style={{ width: "100%", maxWidth: 440, height: BAR }}>
        <GlassSurface style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignSelf: "auto", padding: 0, borderRadius: BAR / 2, borderWidth: 1, borderColor: c.border }}>
          <View />
        </GlassSurface>
        {/* Outside the glass, which cuts off anything that stands out of it. */}
        <View pointerEvents="box-none" style={{ flexDirection: "row", height: BAR, paddingHorizontal: 8 }}>
          {tabs.map(place)}
        </View>
      </View>
    </View>
  );
}
