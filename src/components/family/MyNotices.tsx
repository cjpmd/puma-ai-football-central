import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { Sheet, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { dayText } from '@/lib/academy/rules';
import { noticeWaits, type Notice } from '@/lib/academy/weeks';
import { logger } from '@/lib/logger';
import { loadMyNotices, readNotice } from '@/services/academyWeeksService';

const KEY = ['my-notices'];

function NoticeSheet({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const { save, saving } = useSave();
  return (
    <Sheet title={notice.title} detail={`${notice.academy}. ${notice.from}, ${dayText(notice.sentAt, true)}`} onClose={onClose}>
      <p className="whitespace-pre-wrap text-base">{notice.body}</p>
      {notice.link ? <Button variant="outline" className="min-h-11 w-full" asChild><a href={notice.link} target="_blank" rel="noopener noreferrer">Open the document<span className="sr-only"> in a new tab</span></a></Button> : null}
      {notice.agree ? notice.agreedAt ? <p className="text-sm text-success">You agreed on {dayText(notice.agreedAt, true)}.</p> : (
        <Button className="min-h-11 w-full" disabled={saving} onClick={() => void save(() => readNotice(notice.id, true), 'Thank you', KEY).then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'I have read this and agree'}</Button>
      ) : null}
    </Sheet>
  );
}

/** What this person's academies have sent them, newest first. Nothing at all shows when there is nothing. */
export function MyNotices() {
  const { user } = useAuth();
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const read = useQuery({ queryKey: [...KEY, user?.id], queryFn: loadMyNotices, enabled: !!user?.id, staleTime: 60_000 });
  const notices = read.data ?? [];
  const waiting = notices.filter(noticeWaits);
  const shown = all ? notices : waiting.slice(0, 3);
  const notice = notices.find((entry) => entry.id === open);
  if (read.error && !read.data) return <p role="alert" className="text-sm text-warning">Your academy's notices couldn't be loaded. <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => void read.refetch()}>Try again</button></p>;
  if (notices.length === 0) return null;
  const look = (entry: Notice) => {
    setOpen(entry.id);
    // Opening it is reading it. If that can't be saved it stays new, and opening it again tries again.
    if (!entry.readAt) void readNotice(entry.id).then(() => read.refetch()).catch((error) => logger.error('Notice not marked as read:', error));
  };
  return (
    <section aria-labelledby="my-notices" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="my-notices" className="font-display text-[22px] font-bold uppercase leading-7">Notices</h2>
        <Button variant="ghost" className="min-h-11" aria-expanded={all} onClick={() => setAll((now) => !now)}>{all ? 'Show fewer' : `All ${notices.length}`}</Button>
      </div>
      {shown.length === 0 ? <p className="text-sm text-muted-foreground">You've read everything.</p> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((entry) => (
            <li key={entry.id}>
              <button type="button" className="flex min-h-14 w-full items-center gap-3 rounded-lg bg-card p-3 text-left hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => look(entry)}>
                <span className="min-w-0 flex-1"><span className="block truncate text-[17px] font-semibold leading-[22px]">{entry.title}</span><span className="block truncate text-[13px] text-muted-foreground">{entry.academy}, {dayText(entry.sentAt)}</span>
                  {noticeWaits(entry) ? <span className="block text-[13px] font-semibold text-warning">{entry.agree && !entry.agreedAt ? 'Needs your answer' : 'New'}</span> : null}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {notice ? <NoticeSheet notice={notice} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}
