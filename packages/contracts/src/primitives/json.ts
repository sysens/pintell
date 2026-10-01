import { z } from 'zod';

/**
 * Any JSON value. Used for columns and payloads whose shape is owned by an
 * upstream system (raw notice payloads) rather than by us. Everything we own
 * gets a real schema instead.
 */
export const jsonValueSchema = z.json();
export type JsonValue = z.infer<typeof jsonValueSchema>;

export const jsonObjectSchema = z.record(z.string(), jsonValueSchema);
export type JsonObject = z.infer<typeof jsonObjectSchema>;
