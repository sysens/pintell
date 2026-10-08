import { fireEvent, screen, within } from '@testing-library/react';

/**
 * Picks an option of a design-system Select the way a keyboard reader does:
 * opens it from its trigger, then chooses the named option of the list that
 * opened. (The browser's own `<select>` took `fireEvent.change`.)
 */
export function chooseOption(trigger: HTMLElement, name: string | RegExp): void {
  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name }));
}

/** The text a Select's trigger shows: the chosen option, or its placeholder. */
export function shownOption(trigger: HTMLElement): string {
  return trigger.textContent.trim();
}
