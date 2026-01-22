import { Module } from '@nestjs/common';
import { FleetService } from './fleet.service';
import { FleetController } from './fleet.controller';
import { FleetAggregation } from './fleet.aggregation';
import { ActivityModule } from 'src/activity/activity.module';

@Module({
  imports : [ActivityModule],
  controllers: [FleetController],
  providers: [FleetService, FleetAggregation],
})
export class FleetModule { }
