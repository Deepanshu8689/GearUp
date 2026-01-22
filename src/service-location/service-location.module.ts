import { Module } from '@nestjs/common';
import { ServiceLocationService } from './service-location.service';
import { ServiceLocationController } from './service-location.controller';

@Module({
  controllers: [ServiceLocationController],
  providers: [ServiceLocationService],
})
export class ServiceLocationModule {}
