import { Module } from '@nestjs/common';
import { PayoutSubscriptionService } from './payout-subscription.service';
import { PayoutSubscriptionController } from './payout-subscription.controller';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';

@Module({
  controllers: [PayoutSubscriptionController],
  providers: [PayoutSubscriptionService, CashfreeService],
  exports: [PayoutSubscriptionService]
})
export class PayoutSubscriptionModule {}
