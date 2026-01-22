import { Module } from '@nestjs/common';
import { DriverService } from './driver.service';
import { DriverController } from './driver.controller';
import { DriverGateway } from './driver.gateway';
import { DriverAggregation } from './driver.aggregation';
import { CustomerAggregation } from 'src/customer/customer.aggreagtion';

@Module({
  
  controllers: [DriverController],
  providers: [DriverService,DriverGateway,DriverAggregation,CustomerAggregation],
  exports:[DriverService]
  
})
export class DriverModule {}
