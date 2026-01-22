import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import * as moment from 'moment';

@Schema({ _id: false })
export class NotificationTranslation {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  body: string;
}

export const NotificationTranslationSchema = SchemaFactory.createForClass(
  NotificationTranslation,
);

@Schema()
export class NotificationTemplate {
  @Prop({ required: true, unique: true, index: true })
  key: string;

  @Prop({ type: NotificationTranslationSchema, required: true })
  english: NotificationTranslation;

  @Prop({ type: NotificationTranslationSchema })
  hindi?: NotificationTranslation;

  @Prop({ type: NotificationTranslationSchema })
  french?: NotificationTranslation;

  @Prop({ type: NotificationTranslationSchema })
  spanish?: NotificationTranslation;

  @Prop({ type: NotificationTranslationSchema })
  kannada: NotificationTranslation;

  @Prop({ type: NotificationTranslationSchema })
  tamil: NotificationTranslation;

  @Prop({ type: NotificationTranslationSchema })
  telugu: NotificationTranslation;

  @Prop({ type: NotificationTranslationSchema })
  marathi: NotificationTranslation;

  @Prop({ type: NotificationTranslationSchema })
  odia: NotificationTranslation;

  @Prop({ type: NotificationTranslationSchema })
  bengali: NotificationTranslation;

  @Prop({ type: NotificationTranslationSchema })
  malayalam: NotificationTranslation;

  @Prop({ type: NotificationTranslationSchema })
  gujarati: NotificationTranslation;

  @Prop({ type: [String], default: [] })
  variables: string[];

  @Prop({ type: Number, default: moment().utc().valueOf() })
  created_at: number;

  @Prop({ type: Number, default: null })
  updated_at: number;
}

export type NotificationTemplateDocument =
  HydratedDocument<NotificationTemplate>;

export const NotificationTemplateSchema =
  SchemaFactory.createForClass(NotificationTemplate);

export enum NotificationKey {
  //driver
  DRIVER_SOS_ALERT = 'DRIVER_SOS_ALERT',
  HOURLY_TIME_LIMIT_EXCEEDED_CUSTOMER = 'HOURLY_TIME_LIMIT_EXCEEDED_CUSTOMER',
  HOURLY_TIME_LIMIT_EXCEEDED_DRIVER = 'HOURLY_TIME_LIMIT_EXCEEDED_DRIVER',
  DRIVER_REQUEST_APPROVED = 'DRIVER_REQUEST_APPROVED',
  DRIVER_REQUEST_REJECTED = 'DRIVER_REQUEST_REJECTED',
  DRIVER_ACCOUNT_INACTIVE_DUE_TO_DOCUMENT_EXPIRY = 'DRIVER_ACCOUNT_INACTIVE_DUE_TO_DOCUMENT_EXPIRY',

  PAYOUT_SUBSCRIPTION_EXPIRED = 'PAYOUT_SUBSCRIPTION_EXPIRED', //updatePassUsage

  //common
  //payout
  DRIVER_RIDE_COMPLETED_NEXT_SCHEDULED = 'DRIVER_RIDE_COMPLETED_NEXT_SCHEDULED',
  CUSTOMER_NEXT_SCHEDULED_RIDE_REMINDER = 'CUSTOMER_NEXT_SCHEDULED_RIDE_REMINDER',
  PAYMENT_DONE = 'PAYMENT_DONE',
  // updatePassUsage
  PAYOUT_PASS_EXPIRED_MAX_RIDES = 'PAYOUT_PASS_EXPIRED_MAX_RIDES',

  PASS_EXPIRED = 'PASS_EXPIRED',

  //chatService
  MESSAGE_DRIVER = 'MESSAGE_DRIVER',
  MESSAGE_CUSTOMER = 'MESSAGE_CUSTOMER',

  //paymentService
  INSUFFICIENT_WALLET_FUNDS = 'INSUFFICIENT_WALLET_FUNDS',

  // Booking
  SEND_BOOKING_REQUEST_BROADCAST = 'SEND_BOOKING_REQUEST_BROADCAST',
  DISPATCHER_RIDE_SCHEDULED = 'DISPATCHER_RIDE_SCHEDULED',
  BOOKING_STOP_UPDATED = 'BOOKING_STOP_UPDATED',
  BOOKING_ACCEPTED_RIDE = 'BOOKING_ACCEPTED_RIDE',
  BOOKING_ACCEPTED_PARCEL = 'BOOKING_ACCEPTED_PARCEL',
  TIP_UPDATED_BY_CUSTOMER = 'TIP_UPDATED_BY_CUSTOMER',




}
