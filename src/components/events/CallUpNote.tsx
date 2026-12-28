import { useCallUps } from '@/hooks/useCallUps';

/** Which squad a child is called up to, on an event that isn't their own squad's. */
export function CallUpNote({ eventId, className = '' }: { eventId: string; className?: string }) {
  const call = useCallUps().callUps.find((entry) => entry.eventId === eventId);
  return call ? <p className={`text-sm font-medium ${className}`}>Called up to {call.teamName}</p> : null;
}
