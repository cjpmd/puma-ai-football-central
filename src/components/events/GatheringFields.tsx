import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { GatheringForm, GatheringType } from '@/lib/gatherings';

/** What a social or a fundraiser asks for beyond when and where. All of it can be left empty. */
export function GatheringFields({ type, form, over, onChange }: { type: GatheringType; form: GatheringForm; /** Already saved once: what was raised can be filled in. */ over: boolean; onChange: (form: GatheringForm) => void }) {
  const field = (key: keyof GatheringForm, label: string, placeholder: string, extra: { maxLength?: number; inputMode?: 'decimal' | 'url' } = {}) => (
    <div className="min-w-0">
      <Label htmlFor={`gathering_${key}`}>{label}</Label>
      <Input id={`gathering_${key}`} value={form[key]} placeholder={placeholder} {...extra} onChange={(event) => onChange({ ...form, [key]: event.target.value })} />
    </div>
  );
  const fundraising = type === 'fundraising';
  return (
    <div className="space-y-4">
      {fundraising ? field('raisingFor', 'Raising money for', 'New goals, a trip, a local charity', { maxLength: 120 }) : null}
      {fundraising ? (
        <div className="grid grid-cols-2 gap-4">
          {field('target', 'Target (£)', '500', { inputMode: 'decimal' })}
          {over ? field('raised', 'Raised so far (£)', '320', { inputMode: 'decimal' }) : null}
        </div>
      ) : null}
      {field('cost', 'Cost', '£5 a child, adults free', { maxLength: 80 })}
      <div>
        {field('link', fundraising ? 'Link to donate' : 'Link to pay', 'Paste the address of your payment page', { maxLength: 500, inputMode: 'url' })}
        <p className="mt-1 text-xs text-muted-foreground">Families open it from the event. Origin doesn't take the money.</p>
      </div>
    </div>
  );
}
