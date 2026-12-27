import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';

/** A system administrator's check that emails leave: it only ever goes to their own address. */
export function EmailTestPanel() {
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    const done = await supabase.functions.invoke('send-invitation-email', { body: { kind: 'test' } });
    setBusy(false);
    if (!done.error && (done.data as { success?: boolean } | null)?.success) toast.success('Sent. Check your inbox, and your junk folder.');
    else toast.error("The test email couldn't be sent.");
  };
  return (
    <section>
      <h3 className="mb-2 font-semibold">Test email</h3>
      <p className="mb-3 text-sm text-muted-foreground">Sends one to your own address. System administrators only.</p>
      <Button className="min-h-11" disabled={busy} onClick={() => void send()}>{busy ? 'Sending…' : 'Email me a test'}</Button>
    </section>
  );
}
