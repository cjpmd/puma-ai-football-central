import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useClub } from "@/lib/club";
import { initials } from "@/lib/format";
import { readable } from "@/lib/layout";
import { useNotificationPermission } from "@/lib/os/notifications";
import { pushCapable } from "@/lib/push";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

function LinkRow({ label, detail, onPress, destructive }: { label: string; detail?: string; onPress: () => void; destructive?: boolean }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="min-h-[52px] flex-row items-center gap-item px-margin py-2 active:bg-secondary">
      <View className="flex-1">
        <Text className={destructive ? "text-[17px] leading-[22px] text-destructive" : "text-[17px] leading-[22px] text-foreground"}>{label}</Text>
        {detail ? <Text className="text-[15px] leading-[20px] text-muted-foreground">{detail}</Text> : null}
      </View>
      <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
    </Pressable>
  );
}

function NotificationsRow() {
  const { state, allowed, ask, openSettings } = useNotificationPermission();
  if (!pushCapable) {
    return (
      <View className="min-h-[52px] justify-center px-margin py-2">
        <Text className="text-[17px] leading-[22px] text-foreground">Fixture reminders</Text>
        <Text className="text-[15px] leading-[20px] text-muted-foreground">Available in the app installed on your phone.</Text>
      </View>
    );
  }
  if (allowed) {
    return (
      <View accessible className="min-h-[52px] justify-center px-margin py-2">
        <Text className="text-[17px] leading-[22px] text-foreground">Fixture reminders are on</Text>
        <Text className="text-[15px] leading-[20px] text-muted-foreground">Before fixtures you're going to, and when a reply is still needed.</Text>
      </View>
    );
  }
  return state === "denied" ? (
    <LinkRow label="Fixture reminders are off" detail="Turn notifications on in Settings" onPress={() => void openSettings()} />
  ) : (
    <LinkRow label="Turn on fixture reminders" detail="Before fixtures, and when a reply is still needed" onPress={() => void ask()} />
  );
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const clearance = useTabBarClearance();
  const c = useThemeColors();
  const { me, team, status, selectTeam, refresh, signOut } = useClub();
  const [leaving, setLeaving] = useState(false);
  const top = (Platform.OS === "ios" ? 0 : insets.top) + space.inset;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingTop: top, paddingBottom: clearance + space.group }]}
    >
      {me ? (
        <View className="px-margin">
          <View className="flex-row items-center gap-inset">
            {me.avatarUrl ? (
              <Image
                source={{ uri: me.avatarUrl }}
                accessibilityLabel={`${me.name}'s photo`}
                contentFit="cover"
                transition={200}
                style={{ width: 72, height: 72, borderRadius: 36, borderWidth: 1, borderColor: c.border }}
              />
            ) : (
              <View accessible={false} className="h-[72px] w-[72px] items-center justify-center rounded-full bg-card" style={{ borderWidth: 1, borderColor: c.border }}>
                <Text className="font-display text-[28px] leading-[34px] text-primary">{initials(me.name)}</Text>
              </View>
            )}
            <View className="flex-1">
              <Text accessibilityRole="header" className="font-display text-[34px] leading-[40px] text-foreground">
                {me.name.toUpperCase()}
              </Text>
              {me.email ? (
                <Text className="text-[15px] leading-[20px] text-muted-foreground" numberOfLines={1}>
                  {me.email}
                </Text>
              ) : null}
            </View>
          </View>

          <Text accessibilityRole="header" className="mb-stack mt-pause font-display text-[22px] leading-[28px] text-foreground">
            TEAMS
          </Text>
          {me.teams.length === 0 ? (
            <Text className="text-[17px] leading-[22px] text-muted-foreground">Your account isn't part of a team yet.</Text>
          ) : null}
        </View>
      ) : status === "loading" ? (
        <ListSkeleton hero={false} />
      ) : (
        <LoadFailed what="your account" unavailable={status === "unavailable"} onRetry={() => void refresh()} />
      )}

      {me?.teams.map((t, index) => {
        const current = t.id === team?.id;
        return (
          <View key={t.id}>
            {index > 0 ? <View className="mx-margin h-hairline bg-border" /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: current }}
              accessibilityLabel={`${t.name}, ${t.role}${current ? ", showing now" : ""}`}
              disabled={me.teams.length === 1}
              onPress={() => selectTeam(t.id)}
              className="min-h-[56px] flex-row items-center gap-item px-margin active:bg-secondary"
            >
              <View className="flex-1">
                <Text className="text-[17px] leading-[22px] text-foreground" numberOfLines={1}>
                  {t.name}
                </Text>
                <Text className="text-[15px] leading-[20px] text-muted-foreground">{t.role}</Text>
              </View>
              {current && me.teams.length > 1 ? <SymbolView {...symbolProps("checkmark")} size={20} tintColor={c.primary} /> : null}
            </Pressable>
          </View>
        );
      })}

      {me && me.players.length > 0 ? (
        <View>
          <Text accessibilityRole="header" className="mb-stack mt-pause px-margin font-display text-[22px] leading-[28px] text-foreground">
            PLAYERS
          </Text>
          {me.players.map((player) => (
            <Pressable
              key={player.id}
              accessibilityRole="button"
              accessibilityLabel={`${player.name}, number ${player.squadNumber}. Open profile`}
              onPress={() => router.push({ pathname: "/player/[id]", params: { id: player.id } })}
              className="min-h-[56px] flex-row items-center gap-inset px-margin active:bg-secondary"
            >
              <Text className="w-[44px] text-right font-display text-[28px] leading-[32px] text-primary" style={{ fontVariant: ["tabular-nums"] }}>
                {player.squadNumber}
              </Text>
              <View className="flex-1">
                <Text className="text-[17px] leading-[22px] text-foreground" numberOfLines={1}>
                  {player.name}
                </Text>
                <Text className="text-[15px] leading-[20px] text-muted-foreground" numberOfLines={1}>
                  {me.teams.find((t) => t.id === player.teamId)?.name ?? "Linked to your account"}
                </Text>
              </View>
              <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
            </Pressable>
          ))}
        </View>
      ) : null}

      {me && team?.isStaff ? (
        <View>
          <Text accessibilityRole="header" className="mb-stack mt-pause px-margin font-display text-[22px] leading-[28px] text-foreground">
            {team.name.toUpperCase()}
          </Text>
          <LinkRow label="Team staff" detail="Who coaches the team, and requests to join" onPress={() => router.push("/staff")} />
          <View className="mx-margin h-hairline bg-border" />
          <LinkRow label="Team settings" detail="Details, logo, kit, equipment, categories, privacy and the join code" onPress={() => router.push("/team-settings")} />
        </View>
      ) : null}

      {me ? (
        <View>
          <Text accessibilityRole="header" className="mb-stack mt-pause px-margin font-display text-[22px] leading-[28px] text-foreground">
            SETTINGS
          </Text>
          <LinkRow label="Edit profile" detail="Name, phone, photo, coaching kit and linked players" onPress={() => router.push("/edit-profile")} />
          <View className="mx-margin h-hairline bg-border" />
          {me.worksHere ? (
            <>
              <LinkRow label="Your qualifications" detail="Coaching badges, courses and first aid" onPress={() => router.push("/qualifications")} />
              <View className="mx-margin h-hairline bg-border" />
            </>
          ) : null}
          <LinkRow label="Change password" onPress={() => router.push("/change-password")} />
          <View className="mx-margin h-hairline bg-border" />
          <NotificationsRow />
          <View className="mx-margin h-hairline bg-border" />
          <LinkRow label="Join a team" detail="With a code from its coach" onPress={() => router.push("/join")} />
          <View className="mx-margin h-hairline bg-border" />
          <LinkRow label="Start a new team" detail="You become its manager" onPress={() => router.push("/new-team")} />
          <View className="mx-margin h-hairline bg-border" />
          <LinkRow label="Clubs" detail="Your clubs, their teams and the people who run them" onPress={() => router.push("/clubs")} />
          <View className="mx-margin h-hairline bg-border" />
          <LinkRow label="Privacy policy" onPress={() => router.push("/privacy")} />
          <View className="mx-margin h-hairline bg-border" />
          <LinkRow label="Delete account" destructive onPress={() => router.push("/delete-account")} />
        </View>
      ) : null}

      <View className="mt-pause px-margin">
        <Button
          variant="tinted"
          disabled={leaving}
          onPress={() => {
            setLeaving(true);
            void signOut().finally(() => setLeaving(false));
          }}
        >
          {leaving ? "Signing out…" : "Sign out"}
        </Button>
      </View>

      <Text accessibilityLabel="Origin Sports" className="mt-hero text-center font-display text-[22px] leading-[28px] text-muted-foreground" style={{ letterSpacing: 6 }}>
        ORIGIN SPORTS
      </Text>
    </ScrollView>
  );
}
