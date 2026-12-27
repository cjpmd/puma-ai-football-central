import { useState } from "react";
import { Share, Text, View } from "react-native";

import { SegmentedControl } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { invitePerson, type InvitePersonInput } from "@/lib/api.gen";
import { reasonOrSignal } from "@/lib/problem";

type Role = InvitePersonInput["role"];
interface Props {
  roles: { label: string; value: Role }[];
  /** What pressing the button invites, for example "Invite a parent by email". */
  label: string;
  /** The team or club, for the message when the link is shared by hand. */
  to: string;
  teamId?: string;
  playerId?: string;
  clubId?: string;
}

/** Inviting someone by email, closed until it is asked for. The link can always be shared by hand too. */
export function InviteByEmail({ roles, label, to, teamId, playerId, clubId }: Props) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<Role>(roles[0]!.value);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [made, setMade] = useState<{ link: string; sent: boolean; name: string; email: string } | null>(null);

  const close = () => {
    setOpen(false);
    setMade(null);
    setName("");
    setEmail("");
    setProblem(null);
  };
  const send = async () => {
    if (!name.trim()) return setProblem("Add their name.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setProblem("Add their email address.");
    setBusy(true);
    setProblem(null);
    try {
      const done = await invitePerson({ role, name: name.trim(), email: email.trim(), ...(teamId ? { teamId } : {}), ...(playerId ? { playerId } : {}), ...(clubId ? { clubId } : {}) });
      setMade({ ...done, name: name.trim(), email: email.trim() });
    } catch (error) {
      setProblem(`${reasonOrSignal(error)}.`);
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Button variant="tinted" className="mt-item min-h-[52px]" onPress={() => setOpen(true)}>
        {label}
      </Button>
    );
  }
  if (made) {
    return (
      <View className="mt-item">
        <Text accessibilityLiveRegion="polite" className="text-[17px] leading-[24px] text-foreground">
          {made.sent ? `Invitation sent to ${made.email}. It lasts a week.` : `The email couldn't be sent. Share the link with ${made.name} instead. It lasts a week and only works for ${made.email}.`}
        </Text>
        <Button variant={made.sent ? "tinted" : "default"} className="mt-item min-h-[52px]" onPress={() => void Share.share({ message: `You're invited to join ${to} on Origin Sports: ${made.link}` }).catch(() => undefined)}>
          Share the link
        </Button>
        <Button variant="ghost" onPress={close}>
          Done
        </Button>
      </View>
    );
  }
  return (
    <View className="mt-item">
      {roles.length > 1 ? (
        <View className="mb-item">
          <SegmentedControl options={roles} value={role} onChange={setRole} />
        </View>
      ) : null}
      <Input accessibilityLabel="Their name" placeholder="Their name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={120} />
      <Input className="mt-stack" accessibilityLabel="Their email" placeholder="Their email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
      <Text className="mt-stack text-[15px] leading-[20px] text-muted-foreground">They get a link that lasts a week and only works with this email address.</Text>
      {problem ? (
        <Text accessibilityLiveRegion="polite" className="mt-stack text-[15px] leading-[20px] text-destructive">
          {problem}
        </Text>
      ) : null}
      <Button className="mt-item min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void send()}>
        {busy ? "Sending…" : "Send invitation"}
      </Button>
      <Button variant="ghost" onPress={close}>
        Cancel
      </Button>
    </View>
  );
}
