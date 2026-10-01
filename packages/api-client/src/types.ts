import type { z } from 'zod';

/**
 * Query parameters of an endpoint: its query schema's parsed shape with every
 * field optional (defaults are applied by the server). Values are the typed
 * forms — arrays, numbers, booleans — and the client serialises them.
 */
export type QueryOf<S extends z.ZodType> = Partial<z.output<S>>;

/** A request body: the schema's input shape, so fields with server defaults may be omitted. */
export type BodyOf<S extends z.ZodType> = z.input<S>;
