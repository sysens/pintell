import {
  API_ROUTES,
  type JvSimulation,
  jvSimulationSchema,
  type NameScreening,
  nameScreeningSchema,
  type Partner,
  type partnerInputSchema,
  type PartnerList,
  partnerListSchema,
  partnerSchema,
} from '@pintell/contracts';

import type { CallOptions, Transport } from '../transport.js';
import type { BodyOf } from '../types.js';

export type PartnerInput = BodyOf<typeof partnerInputSchema>;

/**
 * The organization's JV partners (M3 §4.5): firms it would bid with, in its
 * own profile's vocabulary. Members read them; administrators edit them.
 */
export function partnersApi(t: Transport) {
  return {
    list: (options?: CallOptions): Promise<PartnerList> =>
      t.json(
        { method: 'GET', path: API_ROUTES.organization.partners, signal: options?.signal },
        partnerListSchema,
      ),
    create: (body: PartnerInput, options?: CallOptions): Promise<Partner> =>
      t.json(
        { method: 'POST', path: API_ROUTES.organization.partners, body, signal: options?.signal },
        partnerSchema,
      ),
    update: (partnerId: string, body: PartnerInput, options?: CallOptions): Promise<Partner> =>
      t.json(
        {
          method: 'PUT',
          path: API_ROUTES.organization.partnerDetail(partnerId),
          body,
          signal: options?.signal,
        },
        partnerSchema,
      ),
    remove: (partnerId: string, options?: CallOptions): Promise<void> =>
      t.empty({
        method: 'DELETE',
        path: API_ROUTES.organization.partnerDetail(partnerId),
        signal: options?.signal,
      }),
    /** The saved partners against both debarment lists (docs/RADAR.md). */
    screening: (options?: CallOptions): Promise<NameScreening> =>
      t.json(
        { method: 'GET', path: API_ROUTES.organization.partnerScreening, signal: options?.signal },
        nameScreeningSchema,
      ),
    /** Typed names (partners, subcontractors, competitors) against both debarment lists. */
    screen: (names: readonly string[], options?: CallOptions): Promise<NameScreening> =>
      t.json(
        {
          method: 'POST',
          path: API_ROUTES.organization.partnerScreening,
          body: { names },
          signal: options?.signal,
        },
        nameScreeningSchema,
      ),
    /** The tender read alone, combined and member by member with this partner. */
    simulate: (tenderId: string, partnerId: string, options?: CallOptions): Promise<JvSimulation> =>
      t.json(
        {
          method: 'POST',
          path: API_ROUTES.tenders.jvSimulation(tenderId),
          body: { partnerId },
          signal: options?.signal,
        },
        jvSimulationSchema,
      ),
  };
}

export type PartnersApi = ReturnType<typeof partnersApi>;
