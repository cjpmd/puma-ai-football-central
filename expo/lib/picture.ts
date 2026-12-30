import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

/** A picture from the photo library, no larger than `most` pixels, as the server stores it. A logo stays a PNG, so that what is clear round it stays clear. */
export async function pickPicture(aspect: [number, number], { most = 1024, png = false }: { most?: number; png?: boolean } = {}): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect, quality: 1 });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  const wide = asset.width >= asset.height;
  const resize = Math.max(asset.width, asset.height) > most ? [{ resize: wide ? { width: most } : { height: most } }] : [];
  const small = await manipulateAsync(asset.uri, resize, { compress: png ? 1 : 0.85, format: png ? SaveFormat.PNG : SaveFormat.JPEG, base64: true });
  if (!small.base64) throw new Error("unreadable");
  return small.base64;
}
