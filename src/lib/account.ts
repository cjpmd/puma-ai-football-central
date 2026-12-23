/** What is wrong with a new account's details, box by box; empty when nothing is. */
export interface AccountProblems {
  name?: string;
  email?: string;
  password?: string;
}

export const MIN_PASSWORD = 8;

export function accountProblems({ name, email, password }: { name: string; email: string; password: string }): AccountProblems {
  const problems: AccountProblems = {};
  if (!name.trim()) problems.name = "Enter your name.";
  if (!email.trim()) problems.email = "Enter your email address.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) problems.email = "That doesn't look like an email address.";
  if (password.length < MIN_PASSWORD) problems.password = `Use at least ${MIN_PASSWORD} characters.`;
  return problems;
}

/** The server's answer to a sign-up it refused, placed against the box it is about; `form` when it is about none. */
export function refusedSignUp(error: unknown): AccountProblems & { form?: string; taken?: boolean } {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("already registered") || message.includes("already been registered")) return { taken: true, email: "That email already has an account." };
  if (message.includes("password")) return { password: "That password is too easy to guess. Try a longer one." };
  if (message.includes("rate") || message.includes("seconds")) return { form: "Too many tries. Wait a minute, then try again." };
  if (message.includes("email")) return { email: "That email address can't be used. Check it and try again." };
  return { form: "The account wasn't created. Check your connection and try again." };
}

export const AGE_GROUPS = ["U5", "U6", "U7", "U8", "U9", "U10", "U11", "U12", "U13", "U14", "U15", "U16", "U17", "U18", "Adult"] as const;
export const FORMATS = ["4-a-side", "5-a-side", "7-a-side", "9-a-side", "11-a-side"] as const;
export type Format = (typeof FORMATS)[number];

/** The size of game an age group usually plays; a starting point the person can change. */
export function usualFormat(ageGroup: string): Format {
  const age = Number(/^U(\d+)$/.exec(ageGroup)?.[1] ?? 99);
  if (age <= 8) return "5-a-side";
  if (age <= 10) return "7-a-side";
  if (age <= 12) return "9-a-side";
  return "11-a-side";
}
