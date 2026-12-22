import { Image } from "expo-image";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { RemoveButton, SetupFrame, SetupLabel, SetupProblem, useTeamSetup } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const DISPLAYS = [
  { value: "logo_and_name", label: "Logo and team name" },
  { value: "logo_only", label: "Logo only" },
  { value: "none", label: "Nothing" },
  { value: "custom_image", label: "A picture of your own" },
] as const;

/** A picture from the photo library, no larger than 1024 pixels, as a JPEG the server can store. */
async function pickPicture(aspect: [number, number]): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect, quality: 1 });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  const wide = asset.width >= asset.height;
  const resize = Math.max(asset.width, asset.height) > 1024 ? [{ resize: wide ? { width: 1024 } : { height: 1024 } }] : [];
  const small = await manipulateAsync(asset.uri, resize, { compress: 0.85, format: SaveFormat.JPEG, base64: true });
  if (!small.base64) throw new Error("unreadable");
  return small.base64;
}

/** The team's logo, and what the website shows at the top of its pages for this team. */
export default function TeamLookScreen() {
  const c = useThemeColors();
  const toast = useToast();
  const state = useTeamSetup();
  const { change, busy, problem, setup, teamName } = state;

  const choose = async (kind: "logo" | "header") => {
    try {
      const photoBase64 = await pickPicture(kind === "logo" ? [1, 1] : [3, 1]);
      if (!photoBase64) return;
      if (kind === "logo") await change({ kind: "logo", photoBase64 }, "Logo updated");
      else await change({ kind: "header", display: "custom_image", photoBase64 }, "Header picture updated");
    } catch {
      toast.show({ message: "That picture couldn't be used. Try another." });
    }
  };

  const header = setup ? (
    <View>
      <SetupLabel>LOGO</SetupLabel>
      <View className="flex-row items-center gap-inset">
        {setup.logoUrl ? (
          <Image source={{ uri: setup.logoUrl }} accessibilityLabel={`${teamName} logo`} contentFit="contain" transition={200} style={{ width: 88, height: 88, borderRadius: 12, borderWidth: 1, borderColor: c.border }} />
        ) : (
          <View className="h-[88px] w-[88px] items-center justify-center rounded-control bg-card" style={{ borderWidth: 1, borderColor: c.border }}>
            <Text className="text-[13px] leading-[16px] text-muted-foreground">No logo</Text>
          </View>
        )}
        <View className="flex-1">
          <Button variant="tinted" className="min-h-[48px]" disabled={busy} onPress={() => void choose("logo")}>
            {busy ? "Saving…" : setup.logoUrl ? "Choose another" : "Choose a logo"}
          </Button>
        </View>
      </View>
      {setup.logoUrl ? <RemoveButton label="Remove the logo" confirmLabel="Remove" busy={busy} onRemove={() => void change({ kind: "logo", photoBase64: null }, "Logo removed")} /> : null}

      <SetupLabel>TOP OF THE WEBSITE</SetupLabel>
      <View accessibilityRole="radiogroup">
        {DISPLAYS.map((option) => {
          const on = setup.headerDisplay === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              aria-checked={on}
              disabled={busy}
              onPress={() => {
                if (on) return;
                // A picture of their own needs one: the first time, choosing it is the step.
                if (option.value === "custom_image" && !setup.headerImageUrl) void choose("header");
                else void change({ kind: "header", display: option.value }, "Saved");
              }}
              className="min-h-[52px] flex-row items-center gap-item active:bg-secondary"
            >
              <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{option.label}</Text>
              {on ? <SymbolView {...symbolProps("checkmark")} size={20} tintColor={c.primary} /> : null}
            </Pressable>
          );
        })}
      </View>
      {setup.headerDisplay === "custom_image" && setup.headerImageUrl ? (
        <View className="mt-stack">
          <Image source={{ uri: setup.headerImageUrl }} accessibilityLabel="The header picture" contentFit="cover" transition={200} style={{ width: "100%", aspectRatio: 3, borderRadius: 12 }} />
          <Button variant="tinted" className="mt-stack min-h-[48px]" disabled={busy} onPress={() => void choose("header")}>
            Choose another picture
          </Button>
        </View>
      ) : null}
      <SetupProblem problem={problem} />
    </View>
  ) : undefined;

  return <SetupFrame<never> title="LOGO AND HEADER" state={state} what="the team's logo" data={[]} keyOf={() => ""} row={() => <View />} {...(header ? { header } : {})} />;
}
