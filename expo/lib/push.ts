// Notifications for this app: reminders the phone schedules itself, and this phone's address for alerts the club sends.
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { registerPushDevice, unregisterPushDevice } from "./api.gen";
import { defineNotifications } from "./os/notifications";

export const reminders = defineNotifications({
  fixture: { label: "Fixture reminders" },
  // "reply" is also the name the backend gives an alert that asks for one. The buttons open the app: a reply saved
  // unseen could fail unseen, and on Android it is lost when the app is closed.
  reply: {
    label: "Replies needed",
    actions: [
      { id: "going", title: "Going", opensApp: true },
      { id: "out", title: "Can't make it", opensApp: true },
    ],
  },
});

export const pushCapable = Platform.OS === "ios" || Platform.OS === "android";
const TOKEN = "origin.push.token";

/** Saves this phone's notification address against the signed-in account; false when the phone has none to give. */
export async function registerThisPhone(): Promise<boolean> {
  if (!pushCapable) return false;
  try {
    const device = await Notifications.getDevicePushTokenAsync();
    if (typeof device.data !== "string" || device.data.length < 16) return false;
    const appId = Platform.OS === "ios" ? Constants.expoConfig?.ios?.bundleIdentifier : Constants.expoConfig?.android?.package;
    await registerPushDevice({
      token: device.data,
      platform: Platform.OS === "ios" ? "ios" : "android",
      ...(appId ? { appId } : {}),
      ...(Constants.deviceName ? { deviceName: Constants.deviceName.slice(0, 120) } : {}),
    });
    await AsyncStorage.setItem(TOKEN, device.data);
    return true;
  } catch {
    // No address on this build (a simulator, or a build without the notification service set up): reminders still work.
    return false;
  }
}

/** Before signing out: the next person to use this phone must not get this account's alerts. */
export async function forgetThisPhone(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(TOKEN);
    if (!token) return;
    await AsyncStorage.removeItem(TOKEN);
    await unregisterPushDevice({ token });
  } catch {
    // Signing out goes ahead either way.
  }
}

/** The event an alert from the club is about, or null for anything else (the app's own reminders included). */
export function eventIdFromAlert(response: Notifications.NotificationResponse): string | null {
  // One that asks for a reply is handled with the app's own, buttons and all.
  if (response.notification.request.content.categoryIdentifier === "reply") return null;
  const data = response.notification.request.content.data as Record<string, unknown> | null | undefined;
  if (!data || data["lov"]) return null;
  const id = data["eventId"];
  return typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

/** The trip an alert from the club is about, or null. */
export function tripIdFromAlert(response: Notifications.NotificationResponse): string | null {
  const id = (response.notification.request.content.data as Record<string, unknown> | null | undefined)?.["tripId"];
  return typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}
