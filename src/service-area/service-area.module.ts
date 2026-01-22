import { Module } from '@nestjs/common';
import { ServiceAreaService } from './service-area.service';
import { ServiceAreaController } from './service-area.controller';

@Module({
  controllers: [ServiceAreaController],
  providers: [ServiceAreaService],
})
export class ServiceAreaModule {}
