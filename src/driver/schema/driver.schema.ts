import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as moment from 'moment';
import mongoose, { HydratedDocument } from 'mongoose';
import * as mongosse from 'mongoose';
import { PayoutType } from 'src/configuration/schema/app-configuration.schema';
import { ServiceType as VehicleServiceType } from 'src/vehicle/schema/vehicle.schema';
// import { UsersType } from "../roles/role";
export enum status {
  Online = 'online',
  Offline = 'offline',
}

export enum ride_status {
  busy = 'busy',
  free = 'free',
}

export enum Gender {
  Male = 'male',
  Female = 'female',
  Other = 'other'
}

export enum ServiceType {

  FREELANCE = 'freelance',
  SALARIED = 'salaried'

}

@Schema()
export class Drivers {
  @Prop({ type: mongosse.Types.ObjectId, default: null, ref: 'refrals' })
  referral_id: string

  @Prop({ type: String, default: null })
  name: string;

  @Prop({ type: String, default: null })
  email: string;

  @Prop({ type: String, enum: ServiceType, default: null })
  driver_service_type: ServiceType;

  @Prop({ type: String, enum: Gender, default: null })
  gender: Gender;

  @Prop({ type: String, default: null })
  country_code: string;

  @Prop({ type: String, default: null })
  rzr_contact_id: string

  @Prop({ type: String, default: null })
  beneId: string

  @Prop({ default: null })
  commission: number;

  @Prop({ default: [VehicleServiceType.Ride, VehicleServiceType.Intercity, VehicleServiceType.Hourly, VehicleServiceType.Parcel], type: [String], enum: VehicleServiceType })
  service_prefrence: VehicleServiceType[];

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Vehicle_types' }) // Add reference to Vehicle schema
  vehicle_type_id: string;

  @Prop({ default: [], type: [mongoose.Schema.Types.ObjectId], ref: 'Vehicle_types' })
  alternate_vehicle_types: string[];

  @Prop({ type: String, default: null })
  phone: string;

  @Prop({ type: String, default: null })
  license_number: string;

  @Prop({ type: String, unique: true, sparse: true, index: true })
  aadhaar_number: string;

  @Prop({ type: String, default: null })
  pan_number: string;

  @Prop({ type: String, default: null })
  image: string;

  @Prop({ type: String, default: null })
  latitude: string;

  @Prop({ type: String, default: null })
  longitude: string;

  @Prop({ type: String, default: null })
  temp_email: string;

  @Prop({ type: String, default: null })
  temp_phone: string;

  @Prop({ type: String, default: null })
  temp_country_code: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Fleet', default: null })
  fleet_id: string;

  @Prop({ type: Number, default: null })
  temp_email_otp: number;

  @Prop({ type: Number, default: null })
  temp_phone_otp: number;

  @Prop({ type: Number, default: null })
  temp_email_otp_at: number;

  @Prop({ type: Number, default: null })
  temp_phone_otp_at: number;

  @Prop({ type: Boolean, default: false })
  is_bank_added: boolean;

  @Prop({ type: Boolean, default: true })
  is_active: boolean;

  @Prop({ type: Boolean, default: false })
  is_block: boolean;

  @Prop({ type: Boolean, default: null })
  is_approved: boolean;

  @Prop({ type: Boolean, default: false })
  is_doc_update: boolean;

  @Prop({ default: null })
  approved_on: number;

  @Prop({ default: null })
  reject_on: number;

  @Prop({ default: null })
  referral_code: string;

  @Prop({ default: null })
  referral_amount: number;

  @Prop({ default: 0, type: Number })
  cancellation_charges: number;

  @Prop({ default: null })
  applied_referral_code: string;

  @Prop({ default: false })
  applied_referral_code_consumed: boolean;

  @Prop({ default: null })
  reject_reason: string;

  @Prop({ default: null })
  phase_start_at: number;

  @Prop({ default: null })
  total_online_time: number;

  @Prop({ default: null })
  total_on_pickup_time: number;

  @Prop({ default: null })
  total_on_ride_time: number;

