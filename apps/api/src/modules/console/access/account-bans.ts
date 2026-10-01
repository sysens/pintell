import { Inject, Injectable } from '@nestjs/common';
import type { ClerkClient } from '@clerk/backend';
import { isClerkAPIResponseError } from '@clerk/backend/errors';
import { ensureError } from '@pintell/contracts';

import { notFound, serviceUnavailable } from '../../../common/errors/app-error.js';
import { CLERK_CLIENT } from '../../../infrastructure/clerk/clerk-directory.js';

/**
 * Signing in, as Clerk allows it. A ban ends every session of the person and
 * refuses new ones; lifting it lets them sign in again. Both are idempotent.
 */
export abstract class AccountBans {
  abstract ban(userId: string): Promise<void>;
  abstract unban(userId: string): Promise<void>;
}

@Injectable()
export class ClerkAccountBans extends AccountBans {
  constructor(@Inject(CLERK_CLIENT) private readonly clerk: ClerkClient) {
    super();
  }

  async ban(userId: string): Promise<void> {
    await this.call(() => this.clerk.users.banUser(userId));
  }

  async unban(userId: string): Promise<void> {
    await this.call(() => this.clerk.users.unbanUser(userId));
  }

  /** 404: Clerk no longer has the person; anything else is an outage to retry. */
  private async call(request: () => Promise<object>): Promise<void> {
    try {
      await request();
    } catch (error) {
      if (isClerkAPIResponseError(error) && error.status === 404) {
        throw notFound('The user no longer exists in Clerk.');
      }
      throw serviceUnavailable(ensureError(error));
    }
  }
}
