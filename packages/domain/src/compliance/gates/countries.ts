/**
 * A firm's country as the profile states it ("Uzbekistan", "O'zbekiston",
 * "Узбекистан", "UZ") resolved to ISO 3166-1 alpha-2, for the eligibility gate.
 * Only the countries a membership list names are here: a country this table
 * cannot resolve leaves the gate open (`unknown`), never failed.
 */
const COUNTRY_NAMES: readonly (readonly [string, string])[] = [
  ['AF', 'afghanistan|афганистан|afgʻoniston'],
  ['AL', 'albania|албания'],
  ['AM', 'armenia|армения|armaniston'],
  ['AT', 'austria|австрия'],
  ['AU', 'australia|австралия'],
  ['AZ', 'azerbaijan|азербайджан|ozarbayjon'],
  ['BA', 'bosnia and herzegovina|босния и герцеговина'],
  ['BD', 'bangladesh|бангладеш'],
  ['BE', 'belgium|бельгия'],
  ['BG', 'bulgaria|болгария'],
  ['BN', 'brunei|brunei darussalam|бруней'],
  ['BT', 'bhutan|бутан'],
  ['BY', 'belarus|беларусь|белоруссия'],
  ['CA', 'canada|канада'],
  ['CH', 'switzerland|швейцария'],
  ['CK', 'cook islands'],
  ['CN', 'china|peoples republic of china|китай|xitoy'],
  ['CY', 'cyprus|кипр'],
  ['CZ', 'czech republic|czechia|чехия'],
  ['DE', 'germany|германия|germaniya'],
  ['DK', 'denmark|дания'],
  ['EE', 'estonia|эстония'],
  ['EG', 'egypt|arab republic of egypt|египет'],
  ['ES', 'spain|испания'],
  ['FI', 'finland|финляндия'],
  ['FJ', 'fiji|фиджи'],
  ['FM', 'micronesia|federated states of micronesia'],
  ['FR', 'france|франция|fransiya'],
  ['GB', 'united kingdom|uk|great britain|britain|великобритания|buyuk britaniya'],
  ['GE', 'georgia|грузия|gruziya'],
  ['GR', 'greece|греция'],
  ['HK', 'hong kong|hong kong china|гонконг'],
  ['HR', 'croatia|хорватия'],
  ['HU', 'hungary|венгрия'],
  ['ID', 'indonesia|индонезия'],
  ['IE', 'ireland|ирландия'],
  ['IL', 'israel|израиль'],
  ['IN', 'india|republic of india|индия|hindiston'],
  ['IR', 'iran|islamic republic of iran|иран|eron'],
  ['IS', 'iceland|исландия'],
  ['IT', 'italy|италия|italiya'],
  ['JO', 'jordan|иордания'],
  ['JP', 'japan|япония|yaponiya'],
  ['KG', 'kyrgyzstan|kyrgyz republic|кыргызстан|киргизия|кыргызская республика|qirgʻiziston'],
  ['KH', 'cambodia|камбоджа'],
  ['KI', 'kiribati'],
  ['KP', 'north korea|democratic peoples republic of korea|кндр|северная корея'],
  ['KR', 'south korea|republic of korea|республика корея|южная корея|janubiy koreya'],
  ['KZ', 'kazakhstan|казахстан|qozogʻiston'],
  ['LA', 'laos|lao pdr|lao peoples democratic republic|лаос'],
  ['LB', 'lebanon|ливан'],
  ['LI', 'liechtenstein|лихтенштейн'],
  ['LK', 'sri lanka|шри-ланка'],
  ['LT', 'lithuania|литва'],
  ['LU', 'luxembourg|люксембург'],
  ['LV', 'latvia|латвия'],
  ['MA', 'morocco|марокко'],
  ['MD', 'moldova|republic of moldova|молдова'],
  ['ME', 'montenegro|черногория'],
  ['MH', 'marshall islands'],
  ['MK', 'north macedonia|macedonia|северная македония'],
  ['MM', 'myanmar|мьянма'],
  ['MN', 'mongolia|монголия|moʻgʻuliston'],
  ['MT', 'malta|мальта'],
  ['MV', 'maldives|мальдивы'],
  ['MX', 'mexico|мексика'],
  ['MY', 'malaysia|малайзия'],
  ['NL', 'netherlands|the netherlands|holland|нидерланды|niderlandiya'],
  ['NO', 'norway|норвегия'],
  ['NP', 'nepal|непал'],
  ['NR', 'nauru'],
  ['NU', 'niue'],
  ['NZ', 'new zealand|новая зеландия'],
  ['OM', 'oman|оман'],
  ['PG', 'papua new guinea'],
  ['PH', 'philippines|филиппины'],
  ['PK', 'pakistan|пакистан|pokiston'],
  ['PL', 'poland|польша'],
  ['PT', 'portugal|португалия'],
  ['PW', 'palau'],
  ['QA', 'qatar|катар'],
  ['RO', 'romania|румыния'],
  ['RS', 'serbia|сербия'],
  ['RU', 'russia|russian federation|россия|российская федерация|rossiya'],
  ['SA', 'saudi arabia|саудовская аравия'],
  ['SB', 'solomon islands'],
  ['SE', 'sweden|швеция'],
  ['SG', 'singapore|сингапур'],
  ['SI', 'slovenia|словения'],
  ['SK', 'slovakia|slovak republic|словакия'],
  ['TH', 'thailand|таиланд'],
  ['TJ', 'tajikistan|таджикистан|tojikiston'],
  ['TL', 'timor-leste|east timor|тимор-лешти'],
  ['TM', 'turkmenistan|туркменистан|turkmaniston'],
  ['TN', 'tunisia|тунис'],
  ['TO', 'tonga'],
  ['TR', 'turkey|turkiye|türkiye|турция|turkiya'],
  ['TV', 'tuvalu'],
  ['TW', 'taipei china|taiwan|тайвань'],
  ['UA', 'ukraine|украина'],
  ['AE', 'united arab emirates|uae|оаэ|объединенные арабские эмираты'],
  ['US', 'united states|united states of america|usa|сша|aqsh'],
  ['UZ', 'uzbekistan|republic of uzbekistan|узбекистан|республика узбекистан|oʻzbekiston'],
  ['VN', 'vietnam|viet nam|вьетнам'],
  ['VU', 'vanuatu'],
  ['WS', 'samoa'],
  ['XK', 'kosovo|косово'],
];

/** Lower case, one spacing, no apostrophes of any kind (oʻ, o', o’ all read alike). */
function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ʻʼ‘’'`]/g, '')
    .replace(/[.,()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^the /, '');
}

const BY_NAME: ReadonlyMap<string, string> = new Map(
  COUNTRY_NAMES.flatMap(([iso2, names]) =>
    names.split('|').map((name) => [normalise(name), iso2] as const),
  ),
);
const CODES: ReadonlySet<string> = new Set(COUNTRY_NAMES.map(([iso2]) => iso2));

/** ISO alpha-2 for a country as the profile writes it; null when it cannot be told. */
export function countryCode(text: string): string | null {
  const trimmed = text.trim();
  if (/^[A-Za-z]{2}$/.test(trimmed) && CODES.has(trimmed.toUpperCase())) {
    return trimmed.toUpperCase();
  }
  return BY_NAME.get(normalise(trimmed)) ?? null;
}
