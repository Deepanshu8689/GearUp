import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as moment from 'moment';
import { HydratedDocument } from 'mongoose';
import * as mongosse from 'mongoose';
export enum BookingStatus {
  Request = 'request',
  Ongoing = 'current',
  Completed = 'completed',
  Accept = 'accepted',
  Cancelled = 'cancelled',
  Failed = "failed"
}

export enum PaymentMode {
  Stripe = 'stripe',
  Cashfree = 'cashfree',
  Razorpay = 'razorpay',
}

export enum BookingType {
  Current = 'current',
  Schedule = 'schedule',
}

export enum RequestType {
  Parcel = 'parcel',
  Ride = 'ride',
  intercity = 'intercity',
  Hourly = 'hourly',
  Daily = 'daily'
}

export enum RideStatus {
  AtPickup = 'reached_at_pickup',
  RideStart = 'start_ride',
  Atdestination = 'reached_at_stop_1',
  RideCompleted = 'started_from_Stop_1',
  reached_at_stop_2 = 'reached_at_stop_2',
  started_from_Stop_2 = 'started_from_Stop_2'
}

export enum GenderPrefrence {
  Female = 'female',
  None = 'none',
  Male = 'male'
}

export enum RequestedBy {
  Customer = 'customer',
  Driver = 'driver',
  Company = 'company',
  Agent = 'agent'
}

export enum CommissionType {

  Commission = 'commission',
  Pass = 'pass'

}

export enum BookingFor {
  Customer = 'customer',
  Company = 'company',
  CompanyRider = 'company_rider',
  CompanyClient = 'company_client',
  AgentCustomer = 'agent_customer',
}

