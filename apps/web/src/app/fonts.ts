import { Inter, Martian_Mono, Unbounded } from 'next/font/google';

/**
 * Three families (docs/DESIGN.md, "Typography"). Inter carries text, controls,
 * data and ordinary headings. Unbounded, a wide geometric face, sets the
 * landing headlines and large figures in capitals (`text-display`). Martian
 * Mono, widened, sets the uppercase labels, navigation and pill buttons
 * (`label-mono`). All three include Cyrillic and the Uzbek ʻ ʼ (U+02BB,
 * U+02BC), checked in the browser.
 */
const inter = Inter({
  subsets: ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext'],
  variable: '--font-sans',
  display: 'swap',
});

const wide = Unbounded({
  subsets: ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext'],
  variable: '--font-wide',
  display: 'swap',
});

const mono = Martian_Mono({
  subsets: ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext'],
  axes: ['wdth'],
  variable: '--font-mono',
  display: 'swap',
});

/** Class names for <html>: they define `--font-sans`, `--font-wide` and `--font-mono`. */
export const fontVariables = `${inter.variable} ${wide.variable} ${mono.variable}`;
