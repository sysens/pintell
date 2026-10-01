import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { JsonObject } from '@pintell/contracts';
import type { FastifyRequest } from 'fastify';

import { AppError } from '../../../common/errors/app-error.js';
import {
  type AuditEntry,
  type ClientInfo,
  clientInfo,
} from '../../../infrastructure/audit/audit.service.js';

/** The operator behind a console mutation, as its audit row records them. */
export interface ConsoleActor {
  readonly userId: string;
  readonly requestId: string;
  readonly client: ClientInfo;
}

/** `handler(@Actor() actor: ConsoleActor)` — the signed-in operator and where they called from. */
export const Actor = createParamDecorator(
  (_data: undefined, context: ExecutionContext): ConsoleActor => {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    if (request.principal === null) {
      throw new AppError('not_authenticated', 401);
    }
    return {
      userId: request.principal.userId,
      requestId: request.id,
      client: clientInfo(request),
    };
  },
);

export interface AuditFacts {
  /** `resource.verb`, lower-case letters and underscores (the console's audit filter shape). */
  readonly action: string;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly organizationId?: string | null;
  /** Ids and before/after values of the fields touched; never secrets. */
  readonly metadata?: JsonObject;
}

/**
 * The audit row for a console mutation. The request id travels in the
 * metadata (the table has no column for it) so an entry can be matched to its
 * request log line; the audit screen reads it back from there.
 */
export function auditEntry(actor: ConsoleActor, facts: AuditFacts): AuditEntry {
  return {
    action: facts.action,
    targetType: facts.targetType,
    targetId: facts.targetId,
    actorUserId: actor.userId,
    organizationId: facts.organizationId ?? null,
    metadata: { ...facts.metadata, requestId: actor.requestId },
    client: actor.client,
  };
}
