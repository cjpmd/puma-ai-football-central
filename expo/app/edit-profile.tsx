import { Image } from "expo-image";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MenuButton } from "@/components/native";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { getProfile, type GetProfileOutput, saveProfile, unlinkPlayer } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { initials } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { space, useThemeColors } from "@/lib/theme";

function Label({ children }: { children: string }) {
  return <Text className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">{children}</Text>;
}

/** The person's own details: name, phone, photo, their coaching kit sizes and the players on their account. */
export default function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const c = useThemeColors();
  const { refresh } = useClub();
  const [profile, setProfile] = useState<GetProfileOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [unlinking, setUnlinking] = useState<string | null>(null);

  const take = useCallback((next: GetProfileOutput) => {
    setProfile(next);
    setName(next.name);
    setPhone(next.phone ?? "");
  }, []);
  const load = useCallback(async () => {
    setFailed(null);
    try {
      take(await getProfile());
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, [take]);
  useEffect(() => {
    void load();
  }, [load]);

  const send = async (input: Parameters<typeof saveProfile>[0], done: string) => {
    setBusy(true);
    try {
      take(await saveProfile(input));
      void refresh();
      toast.show({ message: done });
    } catch {
      toast.show({ message: "That wasn't saved. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  };

  const pick = async (from: "camera" | "library") => {
    try {
      if (from === "camera") {
        const allowed = await ImagePicker.requestCameraPermissionsAsync();
        if (!allowed.granted) return toast.show({ message: "Allow the camera for Origin Sports in Settings to take a photo." });
      }
      const options = { mediaTypes: ["images" as const], allowsEditing: true, aspect: [1, 1] as [number, number], quality: 1 };
      const result = from === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const asset = result.canceled ? undefined : result.assets[0];
      if (!asset) return;
      // No larger than 1024 pixels, as a JPEG at 85%: sharp on any screen and small enough to send.
      const longer = Math.max(asset.width, asset.height);
      const resize = longer > 1024 ? [{ resize: asset.width >= asset.height ? { width: 1024 } : { height: 1024 } }] : [];
      const small = await manipulateAsync(asset.uri, resize, { compress: 0.85, format: SaveFormat.JPEG, base64: true });
      if (!small.base64) return toast.show({ message: "That photo couldn't be read. Try another." });
      await send({ photoBase64: small.base64 }, "Photo updated");
    } catch {
      toast.show({ message: "That photo couldn't be used. Try another." });
    }
  };

  if (!profile) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>
        {failed ? <LoadFailed what="your profile" unavailable={failed === "unavailable"} onRetry={() => void load()} /> : <ListSkeleton hero={false} />}
      </View>
    );
  }

  const changed = name.trim() !== profile.name || phone.trim() !== (profile.phone ?? "");
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
          EDIT PROFILE
        </Text>
        <View className="mt-group flex-row items-center gap-inset" style={{ zIndex: 1 }}>
          {profile.avatarUrl ? (
            <Image source={{ uri: profile.avatarUrl }} accessibilityLabel="Your photo" contentFit="cover" style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.secondary }} />
          ) : (
            <View className="items-center justify-center bg-secondary" style={{ width: 84, height: 84, borderRadius: 42 }}>
              <Text className="font-display text-[34px] leading-[40px] text-foreground">{initials(profile.name || "?")}</Text>
            </View>
          )}
          <View className="min-h-[44px] justify-center">
            <MenuButton
              label={busy ? "Saving…" : profile.avatarUrl ? "Change photo" : "Add a photo"}
              actions={[
                { label: "Choose a photo", onPress: () => void pick("library") },
                ...(Platform.OS === "web" ? [] : [{ label: "Take a photo", onPress: () => void pick("camera") }]),
              ]}
            />
          </View>
        </View>

        <Label>NAME</Label>
        <Input accessibilityLabel="Name" value={name} onChangeText={setName} autoCapitalize="words" placeholder="Your name" />
        <Label>PHONE</Label>
        <Input accessibilityLabel="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="For the team's staff to reach you" />
        {profile.email ? <Text className="mt-item text-[15px] leading-[20px] text-muted-foreground">Signed in as {profile.email}. The email is changed on the website.</Text> : null}
        <Button
          className="mt-inset min-h-[52px]"
          disabled={busy || !changed || !name.trim()}
          accessibilityState={{ disabled: busy || !changed || !name.trim() }}
          onPress={() => void send({ name, phone }, "Profile saved")}
        >
          {busy ? "Saving…" : "Save changes"}
        </Button>

        {profile.kits.map((kit) => (
          <View key={kit.staffId} style={{ zIndex: 1 }}>
            <Label>{`COACHING KIT · ${kit.teamName.toUpperCase()}`}</Label>
            {kit.items.length === 0 ? <Text className="text-[15px] leading-[20px] text-muted-foreground">This team hasn't listed any coaching kit yet.</Text> : null}
            {kit.items.map((item, index) => (
              <View key={item.name} className="min-h-[48px] flex-row items-center justify-between gap-item" style={{ zIndex: kit.items.length - index }}>
                <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{item.name}</Text>
                <MenuButton
                  label={item.size ?? "Choose size"}
                  actions={item.sizes.map((size) => ({
                    label: size,
                    onPress: () =>
                      void send(
                        { kit: { staffId: kit.staffId, sizes: { ...Object.fromEntries(kit.items.flatMap((entry) => (entry.size ? [[entry.name, entry.size]] : []))), [item.name]: size } } },
                        `${item.name}: ${size}`,
                      ),
                  }))}
                />
              </View>
            ))}
          </View>
        ))}

        <Label>PLAYERS ON YOUR ACCOUNT</Label>
        {profile.links.length === 0 ? <Text className="text-[15px] leading-[20px] text-muted-foreground">None yet. Join a team with a code to link a player.</Text> : null}
        {profile.links.map((link) => (
          <View key={link.playerId} className="py-stack">
            <View className="flex-row items-center gap-item">
              <View className="flex-1">
                <Text className="text-[17px] leading-[22px] text-foreground">{link.name}</Text>
                <Text className="text-[13px] leading-[16px] text-muted-foreground">
                  {link.teamName} · {link.relationship === "self" ? "This is you" : "You are their parent or guardian"}
                </Text>
              </View>
              {unlinking === link.playerId ? null : (
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${link.name} from your account`} onPress={() => setUnlinking(link.playerId)} className="min-h-[44px] min-w-[44px] items-center justify-center px-2 active:bg-secondary">
                  <Text className="text-[15px] text-destructive">Remove</Text>
                </Pressable>
              )}
            </View>
            {unlinking === link.playerId ? (
              <View className="mt-stack gap-stack rounded-card bg-card p-inset">
                <Text className="text-[17px] leading-[22px] text-foreground">
                  Remove {link.name} from your account? You stop seeing their events and replying for them. A new code from the team's staff links them again.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setUnlinking(null);
                    void unlinkPlayer({ playerId: link.playerId })
                      .then((next) => {
                        take(next);
                        void refresh();
                        toast.show({ message: `${link.name} removed from your account` });
                      })
                      .catch(() => toast.show({ message: "That wasn't saved. Check your connection and try again." }));
                  }}
                  className="min-h-[52px] items-center justify-center rounded-control bg-destructive px-4 active:bg-destructive/90"
                >
                  <Text className="text-[17px] font-semibold text-destructive-foreground">Remove from my account</Text>
                </Pressable>
                <Button variant="ghost" onPress={() => setUnlinking(null)}>
                  Keep
                </Button>
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