  @Prop({ default: null })
  last_phase_start_at: number;

  @Prop({ type: Boolean, default: false })
  is_email_verify: boolean;

  @Prop({ type: Boolean, default: false })
  is_phone_verify: boolean;

  @Prop({ type: String, enum: status, default: status.Offline })
  status: string;

  @Prop({ type: String, enum: ride_status, default: ride_status.free })
  ride_status: string;

  @Prop({ type: String, default: null })
  device_type: string;

  @Prop({ type: String, default: "english" })
  preferred_language: string;

  @Prop({ type: String, default: "USD" })
  preferred_currency: string;

  @Prop({ type: String, default: "$" })
  currency_symbol: string;

  @Prop({ default: 0 })
  pending_submit_cash: number;

  @Prop({ default: null })
  pending_submit_cash_upated_at: number;

  @Prop({ type: String, default: null })
  customer_id: string

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Booking' }) // Add reference to Vehicle schema
  current_booking: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Booking' }) // Add reference to Vehicle schema
  upcoming_booking: string;

  @Prop({ default: 0 })
  ratings: number;

  @Prop({ default: null })
  socket_id: string;

  @Prop({ default: null })
  connection_id: string;

  @Prop({ default: false })
  currently_send_ride_request: boolean;

  @Prop({ default: [], type: Array })
  way_points: {
    lat: number;
    lng: number;
  }[];

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Booking' }) // Add reference to Vehicle schema
  currently_send_ride_request_id: string;

  @Prop({ default: null })
  currently_send_ride_request_generate_at: number;

  @Prop({ default: null })
  heading: string;

  @Prop({ default: false })
  set_up_profile: boolean;

  @Prop({ default: false })
  set_up_vehicle: boolean;

  @Prop({ default: false })
  set_up_documents: boolean;

  @Prop({ default: null })
  licence_front_image: string;

  @Prop({ default: null })
  licence_back_image: string;

  @Prop({ default: null })
  aadhaar_front_image: string;

  @Prop({ default: null })
  aadhaar_back_image: string;

  @Prop({ default: null })
  pan_front_image: string;

  @Prop({ default: null })
  pan_back_image: string;

  @Prop({ default: null })
  licence_expiry_date: number;

  @Prop({ default: null })
  block_reason: string;

  // @Prop({ default: null })
  // doc_expiry_type: string;


  @Prop({ type: [String], default: [] })
  doc_expiry_type: string[];

  @Prop({ default: 0 })
  volunteer_ride_count: number;

  @Prop({ default: 'Recruit' })
  level: string;

  @Prop({
    type: [
      {
        type_id: { type: mongoose.Schema.Types.ObjectId, ref: 'DocumentTypes' },
        front_image_id: { type: String, default: null },
        back_image_id: { type: String, default: null },
        expire_date: { type: Number, default: null },
        is_expired: { type: Boolean, default: false },
      },
    ],
    default: [],
  })
  documents: {
    type_id: string;
    front_image_id: string;
    back_image_id: string;
    expire_date: number;
    is_expired: boolean;
  }[];

  @Prop({ default: false })
  is_deleted: boolean;

  @Prop({ default: false })
  is_document_missing: boolean;

  @Prop({ default: null })
  timeZone: string;

  @Prop({ type: Number, default: moment().utc().valueOf() })
  created_at: number;

  @Prop({ type: Number, default: null })
  updated_at: number;

  @Prop({ default: PayoutType.COMMISSION, enum: PayoutType })
  payout_mode: PayoutType;

  @Prop({ default: PayoutType.COMMISSION, enum: PayoutType })
  selected_payout_mode: PayoutType;

  @Prop({ type: Boolean, default: false })
  go_to_enabled: boolean;

  @Prop({ type: String, default: null })
  go_to_destination_name: string;

  @Prop({ type: String, default: null })
  go_to_lat: string;

  @Prop({ type: String, default: null })
  go_to_long: string;

}

export type DriversDocment = HydratedDocument<Drivers>;
export const DriversModel = SchemaFactory.createForClass(Drivers);
