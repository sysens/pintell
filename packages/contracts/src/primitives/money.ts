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
