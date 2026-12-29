import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

export type PhotoFrom = "camera" | "library";
/** A square photo ready to send, nothing when the person changed their mind, or what went wrong in words for them. */
export type Picked = { base64: string } | { problem: string } | null;

export async function pickPhoto(from: PhotoFrom): Promise<Picked> {
  try {
    if (from === "camera") {
      const allowed = await ImagePicker.requestCameraPermissionsAsync();
      if (!allowed.granted) return { problem: "Allow the camera for Origin Sports in Settings to take a photo." };
    }
    const options = { mediaTypes: ["images" as const], allowsEditing: true, aspect: [1, 1] as [number, number], quality: 1 };
    const result = from === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return null;
    // No larger than 1024 pixels, as a JPEG at 85%: sharp on any screen and small enough to send.
    const longer = Math.max(asset.width, asset.height);
    const resize = longer > 1024 ? [{ resize: asset.width >= asset.height ? { width: 1024 } : { height: 1024 } }] : [];
    const small = await manipulateAsync(asset.uri, resize, { compress: 0.85, format: SaveFormat.JPEG, base64: true });
    return small.base64 ? { base64: small.base64 } : { problem: "That photo couldn't be read. Try another." };
  } catch {
    return { problem: "That photo couldn't be used. Try another." };
  }
}
