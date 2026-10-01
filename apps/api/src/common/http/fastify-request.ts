import type { Principal } from '../auth/principal.js';

/*
 * Properties the API adds to every Fastify request. `principal` is declared on the
 * instance with `decorateRequest` (see http/configure-app.ts) so every request has
 * the same object shape; `rawBody` is kept only on routes that opt in with
 * `@RouteConfig({ rawBody: true })` (the Clerk webhook).
 */
declare module 'fastify' {
  interface FastifyRequest {
    principal: Principal | null;
    rawBody?: Buffer;
  }

  interface FastifyContextConfig {
    /** Keep the unparsed body as `request.rawBody` (signature verification). */
    rawBody?: boolean;
  }
}
