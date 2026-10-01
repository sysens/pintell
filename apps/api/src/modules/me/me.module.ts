import { Module } from '@nestjs/common';

import { AccountsModule } from '../accounts/accounts.module.js';
import { AccountReader } from './account-reader.js';
import { MeController } from './me.controller.js';
import { MeService } from './me.service.js';

@Module({
  imports: [AccountsModule],
  controllers: [MeController],
  providers: [AccountReader, MeService],
})
export class MeModule {}
