/**
 * Currencies the World Bank prints by name instead of by code: the Small
 * Assignment award template ("Price: Currency: Amount: Kyrgyzstan Som",
 * OP00058561) and the rows parsed from it, which keep the name as printed.
 * Each name as the notices spell it, upper-cased, with its ISO 4217 code.
 * The list is every name World Bank award rows carried in production on
 * 2 December 2026 (award rows, first and last award date):
 *
 *   UNITED STATES DOLLARS      790  2014-12 – 2023-02
 *   KYRGYZSTAN SOM             887  2015-06 – 2023-02
 *   ARMENIAN DRAM              335  2016-08 – 2023-02
 *   MOLDOVAN LEU               263  2018-05 – 2023-02
 *   EURO                       208  2016-07 – 2023-02
 *   AFGHANI                    152  2015-03 – 2021-06  (the afghani of 2002)
 *   KAZAKHSTAN TENGE           130  2018-06 – 2023-02
 *   UZBEKISTAN SUM              77  2017-10 – 2023-02
 *   TAJIKISTAN SOMONI           65  2016-12 – 2023-02
 *   BELARUSSIAN RUBLE           43  2020-08 – 2022-02  (BYN: after the 2016 redenomination)
 *   RUSSIAN RUBLE               28  2011-06 – 2023-02
 *   UNITED ARAB EMIRATES DIRHAMS, NEW AZERBAIJANIAN MANAT (the manat of 2006),
 *   POUNDS STERLING, SWISS FRANCS, ARGENTINE PESO: one or two each
 *
 * A name not listed stays a name: no rate is stored under it, so a price in
 * it is reported `no_fx_rate`, never converted at a guessed rate.
 */
const PRINTED_NAMES: ReadonlyMap<string, string> = new Map([
  ['UNITED STATES DOLLARS', 'USD'],
  ['KYRGYZSTAN SOM', 'KGS'],
  ['ARMENIAN DRAM', 'AMD'],
  ['MOLDOVAN LEU', 'MDL'],
  ['EURO', 'EUR'],
  ['AFGHANI', 'AFN'],
  ['KAZAKHSTAN TENGE', 'KZT'],
  ['UZBEKISTAN SUM', 'UZS'],
  ['TAJIKISTAN SOMONI', 'TJS'],
  ['BELARUSSIAN RUBLE', 'BYN'],
  ['RUSSIAN RUBLE', 'RUB'],
  ['UNITED ARAB EMIRATES DIRHAMS', 'AED'],
  ['NEW AZERBAIJANIAN MANAT', 'AZN'],
  ['POUNDS STERLING', 'GBP'],
  ['SWISS FRANCS', 'CHF'],
  ['ARGENTINE PESO', 'ARS'],
]);

/** A name followed by its code, as two rows print it: "United States Dollars (USD)". */
const NAMED_CODE = /\(([A-Z]{3})\)$/u;

/**
 * The ISO code of a currency printed by name; null for a code, or a name
 * this list does not know. `printed` is upper-cased with single spaces.
 */
export function codeOfName(printed: string): string | null {
  return NAMED_CODE.exec(printed)?.[1] ?? PRINTED_NAMES.get(printed) ?? null;
}
