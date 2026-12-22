import { useCallback, useEffect, useState, type ReactElement } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { ApiError, changeTeamSetup, getTeamSetup, type GetTeamSetupOutput } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { space } from "@/lib/theme";
import { serverReason } from "@/lib/problem";

export type TeamSetup = GetTeamSetupOutput;
export type SetupChange = Parameters<typeof changeTeamSetup>[0]["change"];

/** A team's set-up as the server holds it, and one way to change it that reports what went wrong in plain words. */
export function useTeamSetup() {
  const toast = useToast();
  const { team, refresh } = useClub();
  const teamId = team?.id ?? null;
  const [setup, setSetup] = useState<TeamSetup | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!teamId) return;
    setFailed(null);
    try {
      setSetup(await getTeamSetup({ teamId }));
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, [teamId]);
  useEffect(() => {
    void load();
  }, [load]);

  const change = useCallback(
    async (work: SetupChange, done: string): Promise<boolean> => {
      if (!teamId) return false;
      setBusy(true);
      setProblem(null);
      try {
        setSetup(await changeTeamSetup({ teamId, change: work }));
        toast.show({ message: done });
        // The team's logo and name are shown elsewhere in the app.
        if (work.kind === "logo") void refresh();
        return true;
      } catch (error) {
        setProblem(
          error instanceof ApiError && error.status === 403
            ? "Only the team's manager and coaches can change this."
            : error instanceof ApiError && (error.status === 400 || error.status === 404)
              ? `${serverReason(error)}.`
              : "That wasn't saved. Check your connection and try again.",
        );
        return false;
      } finally {
        setBusy(false);
      }
    },
    [teamId, toast, refresh],
  );

  return { setup, failed, load, change, busy, problem, setProblem, teamName: team?.name ?? "" };
}

export function SetupLabel({ children }: { children: string }) {
  return <Text className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">{children}</Text>;
}

export function SetupProblem({ problem }: { problem: string | null }) {
  return problem ? (
    <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
      {problem}
    </Text>
  ) : null;
}

/** Remove, asked once: the first press asks, "Keep it" backs out, the second removes. */
export function RemoveButton({ label, confirmLabel, busy, onRemove }: { label: string; confirmLabel: string; busy: boolean; onRemove: () => void }) {
  const [asking, setAsking] = useState(false);
  return asking ? (
    <View className="mt-stack flex-row gap-stack">
      <Button variant="tinted" className="min-h-[48px] flex-1" onPress={() => setAsking(false)}>
        Keep it
      </Button>
      <Button
        className="min-h-[48px] flex-1 bg-destructive active:bg-destructive/90"
        disabled={busy}
        onPress={() => {
          setAsking(false);
          onRemove();
        }}
      >
        {confirmLabel}
      </Button>
    </View>
  ) : (
    <Button variant="ghost" className="mt-stack min-h-[48px]" disabled={busy} onPress={() => setAsking(true)}>
      {label}
    </Button>
  );
}

interface FrameProps<T> {
  title: string;
  state: { setup: { canEdit: boolean } | null; failed: "error" | "unavailable" | null; load: () => Promise<void> };
  /** Shown in place of the screen to someone who cannot change it. */
  denied?: string;
  /** Lets people who cannot change it see the list; the screen then leaves its forms out. */
  openToAll?: boolean;
  what: string;
  data: readonly T[];
  keyOf: (item: T) => string;
  row: (item: T) => ReactElement;
  /** Everything above the list: forms and explanations. */
  header?: ReactElement;
  /** One line shown when the list is empty. */
  empty?: string;
  footer?: ReactElement;
}

/** The frame every team set-up screen shares: its title, the load and staff-only states, and one scrolling list. */
export function SetupFrame<T>({ title, state, what, data, keyOf, row, header, empty, footer, denied, openToAll }: FrameProps<T>) {
  const insets = useSafeAreaInsets();
  const { setup, failed, load } = state;
  if (!setup) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>
        {failed ? <LoadFailed what={what} unavailable={failed === "unavailable"} onRetry={() => void load()} /> : <ListSkeleton hero={false} />}
      </View>
    );
  }
  if (!setup.canEdit && !openToAll) {
    return (
      <View className="flex-1 bg-background px-margin" style={{ paddingTop: space.inset }}>
        <Text className="text-[17px] leading-[22px] text-muted-foreground">{denied ?? "This is for the team's manager and coaches."}</Text>
      </View>
    );
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <FlatList
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        data={data}
        keyExtractor={keyOf}
        renderItem={({ item }) => row(item)}
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
        ListHeaderComponent={
          <View>
            <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
              {title}
            </Text>
            {header}
          </View>
        }
        ListEmptyComponent={empty ? <Text className="text-[17px] leading-[22px] text-muted-foreground">{empty}</Text> : undefined}
        ListFooterComponent={footer}
        ItemSeparatorComponent={Separator}
      />
    </KeyboardAvoidingView>
  );
}

function Separator() {
  return <View className="h-hairline bg-border" />;
}
