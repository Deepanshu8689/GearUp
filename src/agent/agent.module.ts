import { Module } from '@nestjs/common';
import { AgentService } from './agent.service';
import { AgentController } from './agent.controller';
import { ActivityService } from 'src/activity/activity.service';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ActivityModule } from 'src/activity/activity.module';
import { PaymentService } from 'src/payment/payment.service';
import { CreateBookingService } from 'src/booking/create.booking.service';

@Module({
  imports: [EventEmitterModule.forRoot(), ActivityModule],
  providers: [AgentService, PaymentService, CreateBookingService],
  controllers: [AgentController]
})
export class AgentModule {}
