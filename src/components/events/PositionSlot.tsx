
import { useDroppable } from '@dnd-kit/core';
import { SquadPlayer, PositionSlot as PositionSlotType } from '@/types/teamSelection';

interface PositionSlotProps {
  id: string;
  position: PositionSlotType;
  player?: SquadPlayer;
  isCaptain?: boolean;
  isLarger?: boolean;
}

export const PositionSlot: React.FC<PositionSlotProps> = ({
  id,
  position,
  player,
  isCaptain = false,
  isLarger = false
}) => {
  const { isOver, setNodeRef } = useDroppable({
    id: id,
    data: {
      type: 'position',
      position: position
    }
  });

  const getPositionGroupColor = (position: string) => {
    const pos = position?.toLowerCase() || '';
    if (pos.includes('gk') || pos.includes('goalkeeper')) {
      return 'border-warning';
    } else if (pos.includes('cb') || pos.includes('lb') || pos.includes('rb') ||
               pos.includes('wb') || pos.includes('def') || pos.includes('dl') ||
               pos.includes('dr') || pos.includes('dc')) {
      return 'border-primary/30';
    } else if (pos.includes('cm') || pos.includes('dm') || pos.includes('am') ||
               pos.includes('mid') || pos.includes('ml') || pos.includes('mr') ||
               pos.includes('mc') || pos.includes('cdm') || pos.includes('cam')) {
      return 'border-primary';
    } else {
      return 'border-destructive';
    }
  };

  const positionGroupColor = getPositionGroupColor(position.positionName || position.abbreviation || '');

  return (
    <div
      ref={setNodeRef}
      className={`
        absolute flex flex-col items-center justify-center
        ${isLarger ? 'w-20 h-20' : 'w-16 h-16'}
        rounded-full border-2 border-dashed
        ${isOver
          ? 'border-solid border-primary/30 ring-4 ring-primary shadow-lg'
          : player
          ? 'border-transparent bg-transparent'
          : 'border-white/40 bg-white/10 hover:border-white/60 hover:bg-white/15'}
        transition-all duration-300 ease-out backdrop-blur-xs
      `}
      style={{
        left: `${position.x}%`,
        top: `${position.y}%`,
        transform: 'translate(-50%, -50%)',
      }}
    >
      {player ? null : (
        <div className="flex flex-col items-center justify-center text-center">
          <div className={`${isLarger ? 'text-xs' : 'text-xs'} font-bold text-muted-foreground mb-1`}>
            {position.abbreviation}
          </div>
          <div className={`${isLarger ? 'text-xs' : 'text-xs'} text-muted-foreground`}>
            {position.positionName}
          </div>
        </div>
      )}
    </div>
  );
};
