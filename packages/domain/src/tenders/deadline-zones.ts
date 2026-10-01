import type { NoticeSource } from '@pintell/contracts';

/**
 * Upstream country name -> IANA zone, for countries that keep one civil time.
 * Keys are folded (lowercase, accents stripped, whitespace collapsed) before
 * lookup, so `Türkiye` and `Turkiye` share an entry. Spellings are the
 * publishers' own (`Kyrgyz Republic`, `Egypt, Arab Republic of`).
 *
 * Kazakhstan moved here from the multi-zone table: it unified on UTC+5 on
 * 2024-03-01 (IANA tzdata 2024a), so the capital's zone is now a fact rather
 * than a guess for the whole country.
 */
export const COUNTRY_TIME_ZONES: Readonly<Record<string, string>> = {
  // focus region
  afghanistan: 'Asia/Kabul',
  armenia: 'Asia/Yerevan',
  azerbaijan: 'Asia/Baku',
  belarus: 'Europe/Minsk',
  kazakhstan: 'Asia/Almaty',
  'kyrgyz republic': 'Asia/Bishkek',
  kyrgyzstan: 'Asia/Bishkek',
  moldova: 'Europe/Chisinau',
  'republic of moldova': 'Europe/Chisinau',
  tajikistan: 'Asia/Dushanbe',
  turkmenistan: 'Asia/Ashgabat',
  uzbekistan: 'Asia/Tashkent',
  // Europe and the Middle East
  albania: 'Europe/Tirane',
  'bosnia and herzegovina': 'Europe/Sarajevo',
  bulgaria: 'Europe/Sofia',
  croatia: 'Europe/Zagreb',
  georgia: 'Asia/Tbilisi',
  hungary: 'Europe/Budapest',
  kosovo: 'Europe/Belgrade',
  montenegro: 'Europe/Podgorica',
  'north macedonia': 'Europe/Skopje',
  poland: 'Europe/Warsaw',
  romania: 'Europe/Bucharest',
  serbia: 'Europe/Belgrade',
  'slovak republic': 'Europe/Bratislava',
  turkey: 'Europe/Istanbul',
  turkiye: 'Europe/Istanbul',
  ukraine: 'Europe/Kyiv',
  iraq: 'Asia/Baghdad',
  'iran, islamic republic of': 'Asia/Tehran',
  jordan: 'Asia/Amman',
  lebanon: 'Asia/Beirut',
  'yemen, republic of': 'Asia/Aden',
  // Africa
  algeria: 'Africa/Algiers',
  angola: 'Africa/Luanda',
  benin: 'Africa/Porto-Novo',
  botswana: 'Africa/Gaborone',
  'burkina faso': 'Africa/Ouagadougou',
  burundi: 'Africa/Bujumbura',
  cameroon: 'Africa/Douala',
  'central african republic': 'Africa/Bangui',
  chad: 'Africa/Ndjamena',
  'congo, republic of': 'Africa/Brazzaville',
  "cote d'ivoire": 'Africa/Abidjan',
  djibouti: 'Africa/Djibouti',
  egypt: 'Africa/Cairo',
  'egypt, arab republic of': 'Africa/Cairo',
  eritrea: 'Africa/Asmara',
  eswatini: 'Africa/Mbabane',
  ethiopia: 'Africa/Addis_Ababa',
  'gambia, the': 'Africa/Banjul',
  ghana: 'Africa/Accra',
  guinea: 'Africa/Conakry',
  kenya: 'Africa/Nairobi',
  lesotho: 'Africa/Maseru',
  liberia: 'Africa/Monrovia',
  madagascar: 'Indian/Antananarivo',
  malawi: 'Africa/Blantyre',
  mali: 'Africa/Bamako',
  mauritania: 'Africa/Nouakchott',
  morocco: 'Africa/Casablanca',
  mozambique: 'Africa/Maputo',
  namibia: 'Africa/Windhoek',
  niger: 'Africa/Niamey',
  nigeria: 'Africa/Lagos',
  rwanda: 'Africa/Kigali',
  senegal: 'Africa/Dakar',
  'sierra leone': 'Africa/Freetown',
  somalia: 'Africa/Mogadishu',
  'south africa': 'Africa/Johannesburg',
  'south sudan': 'Africa/Juba',
  sudan: 'Africa/Khartoum',
  tanzania: 'Africa/Dar_es_Salaam',
  togo: 'Africa/Lome',
  tunisia: 'Africa/Tunis',
  uganda: 'Africa/Kampala',
  zambia: 'Africa/Lusaka',
  zimbabwe: 'Africa/Harare',
  // South and East Asia, Pacific
  bangladesh: 'Asia/Dhaka',
  bhutan: 'Asia/Thimphu',
  cambodia: 'Asia/Phnom_Penh',
  china: 'Asia/Shanghai',
  fiji: 'Pacific/Fiji',
  india: 'Asia/Kolkata',
  "lao people's democratic republic": 'Asia/Vientiane',
  'lao pdr': 'Asia/Vientiane',
  maldives: 'Indian/Maldives',
  'marshall islands': 'Pacific/Majuro',
  myanmar: 'Asia/Yangon',
  nauru: 'Pacific/Nauru',
  nepal: 'Asia/Kathmandu',
  pakistan: 'Asia/Karachi',
  palau: 'Pacific/Palau',
  philippines: 'Asia/Manila',
  samoa: 'Pacific/Apia',
  'solomon islands': 'Pacific/Guadalcanal',
  'sri lanka': 'Asia/Colombo',
  thailand: 'Asia/Bangkok',
  'timor-leste': 'Asia/Dili',
  tonga: 'Pacific/Tongatapu',
  tuvalu: 'Pacific/Funafuti',
  vanuatu: 'Pacific/Efate',
  vietnam: 'Asia/Ho_Chi_Minh',
  'viet nam': 'Asia/Ho_Chi_Minh',
  // Latin America and the Caribbean
  argentina: 'America/Argentina/Buenos_Aires',
  bolivia: 'America/La_Paz',
  colombia: 'America/Bogota',
  'costa rica': 'America/Costa_Rica',
  'dominican republic': 'America/Santo_Domingo',
  'el salvador': 'America/El_Salvador',
  guatemala: 'America/Guatemala',
  haiti: 'America/Port-au-Prince',
  honduras: 'America/Tegucigalpa',
  jamaica: 'America/Jamaica',
  nicaragua: 'America/Managua',
  panama: 'America/Panama',
  paraguay: 'America/Asuncion',
  peru: 'America/Lima',
  uruguay: 'America/Montevideo',
};

