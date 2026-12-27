import type { KeyboardEvent, MouseEvent } from 'react';

/** For a card, row or tag that is pressed as a whole: it can be reached and pressed from a keyboard, not only with a mouse or finger. Give a table row no role, or it stops being one. */
export function pressable(press: ((event: MouseEvent<HTMLElement>) => void) | undefined, role: 'button' | null = 'button') {
  if (!press) return {};
  return {
    ...(role ? { role } : {}),
    tabIndex: 0,
    onClick: press,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      // A button inside the card has a press of its own.
      if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      event.currentTarget.click();
    },
  };
}
