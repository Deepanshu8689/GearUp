import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as moment from "moment";
import mongoose, { HydratedDocument } from "mongoose";
class support {
  @Prop({ default: null })
  email: string;

  @Prop({ default: null })
  country_code: string;

  @Prop({ default: null })
  call: string;

  @Prop({ default: null })
  company_address: string;

  @Prop({ default: null })
  company_name: string;

  @Prop({ default: null })
  skype: string;
}

enum modes {
  STRIPE = 'STRIPE',
  RAZORPAY = 'RAZORPAY',
  CASHFREE = 'CASHFREE'
}

export enum DistanceUnit {
  KM = 'km',
  MILE = 'mile'
}

export enum AirportChargesPayout {
  DRIVER = 'DRIVER',
  ADMIN = 'ADMIN'
}

export enum DriverGstPayout {
  DRIVER = 'DRIVER',
  ADMIN = 'ADMIN'
}

// class stripe {
//   @Prop({ default: null })
//   stripe_publishable_key: string;

//   @Prop({ default: null })
//   stripe_secret_key: string;
// }

// class twilio {
//   @Prop({ default: null })
//   twilio_account_sid: string;

//   @Prop({ default: null })
//   twilio_auth_token: string;

//   @Prop({ default: null })
//   twilio_phone_number: string;
// }

class social_links {
  @Prop({ default: null })
  facebook_url: string;

  @Prop({ default: null })
  instagram_url: string;

  @Prop({ default: null })
  youtube_url: string;
}

class email_creds {
  @Prop({ default: null })
  AppEmail: string;

  @Prop({ default: null })
  AppPassword: string;

}

class tax {
  @Prop({ default: null })
  tax_keyword: string;

  @Prop({ default: null })
  tax_keyword_hindi: string;

  @Prop({ default: null })
  tax_percentage: string;

  @Prop({ default: null })
  commission_tax_percentage: string;

  @Prop({ default: null })
  payout_tax_percentage: string;

}

export class StripeConfig {
  @Prop({ default: null })
  key: string;

  @Prop({ default: null })
  secret: string;

  @Prop({ default: null })
  webhook: string;

  @Prop({ default: null })
  platform_charges: string;

}

// razorpay.config.ts
export class RazorpayConfig {
  @Prop({ default: null })
  key: string;

  @Prop({ default: null })
  secret: string;

  @Prop({ default: null })
  webhook: string;

  @Prop({ default: null })
  x_account: string;

  @Prop({ default: null })
  platform_charges: string;

}
export class CashfreeConfig {
  @Prop({ default: null })
  app_id: string;

  @Prop({ default: null })
  secret_key: string;

  @Prop({ default: null })
  payout_app_id: string;

  @Prop({ default: null })
  payout_secret_key: string;

  @Prop({ default: null })
  platform_charges: string;

}

export class PaymentMethods {
  @Prop({ default: true })
  card: boolean;

  @Prop({ default: true })
  wallet: boolean;

  @Prop({ default: true })
  cash: boolean;

  @Prop({ default: true })
  pass: boolean;
}

export class LogsRequired {
  @Prop({ default: true })
  idle: boolean;

  @Prop({ default: true })
  going_to_pickup: boolean;

  @Prop({ default: true })
  on_ride: boolean;
}

export enum JobAssignmentAlgorithm {
  RoundRobin = "RoundRobin",
  LeastServed = "LeastServed",
  Broadcast = "Broadcast", 
  Rating = "Rating"
}

export enum TransactionFeesPayBy {

  App = 'app',
  User = 'user'

}

export enum ServiceTypeForDrivers {
  FREELANCE = "freelance",
  SALARIED = "salaried"
}

export enum PayoutType {
  SUBSCRIPTION = "subscription",
  COMMISSION = "commission"
}

export enum GatewayTypes {

  STRIPE = "stripe",
  RAZORPAY = "razorpay",
  CASHFREE = "cashfree"

}

@Schema()
export class AppConfiguration {
  @Prop({ default: null })
  product_name: string;

  @Prop({ type: support })
  support: support;

  @Prop({ type: email_creds })
  email_creds: email_creds;

  @Prop({ type: social_links })
  social_links: social_links;

  @Prop({ type: tax })
  tax: tax;

  @Prop({ default: modes.STRIPE, enum: modes })
  payment_mode: modes;

  @Prop({ type: StripeConfig })
  stripe: StripeConfig;

  @Prop({ type: RazorpayConfig })
  razorpay: RazorpayConfig;

  @Prop({ type: CashfreeConfig })
  cashfree: CashfreeConfig;

  @Prop({ type: String, default: "USD" })
  currency: string;

  @Prop({ type: String, default: "km" })
  distance_unit: string;

  @Prop({ type: String, enum: TransactionFeesPayBy, default: TransactionFeesPayBy.App })
  transaction_fees_pay_by: TransactionFeesPayBy;

  @Prop({ type: String, enum: ["WEEKLY", "IMMEDIATE"], default: "WEEKLY" })
  payout_mode: string;

  @Prop({ type: String, enum: AirportChargesPayout, default: AirportChargesPayout.DRIVER })
  airport_charges_payout: string;

  @Prop({ type: String, enum: DriverGstPayout, default: DriverGstPayout.ADMIN })
  driver_gst_payout: string;

  @Prop({ type: [String], default: [ServiceTypeForDrivers.FREELANCE, ServiceTypeForDrivers.SALARIED] })
  driver_service_type: string[];

  @Prop({ type: PaymentMethods, default: { card: true, wallet: true, cash: true, pass: true } })
  payment_methods: PaymentMethods;

  @Prop({ type: LogsRequired, default: { idle: true, going_to_pickup: true, on_ride: true } })
  logs_required: LogsRequired;

  @Prop({ type: Boolean, default: true })
  use_service_area: boolean;

  @Prop({ type: String, default: null })
  police_number: string;

  @Prop({
    type: [String],
    default: [PayoutType.SUBSCRIPTION, PayoutType.COMMISSION]
  })
  payout_type: string[];

  @Prop({
    type: [String],
    default: [PayoutType.SUBSCRIPTION, PayoutType.COMMISSION]
  })
  payout_type_fleet: string[];

  @Prop({ type: String, enum: JobAssignmentAlgorithm, default: JobAssignmentAlgorithm.RoundRobin })
  job_asign_algorithm: string;

  @Prop({ type: Boolean, default: true })
  show_booking_price_that_customer_paid_for_cash: boolean;

  @Prop({ type: Boolean, default: true })
  show_booking_price_that_customer_paid_for_online: boolean;

}

export type AppConfigurationDocument = HydratedDocument<AppConfiguration>
export const AppConfigurationModel = SchemaFactory.createForClass(AppConfiguration)