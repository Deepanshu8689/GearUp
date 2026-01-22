import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BookingFor, BookingType, RequestType } from '../schema/booking.schema';
import { IsBoolean, IsEnum, IsMongoId, IsNotEmpty, IsNumber, IsOptional } from 'class-validator';
class Stop {
  @ApiProperty()
  name: string;

  @ApiProperty()
  lat: string;

  @ApiProperty()
  long: string;
}
export enum Status {
  Drivers = 'drivers',
  AvailableNow = 'available_now'
}

export enum requestStatus {
  Ride = 'ride',
  Parcel = 'parcel',
  intercity = 'intercity',
  hourly = 'hourly',
  Daily = 'daily'
}

export enum RequestedBy {
  Customer = 'customer',
  Driver = 'driver',
  Company = 'company',
  Agent = 'agent'
}


export class CreateBookingDto {

  @ApiPropertyOptional({ enum: BookingType, default: BookingType.Current })
  booking_type: string;

  @ApiProperty()
  pickup_address: string;

  @ApiProperty()
  drop_address: string;

  @ApiProperty()
  pick_up_lat: string;

  @ApiProperty()
  pick_up_long: string;

  @ApiProperty()
  drop_lat: string;

  @ApiProperty()
  drop_long: string;

  @ApiProperty({ type: [Stop] })
  stops: Stop[];

  @ApiPropertyOptional()
  vehicle_id: string;

  @ApiPropertyOptional()
  vehicle_type_group: string;

  @ApiProperty()
  payment_method: string;

  @ApiProperty()
  payment_method_id: string;

  @ApiProperty()
  coupon_id: string;

  @ApiProperty({ type: [String] })
  filter: string[];

  // @ApiProperty({ enum: requestStatus, default: requestStatus.Ride })
  // request_type: requestStatus;

  @ApiProperty({ enum: RequestType, default: RequestType.Ride })
  request_type: RequestType;

  @ApiProperty()
  sender_name: string;

  @ApiProperty()
  sender_country_code: string;

  @ApiProperty()
  sender_number: string;

  @ApiProperty()
  receiver_name: string;

  @ApiProperty()
  receiver_country_code: string;

  @ApiProperty()
  receiver_number: string;

  @ApiProperty()
  parcel_details: string;

  @ApiProperty()
  return_trip: boolean;

  @ApiProperty()
  night_stay: boolean;

  @ApiProperty()
  gender_prefrence: string;

  @ApiProperty({ enum: RequestedBy, default: RequestedBy.Customer })
  requested_by: RequestedBy;

  @ApiProperty()
  agent_id: string;

  @ApiPropertyOptional()
  guest_name: string;

  @ApiPropertyOptional()
  guest_phone: string;

  @ApiPropertyOptional()
  guest_country_code: string;

  @ApiPropertyOptional()
  is_airport_pickup: boolean;

  @ApiPropertyOptional()
  is_airport_drop: boolean;

  @ApiPropertyOptional()
  company_id: string;

  @ApiPropertyOptional()
  company_client_id?: string;

  @ApiProperty({ enum: BookingFor, default: BookingFor.Customer, required: true })
  @IsNotEmpty()
  @IsEnum(BookingFor)
  booking_for: string;

  @ApiProperty()
  tip: number;

  @ApiPropertyOptional()
  total_hours?: number;

}

export class ScheduleBookingDto {
  @ApiProperty()
  pickup_address: string;

  @ApiProperty()
  drop_address: string;

  @ApiProperty()
  pick_up_lat: string;

  @ApiProperty()
  pick_up_long: string;

  @ApiProperty()
  drop_lat: string;

  @ApiProperty()
  drop_long: string;

  @ApiProperty({ type: [Stop] })
  stops: Stop[];

  @ApiProperty()
  scheduled_date: number;

  @ApiProperty({ default: 'schedule' })
  booking_type: string;

  @ApiPropertyOptional()
  vehicle_id: string;

  @ApiPropertyOptional()
  vehicle_type_group: string;

  @ApiProperty()
  vehicle_name: string;

  @ApiProperty()
  base_fee: string;

  @ApiProperty()
  payment_method: string;

  @ApiProperty()
  coupon_id: string;

  @ApiProperty()
  request_type: requestStatus;

  @ApiProperty()
  night_stay: boolean;

  @ApiProperty()
  return_trip: boolean;

  @ApiProperty()
  gender_prefrence: string;

  @ApiProperty({ enum: RequestedBy, default: RequestedBy.Customer })
  requested_by: RequestedBy;

  @ApiProperty()
  agent_id: string;
  @ApiProperty({ enum: BookingFor, default: BookingFor.Customer, required: true })
  @IsNotEmpty()
  @IsEnum(BookingFor)
  booking_for: string;

  @ApiProperty()
  tip: number;

  @ApiPropertyOptional()
  total_hours?: number;

}

export class CreateBookingByDispatcherDto extends ScheduleBookingDto {
  @ApiProperty({ required: false })
  user_id?: string

  @ApiProperty({ required: false })
  name: string;

  @ApiProperty({ required: false })
  email: string;

  @ApiProperty({ required: false })
  country_code: string;