/**
 * Countries spanning more than one civil time: the capital's zone is a best
 * guess, never a fact, and every deadline resolved through it is reported as
 * `approximate_zone` so the UI does not imply precision the data lacks.
 */
export const MULTI_ZONE_COUNTRIES: Readonly<Record<string, string>> = {
  'russian federation': 'Europe/Moscow',
  russia: 'Europe/Moscow',
  indonesia: 'Asia/Jakarta',
  brazil: 'America/Sao_Paulo',
  'congo, democratic republic of': 'Africa/Kinshasa',
  'congo, dem. rep.': 'Africa/Kinshasa',
  mongolia: 'Asia/Ulaanbaatar',
  mexico: 'America/Mexico_City',
  chile: 'America/Santiago',
  ecuador: 'America/Guayaquil',
  kiribati: 'Pacific/Tarawa',
  'micronesia, federated states of': 'Pacific/Pohnpei',
  'papua new guinea': 'Pacific/Port_Moresby',
};

/**
 * Sources that state every deadline in one zone whatever the country. An entry
 * here wins over the country lookup and is never approximate: the zone is
 * stated by the publisher, not inferred.
 *
 * - ADB: the listing header and the profile page both say Manila time.
 * - EBRD: ECEPP labels every closing time "UK Time", in the listing column
 *   header and on the notice page.
 */
export const SOURCE_TIME_ZONES: Readonly<Partial<Record<NoticeSource, string>>> = {
  adb: 'Asia/Manila',
  ebrd: 'Europe/London',
};
