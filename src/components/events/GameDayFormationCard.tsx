import { pickedName } from '@/lib/playerNames';
import { logger } from '@/lib/logger';
import React, { useState, useEffect } from 'react';
import { useLongPress } from '@/hooks/useLongPress';
import { GameDayPlayerEventMenu } from './GameDayPlayerEventMenu';
import { PitchBoard } from '@/components/lineup/Pitch';
import { lookFor } from '@/lib/line-up-look';
import { positionShort } from '@/lib/phone-rules';
import { KitDesign } from '@/types/team';
import { MatchEvent, MatchEventType, PlayerCardStatus } from '@/types/matchEvent';
import { matchEventService } from '@/services/matchEventService';
import { playerMatchStatsService } from '@/services/stats/playerMatchStatsService';
import { toast } from 'sonner';

interface PlayerPosition {
  playerId: string;
  playerName: string;
  squadNumber: number;
  position: string;
  positionGroup: 'goalkeeper' | 'defender' | 'midfielder' | 'forward';
  x: number;
  y: number;
  isCaptain?: boolean;
  minutesPlayed?: number;
  isSubstitute?: boolean;
  replacedPlayerId?: string;
  replacedPlayerName?: string;
  photoUrl?: string;
}

interface SubstitutePlayer {
  id: string;
  name: string;
  squad_number: number;
  position: string;
  isUsed?: boolean;
  photo_url?: string;
}

interface PitchPlayerProps {
  pos: PlayerPosition;
  eventId: string;
  teamId: string;
  cardStatus: PlayerCardStatus;
  substitutes: SubstitutePlayer[];
  renderPlayerBadges: (playerId: string) => React.ReactNode;
  onEventSelect: (playerId: string, eventType: MatchEventType) => void;
  onEventDelete: () => void;
  onSubstitution: (playerOffId: string, playerOnId: string, playerOffName: string, playerOnName: string) => void;
  children: React.ReactNode;
}

// Separate component to properly use hooks for each player
const PitchPlayer: React.FC<PitchPlayerProps> = ({
  pos,
  eventId,
  teamId,
  cardStatus,
  substitutes,
  renderPlayerBadges,
  onEventSelect,
  onEventDelete,
  onSubstitution,
  children,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const isGoalkeeper = pos.positionGroup === 'goalkeeper';
  
  const longPressHandlers = useLongPress(() => {
    setIsMenuOpen(true);
  });

  return (
    <GameDayPlayerEventMenu
      eventId={eventId}
      playerId={pos.playerId}
      playerName={pos.playerName}
      teamId={teamId}
      isGoalkeeper={isGoalkeeper}
      cardStatus={cardStatus}
      availableSubstitutes={substitutes}
      onEventSelect={(eventType) => onEventSelect(pos.playerId, eventType)}
      onEventDelete={onEventDelete}
      onSubstitution={onSubstitution}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={`${pos.playerName}: record a match event`}
        onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.currentTarget.click(); } }}
        className="relative flex w-full cursor-pointer flex-col items-center rounded-lg focus-visible:outline-2 focus-visible:outline-white"
        style={{ touchAction: 'manipulation' }}
        {...longPressHandlers}
      >
        {/* Show replaced player name label */}
        {pos.replacedPlayerName && (
          <div className="absolute -top-3 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded bg-warning px-2 text-[11px] font-bold leading-4 text-black">
            {pickedName({ id: pos.replacedPlayerId, name: pos.replacedPlayerName })}
          </div>
        )}
        
        {renderPlayerBadges(pos.playerId)}
        {children}
      </div>
    </GameDayPlayerEventMenu>
  );
};

interface GameDayFormationCardProps {
  eventId: string;
  teamId: string;
  periodNumber: number;
  formation: string;
  positions: PlayerPosition[];
  periodDuration: number;
  substitutes: SubstitutePlayer[];
  matchEvents: MatchEvent[];
  onEventCreated: (event: MatchEvent) => void;
  onSubstitution?: (playerOffId: string, playerOnId: string) => void;
  currentMinute?: number;
  kitDesign?: KitDesign;
  goalkeeperKitDesign?: KitDesign;
  gameFormat?: string;
  teamName: string;
  /** How wide to draw the pitch. */
  width: number;
}

