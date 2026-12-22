import { View } from "react-native";

import type { GetTeamSetupOutput } from "@/lib/api.gen";
import { kitColourName } from "@/lib/kit";
import { useThemeColors } from "@/lib/theme";

type Design = GetTeamSetupOutput["kits"][number]["design"];

/** A kit as its design describes it: shirt with its pattern, sleeves and collar, then shorts and socks. */
export function KitPreview({ design, label }: { design: Design; label: string }) {
  const c = useThemeColors();
  const edge = { borderWidth: 1, borderColor: c.border };
  const band = design.stripeColor;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${label} kit: ${kitColourName(design.shirtColor)} shirt${design.pattern === "solid" ? "" : ` with ${kitColourName(band)} ${design.pattern}`}, ${kitColourName(design.shortsColor)} shorts, ${kitColourName(design.socksColor)} socks`}
      style={{ alignItems: "center" }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <View style={[edge, { width: 34, height: 44, backgroundColor: design.sleeveColor, borderTopLeftRadius: 14, borderBottomLeftRadius: 6, marginRight: -1 }]} />
        <View style={[edge, { width: 96, height: 112, backgroundColor: design.shirtColor, borderRadius: 8, overflow: "hidden", alignItems: "center" }]}>
          {design.pattern === "stripes"
            ? [18, 44, 70].map((left) => <View key={left} style={{ position: "absolute", left, top: 0, bottom: 0, width: 10, backgroundColor: band }} />)
            : null}
          {design.pattern === "hoops"
            ? [22, 52, 82].map((top) => <View key={top} style={{ position: "absolute", top, left: 0, right: 0, height: 12, backgroundColor: band }} />)
            : null}
          {design.pattern === "halves" ? <View style={{ position: "absolute", left: 48, right: 0, top: 0, bottom: 0, backgroundColor: band }} /> : null}
          {design.pattern === "sash" ? (
            <View style={{ position: "absolute", left: -30, top: 46, width: 160, height: 18, backgroundColor: band, transform: [{ rotate: "-45deg" }] }} />
          ) : null}
          <View style={[edge, { width: 34, height: 12, backgroundColor: design.collarColor, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, marginTop: -1 }]} />
        </View>
        <View style={[edge, { width: 34, height: 44, backgroundColor: design.sleeveColor, borderTopRightRadius: 14, borderBottomRightRadius: 6, marginLeft: -1 }]} />
      </View>
      <View style={[edge, { width: 88, height: 46, backgroundColor: design.shortsColor, borderRadius: 6, marginTop: 6 }]} />
      <View style={{ flexDirection: "row", gap: 20, marginTop: 6 }}>
        <View style={[edge, { width: 20, height: 40, backgroundColor: design.socksColor, borderRadius: 5 }]} />
        <View style={[edge, { width: 20, height: 40, backgroundColor: design.socksColor, borderRadius: 5 }]} />
      </View>
    </View>
  );
}