@Schema()
export class Booking {
  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Customers' }) // Add reference to Vehicle schema
  customer_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Company' })
  company_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'CompanyClient' }) // Add reference to Vehicle schema
  company_client_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Admin' })
  dispatcher_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Admin' })
  assigned_by: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Drivers' }) // Add reference to Vehicle schema
  driver_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'AgentCustomer', default: null })
  agent_customer_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Agent', default: null })
  agent_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId }) // reffernce to pass used --- may be fleet or driver pass
  pass_id: mongosse.Types.ObjectId;

  @Prop({ default: null })
  booking_id: string;

  @Prop({ default: null })
  rzr_order_id: string;

  @Prop({ default: null })
  stripe_intent_id: string;

  @Prop({ default: null })
  payment_id: string;

  @Prop({ default: false, type: Boolean })
  is_salaried_booking: boolean;

  @Prop({ default: null })
  cashfree_order_id: string;

  @Prop({ default: null })
  cashfree_refund_id: string;

  @Prop({ default: false, type: Boolean })
  refund_confirmed: boolean;

  @Prop({ default: null })
  payment_session_id: string;

  @Prop({ default: null })
  you_earn: number;

  @Prop({ default: null })
  routeUrl: string;

  @Prop({ default: false })
  is_request_type_broadcast: boolean;

  @Prop({ enum: RequestType, default: RequestType.Ride })
  request_type: RequestType;

  @Prop({ default: null })
  sender_name: string;

  @Prop({ default: null })
  sender_country_code: string;

  @Prop({ default: null })
  sender_number: string;

  @Prop({ default: null })
  receiver_name: string;

  @Prop({ default: null })
  receiver_country_code: string;

  @Prop({ enum: CommissionType, default: CommissionType.Commission })
  commission_type: string;

  @Prop({ default: null, type: mongosse.Schema.Types.ObjectId, ref: 'Fleet' })
  fleet_id: mongosse.Types.ObjectId;

  @Prop({ default: null, type: mongosse.Schema.Types.ObjectId, ref: 'Fleet' })
  requested_fleet_id: mongosse.Types.ObjectId;

  @Prop({ default: null })
  receiver_number: string;

  @Prop({ default: false })
  is_broadcast: boolean;

  @Prop({ default: null })
  parcel_details: string;

  @Prop({ default: 0 })
  airport_pickup_charges: number;

  @Prop({ default: 0 })
  cancellation_charges: number;

  @Prop({ default: 0 })
  airport_drop_charges: number;

  @Prop({ default: null })
  arrived_at_intercity_destination: number;

  @Prop({ default: null })
  started_from_intercity_destination: number;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Coupons' }) // Add reference to Vehicle schema
  coupon_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Vehicle_types' }) // Add reference to Vehicle schema
  vehicle_id: string;

  @Prop({ default: null })
  vehicle_type_group: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Vehicle_details' }) // Add reference to Vehicle schema
  vehicleDetail_id: string;

  @Prop({ default: false })
  payment_confirmed: boolean;

  @Prop({ default: null, type: String })
  parcel_img_at_pickup: string;

  @Prop({ default: null, type: String })
  parcel_img_at_drop: string;

  @Prop({ default: false })
  payment_received: boolean;

  @Prop({ default: null })
  pickup_address: string;

  @Prop({ default: null })
  drop_address: string;

  @Prop({ default: null })
  pickup_lat: string;

  @Prop({ default: null })
  pickup_long: string;

  @Prop({ default: null })
  total_distance_covered: number;

  @Prop({ default: null })
  drop_lat: string;

  @Prop({ default: null })
  drop_long: string;

  @Prop({ type: [{ name: String, lat: String, long: String }], default: null })
  stops: {
    name: string;
    lat: String;
    long: String;
  }[];

  @Prop({ default: 0 })
  app_commission: number;

  @Prop({ default: 0 })
  app_commission_value: number;

  @Prop({ default: "percentage" })
  app_commission_unit: string;

  @Prop({ default: null })
  arrived_at_stop_1: number;

  @Prop({ default: null })
  started_from_stop_1: number;

  @Prop({ default: null })
  total_rental_hours: number;

  @Prop({ default: null })
  total_hours: number;

  @Prop({ default: null })
  extra_hours: number;

  @Prop({ default: null })
  admin_amount: number;

  @Prop({ default: null })
  payout_amount: number;

  @Prop({ default: null })
  extra_hours_amount: number;

  @Prop({ default: null })
  extra_kms_amount: number;

  @Prop({ default: null })
  extra_kms: number;

  @Prop({ default: null })
  arrived_at_stop_2: number;

  @Prop({ default: null })
  started_from_stop_2: number;

  @Prop({ default: null })
  arrived_pickup_loc_at: number;

  @Prop({ default: null })
  schedule_date: number;

  @Prop({ type: String, enum: BookingStatus, default: null })
  booking_status: string;

  @Prop({ type: String, enum: BookingType, default: 'current' })
  booking_type: string;

  @Prop({ type: String, enum: RideStatus, default: null })
  ride_status: string;

  @Prop({ default: null })
  cancelled_reason: string;

  @Prop({ default: false })
  is_ride_started: boolean;

  @Prop({ default: false })
  sent_dispatch_noti: boolean;

  @Prop({ default: false })
  booking_reminder_noti: boolean;

  @Prop({ default: null })
  cancelled_by: string;

  @Prop({
    default: PaymentMode.Stripe,
    enum: PaymentMode,
  })
  payment_gateway: string;

  @Prop({ default: null })
  payment_method: string;

  @Prop({ default: null })
  payment_method_id: string;

  @Prop({ default: null })
  payment_status: string;

  @Prop({ default: null })
  distance_in_km: number;

  @Prop({ default: null })
  base_fee: number;

  @Prop({ default: null })
  base_fee_with_discount: number;

  @Prop({ default: null })
  stop_charges: number;

  @Prop({ default: null })
  surcharge_amount: number;

  @Prop({ default: null })
  agent_commission: number;

  @Prop({ default: null })
  agent_commission_percentage: string;

  @Prop({ default: null })
  surcharge_multiplier: number;

  @Prop({ default: null })
  toll_price: number;

  @Prop({ default: null })
  tip_driver: number;

  @Prop({ default: null })
  gst: number;

  @Prop({ default: null })
  commission_gst_amount: number;

  @Prop({ default: null })
  payout_gst_amount: number;

  @Prop({ default: null })
  coupon_discount: number;

  @Prop({ default: null })
  total_amount: number;

  @Prop({ default: null })
  return_trip_charges: number;

  @Prop({ default: null })
  night_stay_charges: number;

  @Prop({ type: String, enum: GenderPrefrence, default: GenderPrefrence.None })
  gender_prefrence: GenderPrefrence;

  @Prop({ default: null })
  ride_otp: number;

  @Prop({ default: null })
  waiting_charge_per_min: number;

  @Prop({ default: false })
  is_waiting_charge_noti_send: boolean;

  @Prop({ default: false })
  is_stop1_charge_noti_send: boolean;

  @Prop({ default: false })
  is_stop2_charge_noti_send: boolean;

  @Prop({ default: false })
  rate_by_customer: boolean;

  @Prop({ default: false })
  rate_by_driver: boolean;

  @Prop({ default: null })
  extimated_delivery_time: string;

  @Prop({ default: null })
  start_ride_at: number;

  @Prop({ default: 0 })
  last_stop_charges_mins: number;

  @Prop({
    type: Boolean,
    default: false
  })
  return_trip: boolean;

  @Prop({
    type: Boolean,
    default: false
  })
  night_stay: boolean;

  @Prop({ default: 0 })
  last_stop2_charges_mins: number;

  @Prop({ default: 0 })
  last_start_ride_charges_mins: number;

  @Prop({ default: null })
  complete_delivery_at: number;

  @Prop({ type: Boolean, default: false })
  is_volunteer: boolean;

  @Prop({ type: [String], default: null })
  filter: string[];

  @Prop({ type: Number, default: moment().utc().valueOf() })
  created_at: number;

  @Prop({ type: Number, default: null })
  updated_at: number;

  @Prop({ type: String, enum: RequestedBy, default: RequestedBy.Customer })
  requested_by: string;

  @Prop({ type: String, default: null })
  guest_name: string;

  @Prop({ type: String, default: null })
  guest_country_code: string;

  @Prop({ type: String, default: null })
  guest_phone: string;

  @Prop({ type: Number, default: null })
  hourly_rate: number;

  @Prop({ type: Number, default: null })
  hourly_km_rate: number;

  @Prop({ type: Number, default: null })
  hourly_max_km: number;

  @Prop({ type: Number, default: null })
  kms_limit: number;

  @Prop({ type: Number, default: null })
  add_up_kms: number;

  @Prop({ type: Number, default: null })
  insurance_fees: number;

  @Prop({ type: Number, default: null })
  insurance_fees_multiplier: number;

  @Prop({ type: Number, default: null })
  city_fees: number;

  @Prop({ type: String, default: null })
  city_fees_unit: string;

  @Prop({ type: Number, default: null })
  infrastructure_fees: number;

  @Prop({ type: Number, default: null })
  commission_percentage: number;

  @Prop({ type: Number, default: null })
  intercity_commision_percentage: number;

  @Prop({ type: Number, default: null })
  basic_trip_amount: number;

  @Prop({ type: Number, default: null })
  total_trip_price_to_be_paid_by_customer: number;

  fare_breakdown: any;

  @Prop({ type: String, enum: BookingFor, default: BookingFor.Customer })
  booking_for: string;

  @Prop({ type: Boolean, default: false })
  is_ac_non_ac: boolean;

  @Prop({ default: 0, type: Number })
  cancellation_charges_applied: number;

}

export type BookingDocment = HydratedDocument<Booking>;
export const BookingModel = SchemaFactory.createForClass(Booking);
