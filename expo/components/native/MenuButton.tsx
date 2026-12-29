import { useState } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";

import { AnchoredMenu } from "./AnchoredMenu";
import type { MenuButtonProps } from "./types";

/** Quick view's stand-in for the phones' own menus. It opens over the whole screen, so nothing below can cover it. */
export function MenuButton({ label, actions }: MenuButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <View className="relative">
      <View className="group px-1 py-1">
        <Text aria-hidden className="font-medium text-primary group-active:opacity-60">
          {label}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(true)}
          // react-native-web ignores hitSlop: this empty Pressable is the press area, at least 44 px and centred on the label, so the label alone sets the layout size.
          style={{
            position: "absolute",
            top: -6,
            bottom: -6,
            left: "50%",
            width: "100%",
            minWidth: 44,
            minHeight: 44,
            transform: [{ translateX: "-50%" }],
          }}
        />
      </View>
      <AnchoredMenu open={open} onClose={() => setOpen(false)} items={actions} />
    </View>
  );
}