  @ApiProperty({ required: false })
  phone: string;

}

export class UpdateTipPaymentTypeDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  tip: number;

  @ApiProperty()
  payment_type: string;

  @ApiProperty()
  payment_method_id: string;
}

export class findBookingListDto {
  @ApiProperty()
  id: string;

}

export class getReceiptDto {

  @ApiProperty()
  _id: string;

}

export class CalculateVehiclePriceDto {

  @ApiProperty()
  pick_up_lat: string;

  @ApiProperty()
  pick_up_long: string;

  @ApiProperty()
  drop_lat: string;

  @ApiProperty()
  drop_long: string;

  @ApiProperty({ type: [Stop] })
  stops: Stop[];

  @ApiProperty({ type: [String] })
  filter: string[];

  @ApiProperty()
  request_type: requestStatus;

  @ApiProperty()
  night_stay: boolean;

  @ApiProperty()
  return_trip: boolean;

  @ApiProperty()
  gender_prefrence: string;

  @ApiProperty()
  total_hours: number;

  @ApiProperty()
  is_airport_pickup: boolean;

  @ApiProperty()
  is_airport_drop: boolean;

}

export class UpdateBookingDto {
  @ApiProperty({ type: [Stop] })
  stops: Stop[];
}

export class AddtipDto {
  @ApiProperty()
  tip_amount: number;
}
export enum BookingStatus {
  Current = 'current',
  Past = 'past',
}
export class BookingStatusDto {
  @ApiProperty({ required: false, enum: BookingStatus })
  status: string;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;
}



export class driverResponseDto {
  @ApiProperty()
  driverId: string;

  @ApiProperty()
  response: string;

  @ApiProperty()
  booking_id: string;
}

export class CancelBookingDto {
  @ApiPropertyOptional()
  cancelled_reason: string;
}
export class ConfirmStopsDto {
  @ApiProperty()
  status: string;

  @ApiProperty()
  stop_address: string;
}
export class AvailableCouponDto {
  @ApiProperty()
  amount: number;

  @ApiPropertyOptional()
  search?: string;
}
export class findBookingDto {
  @ApiProperty({
    default: 'accepted',
    enum: ['accepted', 'completed', 'cancelled', 'failed'],
  })
  status: 'accepted' | 'completed' | 'cancelled' | 'failed' = 'failed';

  @ApiPropertyOptional()
  search?: string;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;
}

export class RideStatus {
  @ApiProperty()
  booking_id: string;

  @ApiProperty()
  otp: number;

  @ApiProperty()
  parcel_img: string;

  @ApiProperty({
    default: 'reached_at_pickup',
    enum: [
      'reached_at_pickup',
      'start_ride',
      'reached_at_stop_1',
      'started_from_Stop_1',
      'reached_at_stop_2',
      'started_from_Stop_2',
      'ride_completed',
    ],
  })
  status:
    | 'reached_at_pickup'
    | 'start_ride'
    | 'reached_at_stop_1'
    | 'started_from_Stop_1'
    | 'reached_at_stop_2'
    | 'started_from_Stop_2'
    | 'ride_completed' = 'ride_completed';
}

export class RideCompletedDto {

  @ApiProperty()
  parcel_img: string;

}

export class AssignDriverDto {
  @ApiProperty({ required: true })
  driver_id: string
}

export class AssignFleetDto {
  @ApiProperty({ required: true })
  fleet_id: string
}

export enum DispatcherBookingStatus {
  upcoming = 'upcoming',
  ongoing = 'ongoing',
  completed = 'completed',
  AssignByMe = 'assign_by_me',
  AssignForBooking = 'assign_for_bookings',
}

export class DriverListOnDispatcherForAssignDto {
  // @ApiProperty({ enum: Status, default: Status.Drivers })
  // status: Status;

  @ApiProperty({ required: false })
  booking_id: string;

  @ApiProperty({ required: false, default: 1 })
  pagination: number;
  @ApiProperty({ required: false, default: 10 })
  limit: number;

  @ApiProperty({ required: false })
  search?: string;

}

export class DispatcherGetBookingsDto {
  @ApiProperty({ enum: DispatcherBookingStatus, default: DispatcherBookingStatus.upcoming })
  status: string

  @ApiProperty({ default: 1 })
  pagination: number

  @ApiProperty({ default: 10 })
  limit: number
}

export class DriverIdDto {
  @ApiProperty({ enum: Status, default: Status.Drivers })
  status: Status;
  @ApiProperty({ required: false })
  id: string;

  @ApiPropertyOptional()
  search: string;

  @ApiProperty({ default: 1 })
  pagination: number;

  @ApiProperty({ default: 10 })
  limit: number;
}

export class CalculatePricingOnAdminDto {

  @ApiProperty({ type: String, required: true, default: "689b2ef954f6141162c53b74" })
  @IsNotEmpty()
  @IsMongoId()
  vehicle_id: string;

  @ApiProperty({ type: Number, required: true, default: 10 })
  @IsNotEmpty()
  @IsNumber()
  distance_in_km: number;

  @ApiPropertyOptional({ type: Boolean, default: false })
  @IsOptional()
  @IsBoolean()
  apply_surcharge: boolean;
}
