/** Titles longer than this many characters step down one size. */
const LONG_TITLE = 90;
/** Titles longer than this step down twice: ADB's run past 300 characters. */
const VERY_LONG_TITLE = 160;

/**
 * The page title's size for its length, so that a long bank title stays whole
 * and readable without filling the first screen. Short titles keep the page
 * header's own size (no override).
 */
export function titleSizeClass(title: string): string | undefined {
  const length = title.trim().length;
  if (length > VERY_LONG_TITLE) {
    return 'text-[1.25rem] leading-[1.3] tracking-[-0.015em] sm:text-[1.5rem]';
  }
  if (length > LONG_TITLE) {
    return 'text-[1.5rem] leading-[1.2] tracking-[-0.02em] sm:text-[1.875rem]';
  }
  return undefined;
}
