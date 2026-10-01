import { upstreamValueKey } from '@pintell/i18n';

/**
 * ISO 3166-1 alpha-2 codes of the countries the banks publish, keyed like the
 * `countries.country` catalogue (`upstreamValueKey` of the upstream spelling).
 * Regional buckets ("Central Asia", "World") have no code.
 */
const ISO2: Readonly<Record<string, string>> = {
  afghanistan: 'AF',
  albania: 'AL',
  armenia: 'AM',
  azerbaijan: 'AZ',
  bangladesh: 'BD',
  belarus: 'BY',
  bosnia_and_herzegovina: 'BA',
  brazil: 'BR',
  bulgaria: 'BG',
  cambodia: 'KH',
  china: 'CN',
  colombia: 'CO',
  congo_democratic_republic_of: 'CD',
  egypt_arab_republic_of: 'EG',
  ethiopia: 'ET',
  georgia: 'GE',
  ghana: 'GH',
  india: 'IN',
  indonesia: 'ID',
  iraq: 'IQ',
  jordan: 'JO',
  kazakhstan: 'KZ',
  kenya: 'KE',
  kosovo: 'XK',
  kyrgyz_republic: 'KG',
  kyrgyzstan: 'KG',
  lao_people_s_democratic_republic: 'LA',
  lebanon: 'LB',
  moldova: 'MD',
  republic_of_moldova: 'MD',
  mongolia: 'MN',
  montenegro: 'ME',
  morocco: 'MA',
  mozambique: 'MZ',
  nepal: 'NP',
  nigeria: 'NG',
  north_macedonia: 'MK',
  pakistan: 'PK',
  peru: 'PE',
  philippines: 'PH',
  romania: 'RO',
  russian_federation: 'RU',
  rwanda: 'RW',
  senegal: 'SN',
  serbia: 'RS',
  sri_lanka: 'LK',
  tajikistan: 'TJ',
  tanzania: 'TZ',
  tunisia: 'TN',
  turkey: 'TR',
  turkiye: 'TR',
  turkmenistan: 'TM',
  uganda: 'UG',
  ukraine: 'UA',
  uzbekistan: 'UZ',
  vietnam: 'VN',
  yemen_republic_of: 'YE',
  zambia: 'ZM',
};

/** The ISO code of an upstream country name, or null for a region or an unlisted spelling. */
export function countryIso2(country: string): string | null {
  return ISO2[upstreamValueKey(country)] ?? null;
}
