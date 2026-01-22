import { Module } from '@nestjs/common';
import { BankService } from './bank.service';
import { BankController } from './bank.controller';
import { DbModule } from 'src/db/db.module';
import { PaymentModule } from 'src/payment/payment.module';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';


@Module({
  imports:[
    DbModule,
    PaymentModule
  ],
  controllers: [BankController],
  providers: [BankService, CashfreeService],
})
export class BankModule {}
