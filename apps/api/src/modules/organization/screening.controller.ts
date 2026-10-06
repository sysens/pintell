import { Controller, Get, Injectable, SerializeOptions } from '@nestjs/common';
import { type OrganizationScreening, organizationScreeningSchema } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { sanctionsScreenings } from '@pintell/db/schema';
import { eq } from 'drizzle-orm';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { organizationOf } from '../member/active-organization.js';

/** The organization's latest sanctions screening; one row per organization. */
@Injectable()
export class ScreeningRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async find(organizationId: string): Promise<OrganizationScreening> {
    const [row] = await this.database.db
      .select()
      .from(sanctionsScreenings)
      .where(eq(sanctionsScreenings.organizationId, organizationId))
      .limit(1);
    return {
      screening:
        row === undefined
          ? null
          : {
              result: row.result,
              matches: row.matches,
              sources: row.sources,
              checkedAt: row.checkedAt.toISOString(),
            },
    };
  }
}

/**
 * `GET /v1/organization/screening` (M3 §5): whether a listed debarred name
 * came close to one of the organization's names. Informational: a possible
 * match is for a person to review, and the declaration stays the firm's own.
 */
@Controller('organization/screening')
export class ScreeningController {
  constructor(private readonly screenings: ScreeningRepository) {}

  @Get()
  @RequireOrganization({ allowUnconfirmed: true })
  @SerializeOptions({ schema: organizationScreeningSchema })
  get(@CurrentPrincipal() principal: Principal): Promise<OrganizationScreening> {
    return this.screenings.find(organizationOf(principal));
  }
}
