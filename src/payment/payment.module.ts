import { Module } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { PaymentController } from './payment.controller';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';

@Module({
  controllers: [PaymentController],
  providers: [PaymentService, CashfreeService],
  exports:[PaymentService]
})
export class PaymentModule {}
