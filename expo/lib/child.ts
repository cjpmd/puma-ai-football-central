import { useClub } from "./club";

/** The name of a player linked to this account, or null for anyone else. */
export function useChildName(playerId: string | undefined): string | null {
  const { me } = useClub();
  return me?.players.find((player) => player.id === playerId)?.name ?? null;
}
