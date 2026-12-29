import { View } from "react-native";

/** A shadow lying on the grass: a circle pressed flat, because a rounded box would show its straight sides. */
export function Shadow({ width, height, colour }: { width: number; height: number; colour: string }) {
  return <View style={{ width, height: width, marginVertical: (height - width) / 2, borderRadius: width / 2, backgroundColor: colour, transform: [{ scaleY: height / width }] }} />;
}
