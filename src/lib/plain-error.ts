/** The database's and the browser's own error text, put into words for the person reading it. Anything already plain is left alone. */
const PLAIN: [RegExp, string][] = [
  [/duplicate key|already exists|unique constraint/i, 'That is already there.'],
  [/row-level security|permission denied|not_allowed|insufficient.privilege/i, "You don't have access to do that."],
  [/jwt|refresh token|not authenticated/i, 'You have been signed out. Sign in and try again.'],
  [/failed to fetch|networkerror|load failed|network request failed/i, "Can't reach Origin Sports. Check your connection and try again."],
  [/foreign key|still referenced/i, 'Something else still uses this, so it was left as it is.'],
  [/schema cache|PGRST|invalid input syntax|null value in column|violates|statement timeout|column .* does not exist|function .* does not exist|cannot coerce|multiple \(or no\) rows|syntax error|unexpected token/i, 'Something went wrong at our end. Try again in a moment.'],
];
export const plainError = (text: string): string => PLAIN.find(([looksLike]) => looksLike.test(text))?.[1] ?? text;
