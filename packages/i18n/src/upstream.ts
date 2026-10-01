/**
 * Message key for an English value the upstream feeds return verbatim
 * (country names, notice types, procurement methods, statuses, document
 * types): lower-case ASCII words joined by `_`, e.g.
 * `"Congo, Democratic Republic of"` → `congo_democratic_republic_of`,
 * `"Türkiye"` → `turkiye`.
 *
 * With next-intl (namespace `countries`): look up `country.<key>` when
 * `t.has()` says it exists, otherwise show `raw`.
 * A value outside the known vocabulary is shown as the upstream wrote it;
 * free text (notice bodies, supplier names) is never guessed at.
 */
export function upstreamValueKey(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}
