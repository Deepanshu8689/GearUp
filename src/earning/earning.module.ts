import { Global, Module } from '@nestjs/common';
import { EarningService } from './earning.service';
import { EarningController } from './earning.controller';
import { EarningAggregation } from './earning.aggregation';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';
@Global()
@Module({
  controllers: [EarningController],
  providers: [EarningService,EarningAggregation, CashfreeService],
  exports:[EarningService]
})
export class EarningModule {}
