import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Input } from "@/components/ui/Input";
import { ApiError, listUsers, type ListUsersOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { space, useThemeColors } from "@/lib/theme";

type User = ListUsersOutput["users"][number];
const word = (role: string) => role.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase());

/** Every account, for a global admin: who they are and the roles they hold. */
export default function UsersScreen() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const [users, setUsers] = useState<User[] | null>(null);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState<"error" | "unavailable" | "admin" | null>(null);
  const [search, setSearch] = useState("");
  const run = useRef(0);

  const load = useCallback(async (term: string, offset: number) => {
    const id = ++run.current;
    if (offset === 0) setFailed(null);
    try {
      const found = await listUsers({ ...(term.trim() ? { search: term.trim() } : {}), offset });
      if (id !== run.current) return;
      setUsers((before) => (offset === 0 ? found.users : [...(before ?? []), ...found.users]));
      setMore(found.more);
    } catch (error) {
      if (id === run.current && offset === 0) setFailed(error instanceof BackendUnavailableError ? "unavailable" : error instanceof ApiError && error.status === 403 ? "admin" : "error");
    } finally {
      if (id === run.current) setLoadingMore(false);
    }
  }, []);

  // A pause in typing starts the search, so each letter is not its own request.
  useEffect(() => {
    const wait = setTimeout(() => void load(search, 0), search ? 300 : 0);
    return () => clearTimeout(wait);
  }, [search, load]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <FlatList
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        data={users ?? []}
        keyExtractor={(user) => user.id}
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (!more || loadingMore || !users) return;
          setLoadingMore(true);
          void load(search, users.length);
        }}
        ListHeaderComponent={
          <View className="px-margin">
            <Text accessibilityRole="header" className="mb-item font-display text-[40px] leading-[46px] text-foreground">
              ALL ACCOUNTS
            </Text>
            {failed === "admin" ? (
              <Text className="text-[17px] leading-[22px] text-muted-foreground">Every account is shown to global admins only.</Text>
            ) : (
              <Input accessibilityLabel="Search accounts" value={search} onChangeText={setSearch} placeholder="Search by name or email" autoCapitalize="none" autoCorrect={false} returnKeyType="search" />
            )}
            {users || failed === "admin" ? undefined : failed ? (
              <View className="-mx-margin mt-item">
                <LoadFailed what="the accounts" unavailable={failed === "unavailable"} onRetry={() => void load(search, 0)} />
              </View>
            ) : (
              <View className="-mx-margin mt-item">
                <ListSkeleton hero={false} />
              </View>
            )}
          </View>
        }
        ListEmptyComponent={users ? <Text className="mt-item px-margin text-[17px] leading-[22px] text-muted-foreground">No account matches that search.</Text> : undefined}
        ListFooterComponent={loadingMore ? <ActivityIndicator className="mt-item" color={c.primary} /> : undefined}
        renderItem={({ item }) => (
          <View accessible className="min-h-[60px] justify-center px-margin py-stack">
            <Text className="text-[17px] leading-[22px] text-foreground" numberOfLines={1}>
              {item.name}
            </Text>
            <Text className="text-[13px] leading-[16px] text-muted-foreground" numberOfLines={1}>
              {[item.email, item.phone].filter(Boolean).join(" · ")}
            </Text>
            <Text className="text-[13px] leading-[16px] text-primary" numberOfLines={1}>
              {item.roles.length > 0 ? item.roles.map(word).join(", ") : "No role yet"}
            </Text>
          </View>
        )}
      />
    </KeyboardAvoidingView>
  );
}