export const GameDayFormationCard: React.FC<GameDayFormationCardProps> = ({
  eventId,
  teamId,
  periodNumber,
  formation,
  positions,
  periodDuration,
  substitutes,
  matchEvents,
  onEventCreated,
  onSubstitution,
  currentMinute = 0,
  kitDesign,
  goalkeeperKitDesign,
  gameFormat,
  teamName,
  width,
}) => {
  const [playerCardStatuses, setPlayerCardStatuses] = useState<Record<string, PlayerCardStatus>>({});

  useEffect(() => {
    const loadCardStatuses = async () => {
      const statuses: Record<string, PlayerCardStatus> = {};
      for (const pos of positions) {
        const status = await matchEventService.getPlayerCardStatus(eventId, pos.playerId);
        statuses[pos.playerId] = status;
      }
      setPlayerCardStatuses(statuses);
    };

    loadCardStatuses();
  }, [eventId, positions, matchEvents]);

  const handleEventSelect = async (playerId: string, eventType: MatchEventType) => {
    try {
      const newEvent = await matchEventService.createMatchEvent({
        eventId,
        playerId,
        teamId,
        eventType,
        minute: currentMinute,
        periodNumber
      });

      toast.success(`${eventType.replace('_', ' ')} recorded!`);
      onEventCreated(newEvent);
      await playerMatchStatsService.updateEventPlayerStats(eventId);
    } catch (error) {
      logger.error('Error creating match event:', error);
      toast.error('Failed to record event');
    }
  };

  const handleEventDelete = async () => {
    try {
      await playerMatchStatsService.updateEventPlayerStats(eventId);
      toast.success('Event deleted');
    } catch (error) {
      logger.error('Error updating stats after delete:', error);
    }
  };

  const handleSubstitution = async (playerOffId: string, playerOnId: string, playerOffName: string, playerOnName: string) => {
    try {
      const newEvent = await matchEventService.createSubstitution({
        eventId,
        playerOffId,
        playerOnId,
        playerOffName,
        playerOnName,
        teamId,
        minute: currentMinute,
        periodNumber
      });
      toast.success(`${pickedName({ id: playerOffId, name: playerOffName })} → ${pickedName({ id: playerOnId, name: playerOnName })}`);
      
      if (onSubstitution) {
        onSubstitution(playerOffId, playerOnId);
      }
      
      onEventCreated(newEvent);
    } catch (error) {
      logger.error('Error creating substitution:', error);
      toast.error("Failed to create substitution");
    }
  };

  const getPlayerEvents = (playerId: string) => {
    return matchEvents.filter(e => e.player_id === playerId);
  };

  const renderPlayerBadges = (playerId: string) => {
    const events = getPlayerEvents(playerId);
    if (events.length === 0) return null;

    const goals = events.filter(e => e.event_type === 'goal').length;
    const assists = events.filter(e => e.event_type === 'assist').length;
    const yellowCards = events.filter(e => e.event_type === 'yellow_card').length;
    const redCards = events.filter(e => e.event_type === 'red_card').length;
    const substitutions = events.filter(e => e.event_type === 'substitution').length;

    const badges = [];
    
    if (goals > 0) {
      badges.push(
        <div key="goals" className="event-badge-mini goal">
          {goals > 1 ? goals : '⚽'}
        </div>
      );
    }
    if (assists > 0) {
      badges.push(
        <div key="assists" className="event-badge-mini assist">
          A
        </div>
      );
    }
    if (yellowCards > 0) {
      badges.push(
        <div key="yellow" className="event-badge-mini yellow-card" />
      );
    }
    if (redCards > 0) {
      badges.push(
        <div key="red" className="event-badge-mini red-card" />
      );
    }
    if (substitutions > 0) {
      badges.push(
        <div key="sub" className="event-badge-mini substitution">
          ↔
        </div>
      );
    }

    return badges.length > 0 ? (
      <div className="event-badges-enhanced">
        {badges}
      </div>
    ) : null;
  };

  const look = lookFor({ name: teamName, kit_designs: { home: kitDesign, goalkeeper: goalkeeperKitDesign } }, gameFormat ?? '', 'home');

  return (
    <div className="flex flex-col items-center gap-1 pb-3">
      <p className="text-[13px] font-semibold text-muted-foreground">{formation}</p>
      <PitchBoard
        look={look}
        width={width}
        players={positions.map((pos) => ({
          key: pos.playerId,
          x: pos.x,
          y: pos.y,
          position: positionShort(pos.position),
          keeper: pos.positionGroup === 'goalkeeper',
          player: { name: pickedName({ id: pos.playerId, name: pos.playerName }), number: pos.squadNumber, captain: pos.isCaptain ?? false },
        }))}
      >
        {(_, index, drawn) => {
          const pos = positions[index]!;
          return (
            <PitchPlayer
              pos={pos}
              eventId={eventId}
              teamId={teamId}
              cardStatus={playerCardStatuses[pos.playerId] || { hasYellow: false, hasRed: false }}
              substitutes={substitutes}
              renderPlayerBadges={renderPlayerBadges}
              onEventSelect={handleEventSelect}
              onEventDelete={handleEventDelete}
              onSubstitution={handleSubstitution}
            >
              {drawn()}
            </PitchPlayer>
          );
        }}
      </PitchBoard>
    </div>
  );
};
