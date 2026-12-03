import type { Namespace } from '@pintell/i18n';

/**
 * What the compliance page ships to its client components. The decision
 * card's radar section fills findings with the tender page's radar
 * sentences, so it needs `webTenders.radar` (and only that part of it).
 */
export const COMPLIANCE_PAGE_MESSAGES = {
  namespaces: ['webCompliance', 'webExperts', 'webChat', 'enums', 'countries'],
  parts: ['webTenders.radar'],
} as const satisfies { namespaces: readonly Namespace[]; parts: readonly string[] };
