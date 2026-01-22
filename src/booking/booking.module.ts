import { Global, Module } from '@nestjs/common';
import { BookingService } from './booking.service';
import { BookingController } from './booking.controller';
import { CommonService } from 'src/common/common.service';
import { BookingGateway } from './booking.gateway';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { BookingAggregation } from './booking.aggregation';
import { DriverService } from 'src/driver/driver.service';
import { ActivityModule } from 'src/activity/activity.module';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';
import { CreateBookingService } from './create.booking.service';
import { AvailableRideService } from './avaliable.rides.service';
@Global()
@Module({
  imports: [EventEmitterModule.forRoot(), ActivityModule],
  controllers: [BookingController],
  providers: [
    BookingService,
    CommonService,
    CashfreeService,
    BookingGateway,
    BookingAggregation,
    CreateBookingService,
    AvailableRideService,
  ],
  exports: [BookingService, BookingGateway, BookingAggregation]
})
export class BookingModule { }
