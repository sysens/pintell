import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge only knows Tailwind's default scales. Theme values this package
 * adds outside the colour namespace are registered here, so `shadow-card` and
 * `shadow-none` (or `max-w-page` and `max-w-sm`) are recognised as conflicts.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      shadow: ['card'],
      container: ['page'],
    },
  },
});

/** Joins class names conditionally and resolves conflicting Tailwind utilities (last wins). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
