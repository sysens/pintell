import { CANONICAL_REQUIREMENT_KEYS, isCanonicalKey, OTHER_KEY_PREFIX } from '@pintell/contracts';

import { KEY_GLOSSARY } from './prompt/grammar.js';

/** One key the model may choose, and what it means (the glossary line it is taught). */
export interface CatalogueKey {
  readonly key: string;
  readonly meaning: string;
}

/**
 * The requirement keys one extraction offers, in the order it teaches them.
 * It shapes three things together: the glossary in the system prompt, the
 * key enum of the output schema, and which returned keys are kept as they
 * are (anything else is namespaced as `other:` for review).
 */
export type KeyCatalogue = readonly CatalogueKey[];

/** The seeded vocabulary: the fallback when no catalogue is supplied. */
export const DEFAULT_KEY_CATALOGUE: KeyCatalogue = CANONICAL_REQUIREMENT_KEYS.map((key) => ({
  key,
  meaning: KEY_GLOSSARY[key],
}));

/** A row of the `requirement_keys` vocabulary, as the worker reads the active ones. */
export interface VocabularyEntry {
  readonly key: string;
  readonly labelEn: string;
  readonly description: string | null;
}

/** An operator's text reaches the system prompt: one line, bounded. */
const MAX_MEANING_CHARS = 300;
const RUNTIME_KEY = /^[a-z][a-z0-9_]{1,56}$/;

function oneLine(text: string): string {
  return text.replace(/\s+/gu, ' ').trim().slice(0, MAX_MEANING_CHARS);
}

/**
 * The catalogue from the active vocabulary. Canonical keys come first, in the
 * contracts order, with the glossary written for the model; keys operators
 * added follow alphabetically, described by their description or English
 * label. `other:` keys are awaiting review and never offered, and a key not
 * in the rows (deactivated) is simply absent.
 */
export function keyCatalogue(entries: readonly VocabularyEntry[]): KeyCatalogue {
  const byKey = new Map(entries.map((entry) => [entry.key, entry]));
  const canonical = CANONICAL_REQUIREMENT_KEYS.filter((key) => byKey.has(key)).map((key) => ({
    key,
    meaning: KEY_GLOSSARY[key],
  }));
  const runtime = [...byKey.values()]
    .filter(
      (entry) =>
        !isCanonicalKey(entry.key) &&
        !entry.key.startsWith(OTHER_KEY_PREFIX) &&
        RUNTIME_KEY.test(entry.key),
    )
    .sort((left, right) => left.key.localeCompare(right.key))
    .map((entry) => {
      const meaning = oneLine(entry.description ?? entry.labelEn);
      return { key: entry.key, meaning: meaning === '' ? entry.key : meaning };
    });
  return [...canonical, ...runtime];
}

export function catalogueKeys(catalogue: KeyCatalogue): string[] {
  return catalogue.map((entry) => entry.key);
}
