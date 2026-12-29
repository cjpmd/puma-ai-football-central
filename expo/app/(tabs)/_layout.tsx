import { Tabs } from "expo-router/js-tabs";

import { FloatingTabBar } from "@/components/floating-tab-bar";
import { palette } from "@/lib/theme";
import { tabs } from "@/lib/tabs";

// Home is in the middle of the bar but is still where the app opens, and where Android's back button ends up.
export const unstable_settings = { initialRouteName: "index" };

export default function TabsLayout() {
  return (
    <Tabs backBehavior="initialRoute" screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: palette.dark.background } }} tabBar={(props) => <FloatingTabBar {...props} />}>
      {tabs.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
      ))}
    </Tabs>
  );
}
