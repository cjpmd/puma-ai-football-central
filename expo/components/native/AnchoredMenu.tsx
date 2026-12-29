import { type SFSymbol, SymbolView } from "expo-symbols";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { symbolProps } from "@/lib/symbols";
import { radius, space, useThemeColors } from "@/lib/theme";

export interface AnchoredMenuItem {
  label: string;
  /** SF Symbol; Android and web draw its Material twin from `lib/symbols`. */
  icon?: SFSymbol;
  destructive?: boolean;
  onPress: () => void;
}

export interface AnchoredMenuProps {
  open: boolean;
  onClose: () => void;
  items: AnchoredMenuItem[];
}

/**
 * A menu that opens from the view it is placed in: a header button, a row, a card. Android draws a Material 3
 * menu (AnchoredMenu.android.tsx); this is Quick view's stand-in.
 */
export function AnchoredMenu({ open, onClose, items }: AnchoredMenuProps) {
  const c = useThemeColors();
  const window = useWindowDimensions();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [frame, setFrame] = useState<{ x: number; y: number; width: number; height: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    anchor.current?.measureInWindow((x, y, width, height) => setFrame({ x, y, width, height }));
  }, [open]);

  // Opens towards the side with more room, and scrolls when the list is longer than that.
  const below = frame ? window.height - frame.y - frame.height - space.group * 2 : 0;
  const above = frame ? frame.y - space.group * 2 : 0;
  const up = below < Math.min(items.length * 48 + space.inset, 240) && above > below;
  const fromRight = frame ? frame.x + frame.width / 2 > window.width / 2 : false;
  return (
    <View ref={anchor} pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Modal transparent visible={open && frame !== null} onRequestClose={onClose}>
        <Pressable accessibilityLabel="Close menu" onPress={onClose} style={StyleSheet.absoluteFill} />
        {frame ? (
          <View
            style={[
              styles.menu,
              { backgroundColor: c.card, borderColor: c.border, maxHeight: Math.min(up ? above : below, 420), maxWidth: window.width - space.stack * 2 },
              up ? { bottom: window.height - frame.y + space.inline } : { top: frame.y + frame.height + space.inline },
              fromRight ? { right: Math.max(space.stack, window.width - frame.x - frame.width) } : { left: Math.max(space.stack, frame.x) },
            ]}
          >
            <ScrollView bounces={false} contentContainerStyle={{ paddingVertical: space.stack }}>
            {items.map((item, at) => {
              const color = item.destructive ? c.destructive : c.foreground;
              return (
                <Pressable
                  key={`${item.label}-${at}`}
                  accessibilityRole="menuitem"
                  onPress={() => {
                    onClose();
                    item.onPress();
                  }}
                  style={styles.item}
                  className="active:opacity-60"
                >
                  {item.icon ? <SymbolView {...symbolProps(item.icon)} size={20} tintColor={color} /> : null}
                  <Text style={[styles.label, { color }]}>{item.label}</Text>
                </Pressable>
              );
            })}
            </ScrollView>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: "absolute",
    minWidth: 200,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.card,
    elevation: 3,
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  item: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.item, paddingHorizontal: space.inset },
  label: { flexShrink: 1, fontSize: 16, lineHeight: 21, paddingVertical: space.stack },
});
