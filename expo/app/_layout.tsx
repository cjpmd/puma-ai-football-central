// Gesture handler must load before navigation modules (Expo Router requirement).
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "../global.css";
import { BarlowCondensed_600SemiBold, BarlowCondensed_700Bold } from "@expo-google-fonts/barlow-condensed";
import Constants from "expo-constants";
import { useFonts } from "expo-font";
import { Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { colorScheme } from "nativewind";
import { useLayoutEffect } from "react";
import { Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { LovableApiGate } from "../components/lovable-api-gate";
import { Splash } from "@/components/Splash";
import { Notifier } from "../components/Notifier";
import { LovablePreviewErrorReporter } from "../components/lovable-preview-error-reporter";
import { isEmbeddedWeb, LovablePreviewSafeArea } from "../components/lovable-preview-safe-area";
import { LovablePreviewTextSelection } from "../components/lovable-preview-text-selection";
import { LovableSimulatorGuard } from "../components/lovable-simulator-guard";
import { platformStackOptions } from "../components/native/stackOptions";
import { OSBridge } from "../components/os/OSBridge";
import { ExpandHost } from "../components/ui/ExpandCard";
import { ReduceMotionSync, useEntranceReady } from "../lib/motion";
import { useOpeningReady } from "@/lib/opening-memory";
import { ClubProvider, useClub } from "../lib/club";
import { navigationThemes, palette, useAppColorScheme } from "../lib/theme";
import { ToastHost } from "../components/ui/Toast";

// Only Quick view has a document; the phone's type check has no DOM types.
declare const document: {
  documentElement: { classList: { toggle(token: string, force?: boolean): void } };
};

const userInterfaceStyle = Constants.expoConfig?.userInterfaceStyle ?? "light";

// A screen opened directly by a reload gets the home screen under it, so back works.
// Resolved from existing routes: an anchor naming a missing route throws on launch.
const homeRoutes =
  __DEV__ && isEmbeddedWeb
    ? require.context("./", true, /^\.\/(?:(?:\([^/]+\)\/)?index|\([^/]+\)\/_layout)\.[jt]sx?$/)
    : null;

/** Returns the route name of the app's home screen, or undefined when there is no single one. */
function findHomeRoute(routeFiles: string[]): string | undefined {
  const groups = routeFiles
    .filter((file) => /\/index\.[jt]sx?$/.test(file))
    .map((file) => /^\.\/(\([^/]+\))\//.exec(file)?.[1]);
  if (groups.includes(undefined)) return "index";
  if (groups.length !== 1) return undefined;
  // A group without its own _layout names its home route "(group)/index".
  const group = groups[0];
  // Expo Router splits an array group such as "(home,search)" into routes named per member.
  if (group?.includes(",")) return undefined;
  return routeFiles.some((file) => file.startsWith(`./${group}/_layout.`)) ? group : `${group}/index`;
}

export const unstable_settings = {
  get anchor() {
    return homeRoutes ? findHomeRoute(homeRoutes.keys()) : undefined;
  },
};

// Signed-out people get the sign-in screen and nothing else; the club's screens need an account.
// A screen reached from another: a bar with the way back, in the app's own colours.
const pushed = (back: string) => ({
  headerShown: true,
  title: "",
  headerBackTitle: back,
  headerShadowVisible: false,
  headerTintColor: palette.dark.primary,
  headerStyle: Platform.OS === "ios" ? undefined : { backgroundColor: palette.dark.background },
});

function Screens() {
  const { sessionLoading, signedIn } = useClub();
  // The saved session is read in a moment; the ground is drawn meanwhile, never the wrong screen.
  if (sessionLoading) return <View style={{ flex: 1, backgroundColor: palette.dark.background }} />;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        ...platformStackOptions,
        contentStyle: { backgroundColor: palette.dark.background },
      }}
    >
      {/* Signed out, the club's screens send people to sign in rather than to whichever screen is left. */}
      <Stack.Protected guard={signedIn} redirectTo="/sign-in">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="event/[id]"
          options={pushed("Back")}
        />
        <Stack.Screen name="event/edit" options={pushed("Back")} />
        <Stack.Screen name="match/[id]" options={pushed("Back")} />
        <Stack.Screen name="match/report" options={pushed("Back")} />
        <Stack.Screen name="selection/[id]" options={pushed("Back")} />
        <Stack.Screen name="match-tactics/[id]" options={pushed("Back")} />
        <Stack.Screen name="match-tactics/watch" options={pushed("Back")} />
        <Stack.Screen name="tactics" options={pushed("Back")} />
        <Stack.Screen name="tactic/[id]" options={pushed("Tactics")} />
        <Stack.Screen name="tactic-draw" options={{ gestureEnabled: false }} />
        <Stack.Screen name="calendar" options={pushed("Back")} />
        <Stack.Screen name="player/[id]" options={pushed("Back")} />
        <Stack.Screen name="player/edit" options={pushed("Back")} />
        <Stack.Screen name="player/note" options={pushed("Back")} />
        <Stack.Screen name="player/styles" options={pushed("Back")} />
        <Stack.Screen name="play-styles" options={pushed("Clubs")} />
        <Stack.Screen name="play-style" options={pushed("Back")} />
        <Stack.Screen name="player/attributes" options={pushed("Back")} />
        <Stack.Screen name="academy/plan" options={pushed("Back")} />
        <Stack.Screen name="family" options={pushed("Home")} />
        <Stack.Screen name="academy/home" options={pushed("Home")} />
        <Stack.Screen name="academy/area" options={pushed("Back")} />
        <Stack.Screen name="academy/form" options={pushed("Back")} />
        <Stack.Screen name="academy/squad" options={pushed("Squad")} />
        <Stack.Screen name="academy/note" options={pushed("Back")} />
        <Stack.Screen name="academy/recovery" options={pushed("Back")} />
        <Stack.Screen name="academy/checkin" options={pushed("Back")} />
        <Stack.Screen name="academy/food" options={pushed("Back")} />
        <Stack.Screen name="academy/practice" options={pushed("Back")} />
        <Stack.Screen name="academy/exams" options={pushed("Back")} />
        <Stack.Screen name="academy/clips" options={pushed("Back")} />
        <Stack.Screen name="academy/mind" options={pushed("Back")} />
        <Stack.Screen name="academy/passport" options={pushed("Back")} />
        <Stack.Screen name="academy/progress" options={pushed("Back")} />
        <Stack.Screen name="academy/session" options={pushed("Back")} />
        <Stack.Screen name="academy/concern" options={pushed("Back")} />
        <Stack.Screen name="trips" options={pushed("Back")} />
        <Stack.Screen name="trip/[id]" options={pushed("Trips")} />
        <Stack.Screen name="trip/details" options={pushed("Back")} />
        <Stack.Screen name="trip/item" options={pushed("Back")} />
        <Stack.Screen name="trip/staff" options={pushed("Back")} />
        <Stack.Screen name="trip/players" options={pushed("Back")} />
        <Stack.Screen name="trip/person" options={pushed("Back")} />
        <Stack.Screen name="trip/count" options={pushed("Back")} />
        <Stack.Screen name="trip/reply" options={pushed("Back")} />
        <Stack.Screen name="medical" options={pushed("Squad")} />
        <Stack.Screen name="analytics" options={pushed("Squad")} />
        <Stack.Screen name="drills" options={pushed("Back")} />
        <Stack.Screen name="drill/[id]" options={pushed("Back")} />
        {/* Dragging a player from the edge of the pitch must not swipe the drawing away. */}
        <Stack.Screen name="draw" options={{ gestureEnabled: false }} />
        <Stack.Screen name="session-plan/[id]" options={pushed("Back")} />
        <Stack.Screen name="training/[playerId]" options={pushed("Back")} />
        <Stack.Screen name="training/plan" options={pushed("Back")} />
        <Stack.Screen name="training/session" options={pushed("Back")} />
        <Stack.Screen name="edit-profile" options={pushed("Back")} />
        <Stack.Screen name="clubs" options={pushed("Back")} />
        <Stack.Screen name="club/[id]" options={pushed("Clubs")} />
        <Stack.Screen name="users" options={pushed("Clubs")} />
        <Stack.Screen name="staff" options={pushed("Back")} />
        <Stack.Screen name="qualifications" options={pushed("Back")} />
        <Stack.Screen name="qualification" options={pushed("Back")} />
        <Stack.Screen name="team-settings" options={pushed("Back")} />
        <Stack.Screen name="team/look" options={pushed("Settings")} />
        <Stack.Screen name="team/kits" options={pushed("Settings")} />
        <Stack.Screen name="team/kit-items" options={pushed("Settings")} />
        <Stack.Screen name="team/kit-issued" options={pushed("Back")} />
        <Stack.Screen name="team/kit-sizes" options={pushed("Back")} />
        <Stack.Screen name="team/equipment" options={pushed("Settings")} />
        <Stack.Screen name="team/categories" options={pushed("Settings")} />
        <Stack.Screen name="team/attributes" options={pushed("Settings")} />
        <Stack.Screen name="team/club" options={pushed("Settings")} />
        <Stack.Screen name="team/split" options={pushed("Settings")} />
        <Stack.Screen name="club/year-groups" options={pushed("Club")} />
        <Stack.Screen name="club/officials" options={pushed("Club")} />
        <Stack.Screen name="club/facilities" options={pushed("Club")} />
        <Stack.Screen name="club/facility" options={pushed("Facilities")} />
        <Stack.Screen name="club/report" options={pushed("Club")} />
        <Stack.Screen name="past" options={pushed("Back")} />
        <Stack.Screen name="change-password" options={pushed("Me")} />
        <Stack.Screen name="join" options={pushed("Back")} />
        <Stack.Screen name="new-team" options={pushed("Back")} />
        <Stack.Screen name="delete-account" options={pushed("Me")} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn} redirectTo="/">
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="sign-up" options={pushed("Sign in")} />
      </Stack.Protected>
      {/* Readable with or without an account. */}
      <Stack.Screen name="privacy" options={pushed("Back")} />
    </Stack>
  );
}

