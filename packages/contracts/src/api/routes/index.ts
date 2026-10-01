import { CONSOLE_ROUTES } from './console.js';
import { PRODUCT_ROUTES } from './product.js';

export { CONSOLE_ROUTES } from './console.js';
export { API_PREFIX, pathSegment, PRODUCT_ROUTES } from './product.js';

/**
 * Typed path builders for every endpoint, e.g.
 * `API_ROUTES.tenders.detail(id)` → `/v1/tenders/<encoded id>`. Paths carry no
 * query string; clients append one built from the endpoint's query schema.
 */
export const API_ROUTES = {
  ...PRODUCT_ROUTES,
  console: CONSOLE_ROUTES,
} as const;
export type ApiRoutes = typeof API_ROUTES;
