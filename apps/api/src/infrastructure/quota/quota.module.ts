import { Global, Module } from '@nestjs/common';

import { DrizzleQuotaStore, QUOTA_STORE } from './quota-store.js';
import { TokenQuotaService } from './token-quota.service.js';

@Global()
@Module({
  providers: [{ provide: QUOTA_STORE, useClass: DrizzleQuotaStore }, TokenQuotaService],
  exports: [TokenQuotaService],
})
export class QuotaModule {}
