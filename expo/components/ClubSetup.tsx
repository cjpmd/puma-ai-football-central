import { useCallback, useEffect, useState } from "react";
import { Pressable, Text } from "react-native";

import { useToast } from "@/components/ui/Toast";
import { ApiError, changeClubSetup, getClubSetup, type GetClubSetupOutput } from "@/lib/api.gen";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { serverReason } from "@/lib/problem";

export type ClubSetup = GetClubSetupOutput;
export type ClubChange = Parameters<typeof changeClubSetup>[0]["change"];

export const CLUB_ONLY = "This is for the club's admins and chair.";

/** A club's officials, year groups and facilities as the server holds them, and one way to change them that reports what went wrong in plain words. */
export function useClubSetup(clubId: string) {
  const toast = useToast();
  const [setup, setSetup] = useState<ClubSetup | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setSetup(await getClubSetup({ clubId }));
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, [clubId]);
  useEffect(() => {
    void load();
  }, [load]);

  const change = useCallback(
    async (work: ClubChange, done: string): Promise<boolean> => {
      setBusy(true);
      setProblem(null);
      try {
        setSetup(await changeClubSetup({ clubId, change: work }));
        toast.show({ message: done });
        return true;
      } catch (error) {
        setProblem(clubProblem(error));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [clubId, toast],
  );

  return { setup, failed, load, change, busy, problem, setProblem };
}

/** What went wrong with a club change, in plain words. */
export function clubProblem(error: unknown): string {
  if (error instanceof ApiError && error.status === 403) return "Only the club's admins and chair can change this.";
  if (error instanceof ApiError && (error.status === 400 || error.status === 404)) return `${serverReason(error)}.`;
  return "That wasn't saved. Check your connection and try again.";
}

/** A choice among several: filled when chosen. */
export function Chip({ label, on = false, onPress, check = false, disabled = false }: { label: string; on?: boolean; onPress: () => void; check?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole={check ? "checkbox" : "button"}
      {...(check ? { "aria-checked": on } : {})}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      className={on ? "min-h-[44px] justify-center rounded-control bg-primary px-4 active:opacity-80" : "min-h-[44px] justify-center rounded-control bg-secondary px-4 active:opacity-80"}
    >
      <Text className={on ? "text-[15px] font-semibold leading-[20px] text-primary-foreground" : "text-[15px] leading-[20px] text-foreground"}>{label}</Text>
    </Pressable>
  );
}
