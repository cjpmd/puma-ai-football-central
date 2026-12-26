/** Set when something the Home tab shows was changed elsewhere, so that it reads again on return instead of a minute later. */
let changed = false;
export const homeChanged = (): void => {
  changed = true;
};
export function takeChanged(): boolean {
  const was = changed;
  changed = false;
  return was;
}
