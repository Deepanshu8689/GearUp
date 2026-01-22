import { Module } from '@nestjs/common';
import { fleetPassService } from './fleet-pass.service';
import { FleetPassController } from './fleet-pass.controller';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';

@Module({
  controllers: [FleetPassController],
  providers: [fleetPassService, CashfreeService],
  exports: [fleetPassService]
})
export class FleetPassModule { }
