import { useLongPress } from '@/hooks/useLongPress';
import { KitShirt } from '@/components/shared/KitShirt';
import { lookFor } from '@/lib/line-up-look';
import { pickedName } from '@/lib/playerNames';
import { KitDesign } from '@/types/team';

interface SubstitutePlayer {
  id: string;
  name: string;
  squad_number: number;
  position: string;
  isUsed?: boolean;
  replacedPlayerName?: string;
  photo_url?: string;
}

interface GameDaySubstituteBenchProps {
  substitutes: SubstitutePlayer[];
  onPlayerLongPress: (playerId: string) => void;
  kitDesign?: KitDesign | undefined;
}

function Substitute({ player, design, onLongPress }: { player: SubstitutePlayer; design: Partial<KitDesign>; onLongPress: () => void }) {
  return (
    <li className="flex cursor-pointer flex-col items-center" {...useLongPress(onLongPress)}>
      <KitShirt design={design} width={46} side="back" squadNumber={player.squad_number} />
      <span className="max-w-full truncate text-xs font-semibold leading-5">{pickedName(player)}</span>
    </li>
  );
}

/** The bench on match day, each in the shirt they will wear. */
export function GameDaySubstituteBench({ substitutes, onPlayerLongPress, kitDesign }: GameDaySubstituteBenchProps) {
  const { kit } = lookFor({ name: '', kit_designs: { home: kitDesign } }, '', 'home');
  return (
    <section aria-label="Bench" className="mb-4 mt-6 w-full max-w-[480px] rounded-xl bg-card px-4 pb-3 pt-2 lg:w-80">
      <h3 className="flex min-h-9 items-center font-display text-[17px] font-semibold tracking-wide">BENCH · {substitutes.length}</h3>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-y-2">
        {substitutes.map((player) => <Substitute key={player.id} player={player} design={kit} onLongPress={() => onPlayerLongPress(player.id)} />)}
      </ul>
    </section>
  );
}
