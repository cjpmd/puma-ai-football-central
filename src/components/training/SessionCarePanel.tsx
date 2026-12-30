import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { problemText } from '@/lib/academy/rules';
import type { SessionCare } from '@/lib/api-schemas/session-care';
import { warmUpLabel, warmUps } from '@/lib/session-care';
import { loadSessionCare, saveSessionCare } from '@/services/sessionCareService';

/** A session's warm-up and heading practice. Each change is saved as it is made, apart from the plan around it. */
export function SessionCarePanel({ eventId }: { eventId: string }) {
  const client = useQueryClient();
  const { toast } = useToast();
  const key = ['session-care', eventId];
  const { data: care, isError, refetch } = useQuery({ queryKey: key, queryFn: () => loadSessionCare(eventId) });
  const [saving, setSaving] = useState(false);
  if (isError) return <div className="ios-card flex items-center justify-between gap-3 p-3 text-sm text-white"><span>The warm-up and heading practice couldn't be loaded.</span><Button size="sm" variant="outline" onClick={() => void refetch()}>Try again</Button></div>;
  if (!care?.canEdit) return null;
  const change = async (next: Partial<Pick<SessionCare, 'headers' | 'warmUp' | 'warmUpDone' | 'warmUpPlan'>>) => {
    const wanted = { headers: care.headers, warmUp: care.warmUp, warmUpDone: care.warmUpDone, ...next };
    setSaving(true);
    try {
      client.setQueryData(key, await saveSessionCare(eventId, { ...wanted, warmUpDone: wanted.warmUp !== null && wanted.warmUpDone }));
    } catch (error) {
      toast({ title: 'Not saved', description: problemText(error), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };
  const warnings = [...care.advice, ...(care.headers !== null && care.already.length ? [`${care.already.join(', ')}: already heading with another team this ${care.every}. Leave them out of it.`] : [])];
  return (
    <div className="ios-card space-y-4 p-3 text-white">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Warm-up</p>
        <div role="group" aria-label="Warm-up" className="flex flex-wrap gap-2">
          {[null, ...warmUps].map((option) => (
            <Button key={option ?? 'none'} size="sm" className="min-h-11" variant={care.warmUp === option ? 'default' : 'outline'} aria-pressed={care.warmUp === option} disabled={saving} onClick={() => void change({ warmUp: option, ...(option ? {} : { warmUpDone: false }) })}>{option ? warmUpLabel[option] : 'None'}</Button>
          ))}
        </div>
        {care.warmUp === 'own' ? (
          <div className="space-y-2">
            <Textarea key={care.warmUpPlan} aria-label="What your warm-up is" rows={4} maxLength={1000} className="text-base" defaultValue={care.warmUpPlan} placeholder={"What you'll do, such as:\nTag in pairs, 5 min\nRondos, 4 v 1, 5 min"} onBlur={(event) => { const words = event.target.value.trim(); if (words !== care.warmUpPlan) void change({ warmUpPlan: words }); }} />
            {!care.warmUpPlan && care.lastWarmUpPlan ? <Button size="sm" variant="outline" className="min-h-11" disabled={saving} onClick={() => void change({ warmUpPlan: care.lastWarmUpPlan! })}>Use last time's warm-up</Button> : null}
            <p className="text-xs text-muted-foreground">The squad sees this in the phone app's session plan.</p>
          </div>
        ) : null}
        {care.warmUp ? <label className="flex min-h-11 items-center justify-between gap-3 text-sm">Done<Switch checked={care.warmUpDone} disabled={saving} onCheckedChange={(done) => void change({ warmUpDone: done })} /></label> : null}
        <p className="text-xs text-muted-foreground">{care.warmUp === 'own' ? '' : `${care.warmUpWords} Studies found fewer injuries in teams that did them, and more so the more often they were done. Follow FIFA's own manual.`}{care.warmUps.of ? ` Done at ${care.warmUps.done} of ${care.warmUps.of} recent sessions.` : ''}</p>
      </div>
      <div className="space-y-2 border-t border-white/10 pt-3">
        <label className="flex min-h-11 items-center justify-between gap-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Heading practice<Switch checked={care.headers !== null} disabled={saving} onCheckedChange={(on) => void change({ headers: on ? care.suggested || 5 : null })} /></label>
        {care.headers !== null ? (
          <div className="flex items-center justify-between gap-3 text-sm">
            <span>Headers for each player</span>
            <span className="flex items-center gap-3">
              <Button size="sm" variant="outline" className="min-h-11 min-w-11" aria-label="Fewer headers" disabled={saving || care.headers <= 1} onClick={() => void change({ headers: care.headers! - 1 })}>−</Button>
              <span className="w-6 text-center font-semibold" aria-live="polite">{care.headers}</span>
              <Button size="sm" variant="outline" className="min-h-11 min-w-11" aria-label="More headers" disabled={saving || care.headers >= 50} onClick={() => void change({ headers: care.headers! + 1 })}>+</Button>
            </span>
          </div>
        ) : null}
        {care.limitWords ? <p className="text-xs text-muted-foreground">{care.limitFrom}: {care.limitWords}</p> : null}
        {warnings.map((line) => <p key={line} role="status" className="text-sm font-medium text-warning">{line}</p>)}
      </div>
    </div>
  );
}
