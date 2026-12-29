import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { type EventReply, loadEventReplies, saveEventReply } from '@/lib/event-replies';
import { logger } from '@/lib/logger';
import { wholeName } from '@/lib/playerNames';
import { formatPlayerName } from '@/utils/nameUtils';

interface QuickAvailabilityControlsProps {
  eventId: string;
  size?: 'sm' | 'md';
  /** Write "Going" and "Not going" beside the ticks. */
  labels?: boolean;
  onStatusChange?: (status: 'available' | 'unavailable') => void;
}

const answers = [
  { status: 'available', label: 'Going', Icon: Check, on: 'bg-teal-500 hover:bg-teal-600 text-white border-teal-500', off: 'hover:border-teal-400 hover:text-teal-600 hover:bg-teal-50' },
  { status: 'unavailable', label: 'Not going', Icon: X, on: 'bg-red-600 hover:bg-red-600 text-white border-red-500', off: 'hover:border-red-300 hover:text-red-500 hover:bg-red-50' },
] as const;

/** A row for each child, and for staff themselves, who was asked to an event. */
export const QuickAvailabilityControls: React.FC<QuickAvailabilityControlsProps> = ({ eventId, size = 'md', labels = false, onStatusChange }) => {
  const { user, profile } = useAuth();
  const [replies, setReplies] = useState<EventReply[]>([]);
  const [saving, setSaving] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let gone = false;
    loadEventReplies(eventId, userId)
      .then((found) => { if (!gone) setReplies(found); })
      .catch((error) => logger.error('Error loading replies:', error));
    return () => { gone = true; };
  }, [eventId, userId]);

  const answer = async (reply: EventReply, status: 'available' | 'unavailable') => {
    if (!userId || saving) return;
    setSaving(true);
    try {
      await saveEventReply(eventId, userId, reply, status);
      setReplies((all) => all.map((row) => (row.role === reply.role && row.playerId === reply.playerId ? { ...row, status } : row)));
      onStatusChange?.(status);
      toast.success(`${nameOf(reply)}: ${status === 'available' ? 'going' : 'not going'}`);
    } catch (error) {
      logger.error('Error saving a reply:', error);
      toast.error("That reply wasn't saved. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const nameOf = (reply: EventReply) =>
    reply.role === 'player'
      ? wholeName(reply.name ? { id: reply.playerId ?? undefined, name: reply.name } : null, 'Player')
      : formatPlayerName(profile?.name || 'Coach', 'firstName');

  if (replies.length === 0) return null;

  return (
    <div className="space-y-2">
      {replies.map((reply) => {
        const name = nameOf(reply);
        return (
          <div key={`${reply.role}-${reply.playerId}`} role="group" aria-label={name} className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-shrink">
              <Avatar className="h-7 w-7 flex-shrink-0">
                {reply.photoUrl && <AvatarImage src={reply.photoUrl} alt="" />}
                <AvatarFallback className="text-xs">{name.split(' ').map((word) => word[0]).join('').toUpperCase().slice(0, 2)}</AvatarFallback>
              </Avatar>
              <div className="flex flex-col min-w-0">
                <span className={`${size === 'sm' ? 'text-xs' : 'text-sm'} font-medium truncate`}>{name}</span>
                <span className="text-xs text-muted-foreground">{reply.role === 'staff' ? 'Coach' : 'Player'}</span>
              </div>
            </div>
            <div className="flex gap-1 flex-shrink-0">
              {answers.map(({ status, label, Icon, on, off }) => {
                const chosen = reply.status === status;
                return (
                  <Button
                    key={status}
                    size="sm"
                    variant={chosen ? 'default' : 'outline'}
                    aria-label={`${label}: ${name}`}
                    aria-pressed={chosen}
                    className={`${labels ? 'h-7 px-2.5 text-xs' : 'h-6 w-6 p-0 rounded-full'} ${chosen ? on : `border-muted-foreground/30 text-muted-foreground ${off}`}`}
                    onClick={() => answer(reply, status)}
                    // Not disabled, which would drop the keyboard's place on the page while a reply is saved. `answer` ignores a second press.
                    aria-disabled={saving}
                  >
                    <Icon className={labels ? 'h-3 w-3 mr-1' : 'h-3.5 w-3.5'} />
                    {labels && label}
                  </Button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};
