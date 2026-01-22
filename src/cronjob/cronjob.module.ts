import { Module } from '@nestjs/common';
import { CronjobService } from './cronjob.service';
import { BookingService } from 'src/booking/booking.service';

@Module({
  providers: [CronjobService]
})
export class CronjobModule {}
