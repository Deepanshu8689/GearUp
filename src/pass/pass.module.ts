import { Module } from '@nestjs/common';
import { PassService } from './pass.service';
import { PassController } from './pass.controller';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';

@Module({
  controllers: [PassController],
  providers: [PassService, CashfreeService],
  exports: [PassService]
})
export class PassModule {}
