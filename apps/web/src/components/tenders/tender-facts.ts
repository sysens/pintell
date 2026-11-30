import type { TenderListItem } from '@pintell/contracts';
import { useLocale, useTranslations } from 'next-intl';

import { upstreamLabel } from '@/lib/i18n/upstream';

/** Whether two texts read the same, ignoring case and spacing. */
function sameText(left: string, right: string): boolean {
  const normal = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();
  return normal(left) === normal(right);
}

export interface TenderFacts {
  /** The project line, left out when it only repeats the title. */
  project: string | null;
  /** The first country, for its flag; none for a regional notice. */
  firstCountry: string | null;
  /** The first country's name with the number of others, or the region when no country is named. */
  location: string | null;
  category: string | null;
  /** At most two sectors, with the number of others. */
  sectors: string | null;
  method: string | null;
}

/** The facts a tender row shows, worded once for both of its layouts. */
export function useTenderFacts(tender: TenderListItem): TenderFacts {
  const locale = useLocale();
  const t = useTranslations('webTenders.row');
  const enums = useTranslations('enums');
  // A pipeline notice is named after its project; the line would only repeat the title.
  const project =
    tender.projectName === null || sameText(tender.projectName, tender.title)
      ? null
      : tender.projectName;
  const [firstCountry, ...otherCountries] = tender.countries;
  // A regional notice with no country shows the funder's region (globe icon) instead.
  const location =
    firstCountry === undefined
      ? tender.regionLabel === null
        ? null
        : upstreamLabel(locale, 'country', tender.regionLabel)
      : otherCountries.length === 0
        ? upstreamLabel(locale, 'country', firstCountry)
        : t('moreCountries', {
            country: upstreamLabel(locale, 'country', firstCountry),
            count: otherCountries.length,
          });
  // "Unclassified" is a processing state, not a fact about the tender.
  const category =
    tender.category === 'unknown'
      ? null
      : tender.subcategory === null
        ? enums(`category.${tender.category}`)
        : `${enums(`categoryShort.${tender.category}`)} · ${enums(`subcategoryShort.${tender.subcategory}`)}`;
  const [firstSector, secondSector, ...moreSectors] = tender.sectors;
  const sectors =
    firstSector === undefined
      ? null
      : [firstSector, secondSector]
          .flatMap((sector) => (sector === undefined ? [] : [enums(`sector.${sector}`)]))
          .join(', ') +
        (moreSectors.length === 0 ? '' : ` ${t('moreSectors', { count: moreSectors.length })}`);
  const method =
    tender.procurementMethodName === null
      ? tender.procurementMethodCode
      : upstreamLabel(locale, 'procurementMethod', tender.procurementMethodName);
  return {
    project,
    firstCountry: firstCountry ?? null,
    location,
    category,
    sectors,
    method,
  };
}
