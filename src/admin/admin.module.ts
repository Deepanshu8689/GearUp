import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { AdminAggregation } from './admin.aggregation';
import { EarningService } from 'src/earning/earning.service';
import { PaymentService } from 'src/payment/payment.service';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';

@Module({
  controllers: [AdminController],
  providers: [AdminService,AdminAggregation,PaymentService, CashfreeService],
  exports:[AdminService]
})
export class AdminModule {}
