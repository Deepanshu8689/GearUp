import { Module } from '@nestjs/common';
import { WalletService } from './wallet.service';
import { WalletController } from './wallet.controller';
import { PaymentService } from 'src/payment/payment.service';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';

@Module({
  controllers: [WalletController],
  providers: [WalletService,PaymentService, CashfreeService],
})
export class WalletModule {}
