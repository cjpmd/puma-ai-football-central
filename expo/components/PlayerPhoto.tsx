import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { ActivityIndicator, Platform, Pressable, Text, View } from "react-native";

import { AnchoredMenu } from "@/components/native/AnchoredMenu";
import { useToast } from "@/components/ui/Toast";
import { savePlayerPhoto } from "@/lib/api.gen";
import { initials } from "@/lib/format";
import { type PhotoFrom, pickPhoto } from "@/lib/pick-photo";
import { reasonOrSignal } from "@/lib/problem";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

interface PlayerPhotoProps {
  playerId: string;
  name: string;
  photoUrl: string | null;
  size: number;
  /** A ring round it, as on a player's card. */
  ring?: string;
  onChanged: (photoUrl: string | null) => void;
}

/** A player's photo, pressed to change it. Only screens for the team's staff and the player's own family show it. */
export function PlayerPhoto({ playerId, name, photoUrl, size, ring, onChanged }: PlayerPhotoProps) {
  const c = useThemeColors();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async (photoBase64: string | null) => {
    setBusy(true);
    try {
      const saved = await savePlayerPhoto({ playerId, photoBase64 });
      onChanged(saved.photoUrl);
      toast.show({ message: photoBase64 ? "Photo updated" : "Photo removed" });
    } catch (error) {
      toast.show({ message: `Not saved. ${reasonOrSignal(error)}.` });
    } finally {
      setBusy(false);
    }
  };
  const pick = async (from: PhotoFrom) => {
    // An iPhone won't open the camera or the photos while the menu is still leaving the screen.
    if (Platform.OS === "ios") await new Promise<void>((done) => setTimeout(() => done(), 450));
    const picked = await pickPhoto(from);
    if (!picked) return;
    if ("problem" in picked) toast.show({ message: picked.problem });
    else await save(picked.base64);
  };
  const shape = { width: size, height: size, borderRadius: size / 2, ...(ring ? { borderWidth: 3, borderColor: ring } : {}) };
  const badge = Math.max(32, Math.round(size * 0.2));
  return (
    <View style={{ width: size, height: size }}>
      <Pressable accessibilityRole="button" accessibilityLabel={photoUrl ? `Change ${name}'s photo` : `Add a photo of ${name}`} accessibilityState={{ busy }} disabled={busy} onPress={() => setOpen(true)} className="active:opacity-80">
        {photoUrl ? (
          <Image source={{ uri: photoUrl }} contentFit="cover" style={shape} />
        ) : (
          <View style={[shape, { backgroundColor: ring ? "rgba(0,0,0,0.35)" : c.secondary }]} className="items-center justify-center">
            <Text allowFontScaling={false} className="font-display" style={{ color: ring ? "#ffffff" : c.foreground, fontSize: size * 0.42, lineHeight: size * 0.48 }}>
              {initials(name)}
            </Text>
          </View>
        )}
        {/* On the edge of the circle, so it never covers a face. */}
        <View style={{ position: "absolute", right: size * 0.146 - badge / 2, bottom: size * 0.146 - badge / 2, width: badge, height: badge, borderRadius: badge / 2, backgroundColor: c.primary }} className="items-center justify-center">
          {busy ? <ActivityIndicator size="small" color={c.primaryForeground} /> : <SymbolView {...symbolProps("camera")} size={badge * 0.56} tintColor={c.primaryForeground} />}
        </View>
      </Pressable>
      <AnchoredMenu
        open={open}
        onClose={() => setOpen(false)}
        items={[
          { label: "Choose a photo", icon: "photo", onPress: () => void pick("library") },
          ...(Platform.OS === "web" ? [] : [{ label: "Take a photo", icon: "camera" as const, onPress: () => void pick("camera") }]),
          ...(photoUrl ? [{ label: "Remove photo", icon: "trash" as const, destructive: true, onPress: () => void save(null) }] : []),
        ]}
      />
    </View>
  );
}
