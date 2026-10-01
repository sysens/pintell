import { Inter } from 'next/font/google';

/**
 * Inter carries text, controls, data and headings (docs/DESIGN.md); headings
 * are set semibold with tight tracking in the design system's base styles. It
 * includes the Uzbek ʻ and ʼ (U+02BB, U+02BC), which Geist does not.
 */
const inter = Inter({
  subsets: ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext'],
  variable: '--font-sans',
  display: 'swap',
});

/** Class names for <html>: they define `--font-sans`. */
export const fontVariables = inter.variable;
