import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SegmentedControl } from "@/components/native";
import { PLAY_STYLE_GROUPS, type PlayStyleGroup, StyleBadge } from "@/components/StyleBadge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, listPlayStyles, removePlayStyle, savePlayStyle } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { serverReason } from "@/lib/problem";

function Label({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[15px] leading-[20px] text-muted-foreground">
      {children}
    </Text>
  );
}

/** Adding a play style or changing one: its name, the position group it belongs to, and its badge. */
export default function PlayStyleScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<PlayStyleGroup>("attacker");
  const [emoji, setEmoji] = useState("");
  // The picture already stored, and a newly chosen one waiting to be saved.
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ uri: string; base64: string } | null>(null);
  const [badge, setBadge] = useState<"emoji" | "image">("emoji");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let live = true;
    void listPlayStyles()
      .then((found) => {
        const style = found.styles.find((entry) => entry.id === id);
        if (!live || !style) return;
        setLabel(style.label);
        if (PLAY_STYLE_GROUPS.some((group) => group.value === style.category)) setCategory(style.category as PlayStyleGroup);
        setEmoji(style.emoji ?? "");
        setImageUrl(style.imageUrl);
        setBadge(style.imageUrl ? "image" : "emoji");
      })
      .catch(() => {
        if (live) setProblem("This play style couldn't be loaded. Go back and try again.");
      });
    return () => {
      live = false;
    };
  }, [id]);

  // A message about what is missing goes as soon as the form changes.
  useEffect(() => {
    setProblem(null);
  }, [label, emoji, badge, picked]);

  const choose = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 1 });
      const asset = result.canceled ? undefined : result.assets[0];
      if (!asset) return;
      // A badge is drawn small, so 256 pixels is plenty; PNG keeps a see-through background.
      const small = await manipulateAsync(asset.uri, [{ resize: asset.width >= asset.height ? { width: 256 } : { height: 256 } }], { format: SaveFormat.PNG, base64: true });
      if (!small.base64) return toast.show({ message: "That picture couldn't be read. Try another." });
      setPicked({ uri: small.uri, base64: small.base64 });
    } catch {
      toast.show({ message: "That picture couldn't be used. Try another." });
    }
  };

  const save = async () => {
    if (!label.trim()) return setProblem("Give the play style a name.");
    if (badge === "emoji" && !emoji.trim()) return setProblem("Type an emoji for the badge, or choose a picture.");
    if (badge === "image" && !picked && !imageUrl) return setProblem("Choose a picture for the badge, or use an emoji.");
    setBusy(true);
    setProblem(null);
    try {
      await savePlayStyle({
        ...(id ? { id } : {}),
        label,
        category,
        ...(badge === "emoji" ? { emoji: emoji.trim() } : picked ? { imageBase64: picked.base64 } : {}),
      });
      toast.show({ message: id ? "Play style saved" : `${label.trim()} added` });
      router.back();
    } catch (error) {
      setProblem(error instanceof ApiError && (error.status === 400 || error.status === 403) ? `${serverReason(error)}.` : "That wasn't saved. Check your connection and try again.");
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await removePlayStyle({ id });
      toast.show({ message: `${label.trim()} removed` });
      router.back();
    } catch {
      setProblem("That wasn't removed. Check your connection and try again.");
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
          {id ? "EDIT PLAY STYLE" : "NEW PLAY STYLE"}
        </Text>

        <Label>NAME</Label>
        <Input accessibilityLabel="Name" value={label} onChangeText={setLabel} placeholder="Playmaker" autoCapitalize="words" maxLength={40} />

        <Label>POSITION GROUP</Label>
        <SegmentedControl options={PLAY_STYLE_GROUPS.map((group) => ({ label: group.short, value: group.value }))} value={category} onChange={setCategory} />

        <Label>BADGE</Label>
        <SegmentedControl
          options={[
            { label: "Emoji", value: "emoji" },
            { label: "Picture", value: "image" },
          ]}
          value={badge}
          onChange={setBadge}
        />
        <View className="mt-item flex-row items-center gap-item">
          <View className="min-h-[64px] min-w-[64px] items-center justify-center rounded-control bg-secondary">
            <StyleBadge emoji={badge === "emoji" ? emoji.trim() || null : null} imageUrl={badge === "image" ? (picked?.uri ?? imageUrl) : null} size={40} />
          </View>
          <View className="flex-1">
            {badge === "emoji" ? (
              <Input accessibilityLabel="Emoji" value={emoji} onChangeText={setEmoji} placeholder="One emoji" maxLength={16} autoCorrect={false} />
            ) : (
              <Button variant="tinted" className="min-h-[52px]" onPress={() => void choose()}>
                {picked || imageUrl ? "Choose another picture" : "Choose a picture"}
              </Button>
            )}
          </View>
        </View>

        {problem ? (
          <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
            {problem}
          </Text>
        ) : null}
        <Button className="mt-group min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void save()}>
          {busy ? "Saving…" : id ? "Save changes" : "Add play style"}
        </Button>

        {id ? (
          confirming ? (
            <View className="mt-item gap-stack">
              <Text className="text-[15px] leading-[20px] text-muted-foreground">Remove this play style? Players who carry it will no longer show it.</Text>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                accessibilityState={{ disabled: busy }}
                onPress={() => void remove()}
                className="min-h-[52px] items-center justify-center rounded-control bg-destructive px-4 active:bg-destructive/90"
              >
                <Text className="text-[17px] font-semibold text-destructive-foreground">{busy ? "Removing…" : "Remove play style"}</Text>
              </Pressable>
              <Button variant="ghost" onPress={() => setConfirming(false)}>
                Keep it
              </Button>
            </View>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => setConfirming(true)} className="mt-item min-h-[52px] items-center justify-center rounded-control px-4 active:bg-secondary">
              <Text className="text-[17px] text-destructive">Remove play style</Text>
            </Pressable>
          )
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
