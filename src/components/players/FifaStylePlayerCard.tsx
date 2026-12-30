import { shownName } from '@/lib/playerNames';
import { CARD_LOOKS, cardLook } from '@/lib/playerCard';
import { cn } from '@/lib/utils';
import { CardArt } from './CardArt';

import { logger } from '@/lib/logger';
import React, { useState, useEffect, useRef } from 'react';
import { Player, Team } from '@/types';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Settings, Camera, ArrowLeft, User, Calendar, Hash, Shirt, Award, Users, Brain, Target, MessageSquare, BarChart3, UserMinus, RefreshCw, Edit, X, AlertTriangle, Trash2 } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { useAuth } from '@/contexts/AuthContext';
import { useAuthorization } from '@/contexts/AuthorizationContext';
import { PLAY_STYLE_ICON_MAP, PlayStyleIcon } from '@/components/icons/PlayStyleIcons';
import {
  FIFA_PLAY_STYLES,
  FIFA_PLAY_STYLES_BY_CATEGORY,
  FIFA_CATEGORY_ORDER,
  FIFA_CATEGORY_LABELS,
  FIFA_CATEGORY_COLORS,
} from '@/data/fifaPlayStyles';
import { PlayerCard } from '@/components/players/PlayerCard';
import { useTeamCards } from '@/hooks/useTeamCards';
import { MobileImageEditor } from '@/components/players/MobileImageEditor';
import { formatFileSize, isHeicFormat, isSupportedImageFormat } from '@/utils/imageUtils';
import { pickPhoto, isNativePlatform } from '@/utils/cameraUtils';

interface FifaStylePlayerCardProps {
  player: Player;
  team?: Team;
  onEdit?: (player: Player) => void;
  onManageParents?: (player: Player) => void;
  linkedParentsCount?: number;
  onRemoveFromSquad?: (player: Player) => void;
  onUpdatePhoto?: (player: Player, file: File) => void;
  onDeletePhoto?: (player: Player) => void;
  onSaveFunStats?: (player: Player, stats: Record<string, number>) => void;
  onSavePlayStyle?: (player: Player, playStyles: string[]) => void;
  onSaveCardDesign?: (player: Player, designId: string) => void;
  onManageAttributes?: (player: Player) => void;
  onManageObjectives?: (player: Player) => void;
  onManageComments?: (player: Player) => void;
  onViewStats?: (player: Player) => void;
  onViewHistory?: (player: Player) => void;
  onTransferPlayer?: (player: Player) => void;
  onLeaveTeam?: (player: Player) => void;
  onClose?: () => void;
}

