'use client';

import { useEffect, useEffectEvent } from 'react';

export type QueueCommand = 'next' | 'previous' | 'approve' | 'reject' | 'open' | 'help';

/** Single characters are matched lower-case, so Caps Lock does not disable the shortcuts. */
const COMMANDS: Readonly<Record<string, QueueCommand>> = {
  j: 'next',
  ArrowDown: 'next',
  k: 'previous',
  ArrowUp: 'previous',
  a: 'approve',
  r: 'reject',
  Enter: 'open',
  o: 'open',
  '?': 'help',
};

const TEXT_ENTRY = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';
const DIALOG = '[role="dialog"], [role="alertdialog"]';
const CONTROL = 'button, a[href], summary, [role="button"], [role="combobox"], [role="option"]';

/**
 * Whether a key press belongs to something else: typing in a field, or any open dialog or
 * popover (Radix renders them only while open, so their presence is the open state).
 */
export function shortcutsPaused(target: EventTarget | null): boolean {
  if (document.querySelector(DIALOG) !== null) {
    return true;
  }
  if (!(target instanceof Element)) {
    return false;
  }
  return (
    target.closest(TEXT_ENTRY) !== null ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

/** The command a key press asks for, or null when it is not a queue shortcut. */
export function commandFor(event: KeyboardEvent): QueueCommand | null {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }
  if (event.isComposing || shortcutsPaused(event.target)) {
    return null;
  }
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const command = COMMANDS[key];
  if (command === undefined) {
    return null;
  }
  // Enter on a focused button or link keeps its own meaning.
  if (
    key === 'Enter' &&
    event.target instanceof Element &&
    event.target.closest(CONTROL) !== null
  ) {
    return null;
  }
  return command;
}

/** Document-wide keyboard shortcuts of the review queue; `run` always sees the latest render. */
export function useQueueKeyboard(run: (command: QueueCommand) => void): void {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const command = commandFor(event);
    if (command !== null) {
      event.preventDefault();
      run(command);
    }
  });
  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
