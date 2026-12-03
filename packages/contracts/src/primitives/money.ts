import { z } from 'zod';

/** ISO 4217 alphabetic code, normalised to upper case. */
export const currencyCodeSchema = z
  .string()
  .trim()
  .length(3)
  .transform((code) => code.toUpperCase())
  .pipe(z.string().regex(/^[A-Z]{3}$/));
export type CurrencyCode = z.infer<typeof currencyCodeSchema>;

/**
 * An amount in a stated currency. Amounts in different currencies are never
 * compared directly — see domain/compliance `compareMoney`.
 */
export const moneySchema = z.object({
  amount: z.number(),
  currency: currencyCodeSchema,
});
export type Money = z.infer<typeof moneySchema>;

/**
 * One currency's share of a price as an award notice prints it. A contract
 * priced in several currencies is printed as several parts
 * ("USD 9,526,957.95; UZS 20,732,732,614.47", OP00082726). The currency is
 * kept as printed: an ISO code on the main template, a currency name
 * ("Kyrgyzstan Som") on the Small Assignment one. The amount is an exact
 * decimal string for a `numeric` column.
 */
export const moneyPartSchema = z.object({
  currency: z.string().trim().min(1).max(64),
  amount: z.string().regex(/^\d{1,16}(?:\.\d+)?$/),
  /**
   * The code the bank printed, present only where the feed corrected
   * `currency` (feed award parser 10): a Belarusian rouble printed as BYN at
   * the old BYR scale or the reverse, told apart by the bid's own USD or EUR
   * price, and a contract printed in USD at exactly its evaluated UZS amount.
   */
  printedCurrency: z.string().trim().min(1).max(64).optional(),
});
export type MoneyPart = z.infer<typeof moneyPartSchema>;

/** Every part of each price of an award or a bid, in printed order; empty where nothing was printed. */
export const awardPricePartsSchema = z.object({
  bidPriceOpening: z.array(moneyPartSchema),
  evaluatedPrice: z.array(moneyPartSchema),
  contractPrice: z.array(moneyPartSchema),
});
export type AwardPriceParts = z.infer<typeof awardPricePartsSchema>;
