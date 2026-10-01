import { Module } from '@nestjs/common';

import { AccountMirror, DrizzleAccountMirror } from './account-mirror.repository.js';
import { AccountRelationships } from './account-relationships.js';
import { AccountSyncService } from './account-sync.service.js';
import { DrizzleRevokedSuperAdmins, RevokedSuperAdmins } from './revoked-super-admins.js';

/** The Clerk mirror (L-42, L-51 data plumbing), shared by the webhook and `/v1/me`. */
@Module({
  providers: [
    { provide: AccountMirror, useClass: DrizzleAccountMirror },
    AccountRelationships,
    { provide: RevokedSuperAdmins, useClass: DrizzleRevokedSuperAdmins },
    AccountSyncService,
  ],
  exports: [AccountSyncService],
})
export class AccountsModule {}
