import { Module } from '@nestjs/common';
import { ConfigurationService } from './configuration.service';
import { ConfigurationController } from './configuration.controller';
import { PaymentModule } from 'src/payment/payment.module';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';

@Module({
  imports: [
    PaymentModule
  ],
  controllers: [ConfigurationController],
  providers: [ConfigurationService, CashfreeService],
  exports:[ConfigurationService]
})
export class ConfigurationModule {}