export default function RootLayout() {
  const scheme = useAppColorScheme();
  const entranceReady = useEntranceReady();
  const openingReady = useOpeningReady();
  const [fontsLoaded, fontsError] = useFonts({ BarlowCondensed_600SemiBold, BarlowCondensed_700Bold });

  useLayoutEffect(() => {
    // Native applies app.json's userInterfaceStyle itself; on web nothing reads it, so seed NativeWind's store.
    if (Platform.OS !== "web") return;
    colorScheme.set(userInterfaceStyle === "automatic" ? "system" : userInterfaceStyle);
  }, []);

  useLayoutEffect(() => {
    // NativeWind's web store follows the OS while unpinned but only toggles <html>'s `dark` class from set().
    if (Platform.OS !== "web") return;
    document.documentElement.classList.toggle("dark", scheme === "dark");
  }, [scheme]);

  // A few milliseconds, while storage answers which screens have had their entrance and when the app was last used.
  if (!entranceReady || !openingReady) return null;
  // The scoreboard face arrives with the app; if it fails, the screens still open in the system face.
  if (!fontsLoaded && !fontsError) return null;

  return (
    // Native gesture components need this root, and Expo Router does not provide it.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <LovablePreviewErrorReporter>
          <LovablePreviewSafeArea>
            <LovableSimulatorGuard>
              <ThemeProvider value={navigationThemes[scheme]}>
                <LovablePreviewTextSelection />
                <ReduceMotionSync />
                <OSBridge />
                <StatusBar style="light" />
                <ClubProvider>
                  <LovableApiGate>
                    <ExpandHost>
                      <Screens />
                    </ExpandHost>
                    <Notifier />
                    <Splash />
                  </LovableApiGate>
                </ClubProvider>
                <ToastHost />
              </ThemeProvider>
            </LovableSimulatorGuard>
          </LovablePreviewSafeArea>
        </LovablePreviewErrorReporter>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
