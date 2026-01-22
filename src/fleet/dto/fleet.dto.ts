import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SignInDto {
  @ApiProperty()
  email: string;

  @ApiProperty()
  password: string;

  @ApiProperty()
  timeZone: string;
}

export class SignUpDto {

  @ApiProperty()
  email: string;

  @ApiProperty()
  password: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  timeZone: string;

  @ApiProperty()
  country_code: string;

  @ApiProperty()
  phone: string;

  @ApiProperty()
  image: string;

  @ApiProperty()
  location: string;

}

export class VerifyOtpDto {

  @ApiProperty()
  otp: string;

  @ApiProperty()
  type: string;

}

export class ForgotPasswordSendOtpDto {
  @ApiProperty()
  email: string;
}

export class ForgotPasswordVerifyOtpDto {
  @ApiProperty()
  email: string;

  @ApiProperty()
  otp: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  otp: string;
}

export class UpdateFleetStatusDto {

  @ApiProperty()
  status: string;

  @ApiProperty()
  reason: string;

  @ApiProperty()
  id: string;

}

export class AcceptOrRejectBookingDto {

  @ApiProperty()
  booking_id: string;

  @ApiProperty()
  status: string;

}

export class vehicleDetailDto {

  @ApiProperty()
  vehicle_id: string

  @ApiProperty()
  name: string

  @ApiProperty()
  model: string

  @ApiProperty()
  number: string

  @ApiProperty()
  color: string

  @ApiProperty()
  child_seat_availabilty: boolean

  @ApiProperty()
  wheel_chair_availabilty: boolean

  @ApiProperty()
  vehicle_insurance_image: string

  @ApiProperty()
  vehicle_registration_image: string

  @ApiProperty()
  vin: string

  @ApiPropertyOptional()
  vehicle_manufacture_id?: string

}

export class EditvehicleDetailDto {
  @ApiProperty()
  vehicle_detail_id: string

  @ApiProperty()
  vehicle_id: string

  @ApiProperty()
  name: string

  @ApiProperty()
  model: string

  @ApiProperty()
  number: string

  @ApiProperty()
  color: string

  @ApiProperty()
  child_seat_availabilty: boolean

  @ApiProperty()
  wheel_chair_availabilty: boolean

  @ApiProperty()
  vehicle_insurance_image: string

  @ApiProperty()
  vehicle_registration_image: string

  @ApiProperty()
  edit_items: string[]

  @ApiProperty()
  vehicle_manufacture_id?: string

}

export class UpdateServiceAreasDto {

  @ApiProperty()
  service_area: string[];

}

export class AddDriverDto {
  @ApiProperty()
  name: string

  @ApiProperty()
  email: string

  @ApiProperty()
  phone: string

  @ApiProperty()
  country_code: string

  @ApiProperty()
  license_number: string

  @ApiProperty()
  licence_front_image: string

  @ApiProperty()
  licence_back_image: string

  @ApiProperty()
  licence_expiry_date: string

  @ApiProperty()
  aadhaar_number: string

  @ApiProperty()
  aadhaar_front_image: string

  @ApiProperty()
  aadhaar_back_image: string

  @ApiProperty()
  pan_number: string

  @ApiProperty()
  pan_front_image: string

  @ApiProperty()
  pan_back_image: string

  @ApiProperty()
  image: string

  @ApiProperty()
  vehicle_id: string

  @ApiProperty()
  gender: string

}

export class EditEmailPhoneDto {

  @ApiProperty()
  value: string;

  @ApiProperty()
  type: string;

  @ApiProperty()
  country_code: string;

}