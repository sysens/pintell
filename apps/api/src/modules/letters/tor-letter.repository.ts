import { Injectable } from '@nestjs/common';
import type { DatabaseHandle } from '@pintell/db';
import { notices, organizations } from '@pintell/db/schema';
import { and, eq, isNull } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

/** Only what the notice itself states: the letter may contain no other fact about it. */
export interface LetterNoticeFacts {
  readonly title: string | null;
  readonly projectName: string | null;
  readonly bidReference: string | null;
  readonly country: string | null;
  readonly contactName: string | null;
  readonly contactOrganization: string | null;
  readonly contactEmail: string | null;
  readonly contactAddress: string | null;
  readonly contactCity: string | null;
  readonly contactCountry: string | null;
  readonly deadlineAt: Date | null;
}

@Injectable()
export class TorLetterRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async notice(noticeId: string): Promise<LetterNoticeFacts | null> {
    const [row] = await this.database.db
      .select({
        title: notices.title,
        projectName: notices.projectName,
        bidReference: notices.bidReference,
        country: notices.country,
        contactName: notices.contactName,
        contactOrganization: notices.contactOrganization,
        contactEmail: notices.contactEmail,
        contactAddress: notices.contactAddress,
        contactCity: notices.contactCity,
        contactCountry: notices.contactCountry,
        deadlineAt: notices.deadlineAt,
      })
      .from(notices)
      .where(eq(notices.id, noticeId))
      .limit(1);
    return row ?? null;
  }

  async organizationName(organizationId: string): Promise<string | null> {
    const [row] = await this.database.db
      .select({ name: organizations.name })
      .from(organizations)
      .where(and(eq(organizations.id, organizationId), isNull(organizations.deletedAt)))
      .limit(1);
    return row?.name ?? null;
  }
}
