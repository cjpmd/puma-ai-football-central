import { Switch } from '@/components/ui/switch';

/** A setting with its own words and a switch. */
export function Toggle({ id, label, detail, checked, disabled, onChange }: { id: string; label: string; detail?: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <label htmlFor={id} className="font-medium">{label}</label>
        {detail ? <p className="mt-1 max-w-xl text-sm text-muted-foreground">{detail}</p> : null}
      </div>
      <Switch id={id} checked={checked} disabled={disabled ?? false} onCheckedChange={onChange} />
    </div>
  );
}