export const FifaStylePlayerCard: React.FC<FifaStylePlayerCardProps> = ({
  player,
  team,
  onEdit,
  onManageParents,
  linkedParentsCount,
  onRemoveFromSquad,
  onUpdatePhoto,
  onDeletePhoto,
  onSaveFunStats,
  onSavePlayStyle,
  onSaveCardDesign,
  onManageAttributes,
  onManageObjectives,
  onManageComments,
  onViewStats,
  onViewHistory,
  onTransferPlayer,
  onLeaveTeam,
  onClose
}) => {
  const { toast } = useToast();
  const [flipped, setFlipped] = useState(false);
  const showsCards = useTeamCards(team?.id || player.team_id);

  const { user, profile, loading: authLoading } = useAuth();
  const { hasPermission, loading: authzLoading } = useAuthorization();
  const [canManageCard, setCanManageCard] = useState(false);
  const [isUserStaffContext, setIsUserStaffContext] = useState(false);

  // Image editing state
  const [showImageEditor, setShowImageEditor] = useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);
  const photoFileInputRef = useRef<HTMLInputElement>(null);

  // Cleanup any object URLs we create
  useEffect(() => {
    return () => {
      if (selectedImageUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(selectedImageUrl);
      }
    };
  }, [selectedImageUrl]);

  // Updated parsePlayStyles function - robust to multiple input formats
  // Supports: JSON string array, plain array, comma-separated string, single string
  const parsePlayStyles = (playStyleData: string | string[] | undefined): string[] => {
    let rawStyles: string[] = [];
    if (!playStyleData) {
      // No data, empty styles
      return [];
    }
    
    if (Array.isArray(playStyleData)) {
      // Plain array (already parsed or passed directly)
      rawStyles = playStyleData.map(s => String(s).trim()).filter(Boolean);
    } else if (typeof playStyleData === 'string') {
      const trimmed = playStyleData.trim();
      if (!trimmed) return [];
      
      // Try JSON parsing first
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            rawStyles = parsed.map(s => String(s).trim()).filter(Boolean);
          } else if (typeof parsed === 'string' && parsed.trim()) {
            rawStyles = [parsed.trim()];
          }
        } catch {
          // JSON parse failed, try comma-separated fallback
          if (trimmed.includes(',')) {
            rawStyles = trimmed.split(',').map(s => s.trim()).filter(Boolean);
          } else {
            rawStyles = [trimmed];
          }
        }
      } else if (trimmed.includes(',')) {
        // Comma-separated string
        rawStyles = trimmed.split(',').map(s => s.trim()).filter(Boolean);
      } else {
        // Single value string
        rawStyles = [trimmed];
      }
    }
    
    // Filter out legacy values no longer present in the current FIFA play styles list,
    // de-duplicate, and limit to 3. Legacy values self-heal on next save.
    const validValues = new Set(FIFA_PLAY_STYLES.map(s => s.value));
    return [...new Set(rawStyles)].filter(v => validValues.has(v)).slice(0, 3);
  };

  const [selectedDesign, setSelectedDesign] = useState(player.cardDesignId || "goldBallon");
  const [funStats, setFunStats] = useState(player.funStats || {});
  const [selectedPlayStyles, setSelectedPlayStyles] = useState<string[]>(
    parsePlayStyles(player.playStyle)
  );
  const [showPlayStylesManager, setShowPlayStylesManager] = useState(false);

  useEffect(() => {
    const parsed = parsePlayStyles(player.playStyle);
    if (JSON.stringify(parsed) !== JSON.stringify(selectedPlayStyles)) {
      setSelectedPlayStyles(parsed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.playStyle]);
  
  // Separate effect for funStats and design to avoid coupling
  useEffect(() => {
    setFunStats(player.funStats || {});
    setSelectedDesign(player.cardDesignId || "goldBallon");
  }, [player.funStats, player.cardDesignId]);

  // useEffect to determine if the current user can manage this card and if they are staff
  useEffect(() => {
    if (authLoading || authzLoading || !user || !profile || !player) {
      setCanManageCard(false);
      setIsUserStaffContext(false); // Reset staff context
      return;
    }

    let canManage = false;
    let isStaff = false; // Local variable to determine if access is due to staff role

    // Check staff permissions first
    const targetTeamId = team?.id || player.team_id;
    if (targetTeamId && hasPermission({ resource: 'players', action: 'manage', resourceId: targetTeamId })) {
      canManage = true;
      isStaff = true;
    } else if (hasPermission({ resource: 'players', action: 'manage', ...(targetTeamId ? { resourceId: targetTeamId } : {}) })) { // Broader manage permission (e.g., club admin, global admin)
      canManage = true;
      isStaff = true;
    }

    // If not identified as staff yet, check if player or parent
    if (!isStaff) {
      if (player.user_id && profile.id === player.user_id) { // Player themselves
        canManage = true;
      } else if (profile.managed_player_ids && profile.managed_player_ids.includes(player.id)) { // Parent/guardian
        canManage = true;
      }
    }
    
    setCanManageCard(canManage);
    setIsUserStaffContext(isStaff); // Set the staff context state

  }, [user, profile, player, team, hasPermission, authLoading, authzLoading]);

  const look = cardLook(selectedDesign);

  // Calculate age from date of birth
  const calculateAge = (dateOfBirth: string) => {
    if (!dateOfBirth) return 0;
    const today = new Date();
    const birthDate = new Date(dateOfBirth);
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  };

  // Get top 2 positions with minutes (excluding SUB and TBD)
  const getTopPositions = () => {
    const minutesByPosition = player.matchStats?.minutesByPosition || {};
    const filteredPositions = Object.entries(minutesByPosition)
      .filter(([position]) => position !== 'SUB' && position !== 'TBD') // Exclude SUB and TBD
      .map(([position, minutes]) => ({
        position,
        minutes: Number(minutes) || 0
      }))
      .filter(p => p.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 2);

    // Add appropriate number of plus signs for top 2
    return filteredPositions.map((pos, index) => ({
      ...pos,
      display: index === 0 ? `${pos.position}+++` : `${pos.position}++`
    }));
  };

  // Check for missing critical information
  const getMissingInfoAlerts = () => {
    const alerts = [];
    
    // Check for missing name (first name or surname)
    const fullName = player.name || '';
    const nameParts = fullName.trim().split(' ').filter(part => part.length > 0);
    
    if (nameParts.length === 0) {
      alerts.push({ icon: User, message: 'Missing player name' });
    } else if (nameParts.length === 1) {
      alerts.push({ icon: User, message: 'Missing first name or surname' });
    }
    
    if (!player.dateOfBirth) {
      alerts.push({ icon: Calendar, message: 'Missing date of birth' });
    }
    
    if (!player.squadNumber || player.squadNumber === 0) {
      alerts.push({ icon: Hash, message: 'Missing squad number' });
    }
    
    const kitSizes = player.kit_sizes || {};
    if (Object.keys(kitSizes).length === 0 || !kitSizes.nameOnShirt) {
      alerts.push({ icon: Shirt, message: 'Missing kit information' });
    }
    
    return alerts;
  };

  const updateStat = (key: string, value: string) => {
    const numValue = Math.min(99, Math.max(0, parseInt(value) || 0));
    const updatedStats = { ...funStats, [key]: numValue };
    setFunStats(updatedStats);
    
    // Save immediately when value changes
    if (onSaveFunStats) {
      onSaveFunStats(player, updatedStats);
    }
  };

  const togglePlayStyle = (styleValue: string) => {
    let newStyles;
    if (selectedPlayStyles.includes(styleValue)) {
      newStyles = selectedPlayStyles.filter(s => s !== styleValue);
    } else if (selectedPlayStyles.length < 3) {
      newStyles = [...selectedPlayStyles, styleValue];
    } else {
      return; // Max 3 styles
    }
    
    setSelectedPlayStyles(newStyles);
    if (onSavePlayStyle) {
      onSavePlayStyle(player, newStyles);
    }
  };

  const isGoalkeeper = player.type === 'goalkeeper';
  const funStatLabels = isGoalkeeper
    ? [
        { key: "DIV", label: "Diving" },
        { key: "HAN", label: "Handling" },
        { key: "KIC", label: "Kicking" },
        { key: "REF", label: "Reflexes" },
        { key: "SPE", label: "Speed" },
        { key: "POS", label: "Positioning" }
      ]
    : [
        { key: "PAC", label: "Pace" },
        { key: "SHO", label: "Shooting" },
        { key: "PAS", label: "Passing" },
        { key: "DRI", label: "Dribbling" },
        { key: "DEF", label: "Defending" },
        { key: "PHY", label: "Physical" }
      ];

  const age = calculateAge(player.dateOfBirth || '');
  const topPositions = getTopPositions();
  const missingInfoAlerts = getMissingInfoAlerts();
  const hasAlerts = missingInfoAlerts.length > 0;
  const isCaptain = (player.matchStats?.captainGames ?? 0) > 0;
  const captainCount = player.matchStats?.captainGames || 0;
  const potmCount = player.matchStats?.playerOfTheMatchCount || 0;

  const determinedDisplayName = shownName(player, 'No Name');

  const openEditorWithFile = (file: File) => {
    if (isHeicFormat(file)) {
      toast({
        title: 'Unsupported Photo Format',
        description: 'HEIC/HEIF is not supported. Please choose a JPEG, PNG, or WebP image.',
        variant: 'destructive',
      });
      return;
    }
    if (!isSupportedImageFormat(file)) {
      toast({
        title: 'Unsupported Photo Format',
        description: `Unsupported type: ${file.type || 'unknown'}. Please choose JPEG, PNG, or WebP.`,
        variant: 'destructive',
      });
      return;
    }
    if (selectedImageUrl?.startsWith('blob:')) URL.revokeObjectURL(selectedImageUrl);
    toast({ title: 'Photo Selected', description: `${file.name} (${formatFileSize(file.size)})` });
    const objectUrl = URL.createObjectURL(file);
    logger.log('[FifaStylePlayerCard] Opening editor with blob URL:', objectUrl, 'file:', file.name, file.type, file.size);
    setSelectedImageUrl(objectUrl);
    setShowImageEditor(true);
  };

  const handlePhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) openEditorWithFile(file);
  };

  const handleCameraButtonClick = async () => {
    try {
      const file = await pickPhoto('prompt');
      if (file) {
        openEditorWithFile(file);
      } else {
        photoFileInputRef.current?.click();
      }
    } catch {
      // User cancelled — ignore
    }
  };

  const handleSaveEditedImage = (blob: Blob) => {
    const file = new File([blob], 'player-photo.jpg', { type: 'image/jpeg' });
    if (onUpdatePhoto) {
      onUpdatePhoto(player, file);
    }
    setShowImageEditor(false);

    if (selectedImageUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(selectedImageUrl);
    }
    setSelectedImageUrl(null);
  };

  const handleCancelImageEdit = () => {
    setShowImageEditor(false);
    if (selectedImageUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(selectedImageUrl);
    }
    setSelectedImageUrl(null);
  };

  const handleSaveDesign = (designId: string) => {
    setSelectedDesign(designId);
    if (onSaveCardDesign) {
      onSaveCardDesign(player, designId);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(word => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const getPlayStyleIcon = (styleValue: string): React.ReactNode => {
    const Icon = PLAY_STYLE_ICON_MAP[styleValue];
    if (!Icon) return null;
    return <Icon size={24} />;
  };

  // Updated getFaceStyle with explicit typing
  type AllowedPointerEvents = "auto" | "none";
  const getFaceStyle = (face: "front" | "back"): React.CSSProperties => {
    // face is visible if:
    //  - front face, not flipped
    //  - back face, flipped
    const isVisible = (face === "front" && !flipped) || (face === "back" && flipped);
    return {
      zIndex: isVisible ? 20 : 10,
      pointerEvents: isVisible ? "auto" : "none" as AllowedPointerEvents,
    };
  };

  // --- Handler for Player Action buttons ---
  const handleButtonAction = (
    e: React.MouseEvent<HTMLButtonElement>,
    handler?: (player: Player) => void,
    actionName?: string
  ) => {
    logger.log(`[FifaCard] handleButtonAction: Action "${actionName}" for player "${player.name}". Flipped: ${flipped}`);
    e.preventDefault();
    e.stopPropagation();
    if (handler) {
      logger.log(`[FifaCard] Handler found for "${actionName}". Executing handler.`);
      handler(player);
    } else {
      logger.warn(`[FifaCard] No handler provided for action "${actionName}".`);
      if (toast) {
        toast({
          title: "Action Not Implemented",
          description: `The action "${actionName}" is not available for this player.`,
          variant: "destructive",
        });
      } else {
        logger.error("[FifaCard] Toast function is not available to report unimplemented action.");
      }
    }
  };

  // Container with perspective for 3D effect
  // The team's choice is not known yet: hold the space rather than flash a card that is turned off.
  if (showsCards === undefined) {
    return <div className="h-[300px] w-full max-w-xs animate-pulse rounded-3xl bg-card" aria-hidden="true" />;
  }
  if (!showsCards) {
    return (
      <div className="w-full max-w-xs mx-auto space-y-2">
        <PlayerCard
          player={player}
          showSubscription={isUserStaffContext}
          {...(canManageCard
            ? {
                ...(onEdit ? { onEdit } : {}),
                ...(onManageParents ? { onManageParents } : {}),
                ...(onUpdatePhoto ? { onUpdatePhoto } : {}),
                ...(onDeletePhoto ? { onDeletePhoto } : {}),
                ...(onManageAttributes ? { onManageAttributes } : {}),
                ...(onManageObjectives ? { onManageObjectives } : {}),
                ...(onManageComments ? { onManageComments } : {}),
                ...(onViewStats ? { onViewStats } : {}),
                ...(onViewHistory ? { onViewHistory } : {}),
              }
            : {})}
          {...(isUserStaffContext
            ? {
                ...(onRemoveFromSquad ? { onRemoveFromSquad } : {}),
                ...(onTransferPlayer ? { onTransfer: onTransferPlayer } : {}),
                ...(onLeaveTeam ? { onLeave: onLeaveTeam } : {}),
              }
            : {})}
        />
        {onClose && (
          <Button variant="secondary" className="w-full" onClick={onClose}>
            Close
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="w-full max-w-[320px] mx-auto aspect-[2/3]" style={{ perspective: '1000px' }}>
      <div 
        className="relative w-full h-full transition-transform duration-700"
        style={{
          transformStyle: 'preserve-3d',
          transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
          zIndex: 100, 
          position: 'relative'
        }}
      >
        {/* Front of card, drawn as on the phone. The side facing away is out of reach of the keyboard and screen readers too. */}
        <div inert={flipped} className="absolute inset-0 h-full w-full" style={{ ...getFaceStyle("front"), backfaceVisibility: 'hidden' }}>
          <CardArt look={look} />
          <div className="relative flex h-full flex-col px-6 pb-5 pt-5 text-white">
            <div className="flex items-start justify-between">
              <div className="font-display font-bold">
                <div className="text-[52px] leading-[54px] tabular-nums">{player.squadNumber || '–'}</div>
                {topPositions.map((pos) => <div key={pos.position} className="text-[17px] font-semibold leading-[21px]" style={{ color: look.light }}>{pos.position}</div>)}
              </div>
              <div className="relative z-20 flex gap-1.5">
                {onClose && (
                  <Button aria-label="Close" variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); onClose(); }} className="h-10 w-10 rounded-full bg-black/45 text-white hover:bg-black/60"><X className="h-4 w-4" /></Button>
                )}
                {canManageCard && (
                  <Button aria-label={`Manage ${determinedDisplayName}`} variant="ghost" size="icon" onClick={() => setFlipped(true)} className="h-10 w-10 rounded-full bg-black/45 text-white hover:bg-black/60"><Settings className="h-4 w-4" /></Button>
                )}
              </div>
            </div>

            <div className="absolute inset-x-0 top-9 z-10 flex flex-col items-center">
              <div className="relative">
                <div className="grid h-36 w-36 place-items-center overflow-hidden rounded-full border-[3px] bg-black/25 font-display text-5xl font-bold" style={{ borderColor: look.light }}>
                  {player.photoUrl ? (
                    <img src={player.photoUrl} alt={determinedDisplayName} className="h-full w-full object-cover object-center" onError={(e) => logger.error('[FifaCard] Photo failed to load:', player.photoUrl, e)} />
                  ) : player.name ? getInitials(player.name) : 'PL'}
                </div>
                {onUpdatePhoto && canManageCard && (
                  <>
                    <button type="button" aria-label="Change the photo" onClick={handleCameraButtonClick} className="absolute bottom-0 right-0 grid h-10 w-10 place-items-center rounded-full bg-black/70 text-white transition-colors hover:bg-black"><Camera className="h-4 w-4" /></button>
                    {/* Web fallback — not shown on native */}
                    {!isNativePlatform() && <input ref={photoFileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoUpload} className="hidden" />}
                  </>
                )}
              </div>
              <div className="-mt-3 flex gap-1">
                {isCaptain && <span title={`Captain ${captainCount} times`} className="flex h-[26px] items-center gap-1 rounded-full bg-black/60 px-2 text-[13px] font-bold"><span className="font-display text-[15px]">C</span>{captainCount}</span>}
                {potmCount > 0 && <span title={`Player of the match ${potmCount} times`} className="flex h-[26px] items-center gap-1 rounded-full bg-black/60 px-2 text-[13px] font-bold"><Award className="h-3.5 w-3.5" />{potmCount}</span>}
              </div>
            </div>

            <div className="mt-auto">
              <h3 className="truncate text-center font-display text-[40px] font-bold uppercase leading-[46px]">{determinedDisplayName}</h3>
              <div className="my-2 h-px opacity-60" style={{ backgroundColor: look.light }} />
              <div className="flex">
                {funStatLabels.map((stat) => (
                  <div key={stat.key} className="flex-1 text-center" title={stat.label}>
                    <div className="text-xs font-semibold leading-4" style={{ color: look.light }}>{stat.key}</div>
                    <div className="font-display text-[28px] font-bold leading-8 tabular-nums">{funStats[stat.key] || '–'}</div>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex h-8 items-center justify-center gap-2">{selectedPlayStyles.map((style, index) => <div key={index}>{getPlayStyleIcon(style)}</div>)}</div>
              <div className="mt-2 flex justify-between text-[13px] font-semibold leading-[18px]">
                <span>{player.dateOfBirth ? `Age ${age}` : ''}</span>
                <span>{isGoalkeeper ? 'Goalkeeper' : 'Outfield'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Back of card - management view */}
        <div 
          inert={!flipped}
          className={
            `absolute inset-0 w-full h-full rounded-3xl border-2 bg-card overflow-hidden flex flex-col`
          }
          style={{
            ...getFaceStyle("back"),
            borderColor: look.metal,
            backfaceVisibility: 'hidden',
            transform: 'rotateY(180deg)',
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%'
          }}
        >
          <div className="flex items-center justify-between pl-4 pr-2 pt-2">
            <span className="truncate font-display text-[22px] font-bold uppercase leading-7">{determinedDisplayName}</span>
            <Button variant="ghost" size="sm" className="text-primary" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setFlipped(false); }}>Done</Button>
          </div>

          <div className="relative z-[1] flex-1 space-y-4 overflow-y-auto p-3">
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { label: 'Details', Icon: Edit, act: onEdit },
                { label: linkedParentsCount ? `Parents ${linkedParentsCount}` : 'Parents', Icon: Users, act: onManageParents },
                { label: 'Attributes', Icon: Brain, act: onManageAttributes },
                { label: 'Objectives', Icon: Target, act: onManageObjectives },
                { label: 'Comments', Icon: MessageSquare, act: onManageComments },
                { label: 'Statistics', Icon: BarChart3, act: onViewStats },
                { label: 'History', Icon: Calendar, act: onViewHistory },
                { label: 'Transfer', Icon: RefreshCw, act: isUserStaffContext ? onTransferPlayer : undefined },
                { label: 'Leave team', Icon: UserMinus, act: isUserStaffContext ? onLeaveTeam : undefined, away: true },
              ]).filter((entry) => entry.act).map(({ label, Icon, act, away }) => (
                <button key={label} type="button" onClick={(e) => handleButtonAction(e, act, label)} className="flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-lg bg-secondary text-xs font-semibold transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
                  <Icon className={cn('h-5 w-5', away && 'text-destructive')} style={away ? undefined : { color: look.metal }} />
                  {label}
                </button>
              ))}
            </div>
            {missingInfoAlerts.length > 0 ? <p className="text-[13px] leading-[17px] text-muted-foreground">Still to add: {missingInfoAlerts.map((alert) => alert.message.replace(/^Missing /, '')).join(', ')}.</p> : null}

            {/* Photo Management */}
            {onDeletePhoto && player.photoUrl && (
              <div className="border-t border-white/20 pt-3">
                <label className="text-sm font-medium mb-2 block text-white">Photo Management</label>
                <Button
                  variant="destructive"
                  size="sm"
                  className="w-full text-xs"
                  onClick={e => handleButtonAction(e, onDeletePhoto, 'Delete Photo')}
                  title="Delete Photo"
                >
                  <Trash2 className="h-3 w-3 mr-2" />
                  Delete Photo
                </Button>
              </div>
            )}

            {/* Play Style Selector */}
            <div className="border-t border-white/20 pt-3">
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-white">Play Styles</label>
                <span className="text-xs text-muted-foreground">
                  Selected: {selectedPlayStyles.length}/3
                </span>
              </div>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-0.5">
                {FIFA_CATEGORY_ORDER.map(cat => {
                  const styles = FIFA_PLAY_STYLES_BY_CATEGORY[cat];
                  const color = FIFA_CATEGORY_COLORS[cat];
                  return (
                    <div key={cat}>
                      <div
                        className="text-[10px] font-semibold uppercase tracking-wider mb-1 px-0.5"
                        style={{ color }}
                      >
                        {FIFA_CATEGORY_LABELS[cat]}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {styles.map(style => {
                          const selected = selectedPlayStyles.includes(style.value);
                          const disabled = !selected && selectedPlayStyles.length >= 3;
                          return (
                            <button
                              key={style.value}
                              type="button"
                              title={style.label}
                              onClick={() => !disabled && togglePlayStyle(style.value)}
                              className={`rounded-full transition-all focus:outline-hidden ${
                                selected
                                  ? 'ring-2 ring-white ring-offset-1 ring-offset-card scale-110'
                                  : disabled
                                  ? 'opacity-40 cursor-not-allowed'
                                  : 'hover:scale-110 hover:ring-1 hover:ring-white/60 hover:ring-offset-1 hover:ring-offset-card'
                              }`}
                            >
                              <PlayStyleIcon value={style.value} size={32} />
                              {selected && (
                                <span className="sr-only">✓</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            
            {/* Fun Stats Editor */}
            <div>
              <label className="text-sm font-medium mb-2 block text-white">Ratings</label>
              <div className="grid grid-cols-3 gap-1">
                {funStatLabels.map(stat => (
                  <div key={stat.key} className="text-center">
                    <div className="text-xs mb-1 text-white">{stat.key}</div>
                    <Input
                      type="number"
                      min={0}
                      max={99}
                      value={funStats[stat.key] || ''}
                      onChange={(e) => updateStat(stat.key, e.target.value)}
                      className="w-full px-1 text-center font-display text-lg font-bold"
                      placeholder="--"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Card Design Selector */}
            <div>
              <label className="text-sm font-medium mb-2 block text-white">Card Design</label>
              <Select value={selectedDesign} onValueChange={handleSaveDesign}>
                <SelectTrigger className="w-full h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CARD_LOOKS.map(({ id, name }) => (
                    <SelectItem key={id} value={id}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </div>

      {/* Image Editor Modal */}
        {showImageEditor && selectedImageUrl && (
        <MobileImageEditor
          imageUrl={selectedImageUrl}
          onSave={handleSaveEditedImage}
            onCancel={handleCancelImageEdit}
        />
      )}
    </div>
  );
};

export default FifaStylePlayerCard;
