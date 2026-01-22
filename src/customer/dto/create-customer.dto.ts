import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsOptional, IsString, ValidateNested } from 'class-validator';

// export class CreateCustomerDto {
//   @ApiProperty()
//   country_code: string;

//   @ApiProperty()
//   phone: string;

//   @ApiProperty({ default: null })
//   timeZone: string;

//   @ApiProperty({ default: 'customer', enum: ['customer', 'driver', 'company'] })
//   type: 'customer' | 'company' | 'driver' = 'customer';
// }

export class CreateCustomerDtoNew {
  @ApiProperty()
  @IsString()
  country_code: string;

  @ApiProperty()
  @IsString()
  phone: string;

  @ApiProperty({ default: null })
  @IsOptional()
  timeZone: string;

  @ApiProperty({ default: 'customer', enum: ['customer', 'driver', 'company', 'agent'] })
  @IsEnum(['customer', 'driver', 'company', 'agent'])
  type: string;
}

export class VerifyPhone {
  @ApiProperty()
  otp: string;

  @ApiProperty()
  fcm_token: string;

  @ApiProperty()
  device_type: string;
}


export class DocumentDto {
  @ApiProperty()
  type_id: string;

  @ApiProperty()
  front_image_id: string;

  @ApiProperty()
  back_image_id: string;

  @ApiProperty()
  expire_date: number;

  @ApiProperty()
  is_expired: boolean;
}

export class editProfileDto {
  @ApiProperty()
  name: string;

  @ApiProperty()
  email: string;

  @ApiProperty()
  image: string;

  @ApiProperty()
  gender: string;

  @ApiProperty()
  country_code: string;

  @ApiProperty()
  phone: string;

  @ApiProperty()
  currency: string;

  @ApiProperty()
  aadhaar_number: string;

  @ApiProperty()
  pan_number: string;

  @ApiProperty()
  license_number: string;

  @ApiProperty()
  sos_contact: string;

  @ApiProperty()
  language: string;

  @ApiProperty()
  licence_expiry_date: number;

  @ApiProperty()
  licence_front_image: string;

  @ApiProperty()
  licence_back_image: string;

  @ApiProperty()
  aadhaar_front_image: string;

  @ApiProperty()
  aadhaar_back_image: string;

  @ApiProperty()
  pan_front_image: string;

  @ApiProperty()
  pan_back_image: string;

  @ApiProperty()
  applied_referral_code: string;

  @ApiPropertyOptional()
  address: string;

  @ApiProperty({ type: () => [DocumentDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DocumentDto)
  @IsOptional()
  documents?: DocumentDto[];

  @ApiPropertyOptional()
  contact_person: string;
}

export class VerifyEmailDto {
  @ApiProperty()
  otp: string;
}
export class editProfileReferCodeDto {
  @ApiProperty()
  referral_code: string
}

export class GuestLoginDto {
  @ApiProperty()
  email: string;
}
export class CustomerAddressDto {
  @ApiProperty()
  name: string;

  @ApiProperty()
  lat: string;

  @ApiProperty()
  long: string;

  @ApiProperty({ default: 'home', enum: ['home', 'work'] })
  type: 'home' | 'work' = 'home';

  @ApiProperty()
  country: string;

  @ApiProperty()
  state: string;

  @ApiProperty()
  city: string;

}
export class SocialLoginDto {
  @ApiProperty()
  token: string;

  @ApiProperty({ default: 'customer', enum: ['customer', 'driver'] })
  type: 'customer' | 'driver' = 'customer';

  @ApiProperty()
  social_type: string;

  @ApiProperty()
  fcm_token: string;

  @ApiProperty()
  device_type: string;

  @ApiProperty({ default: null })
  timeZone: string;
}

export class findCustomerDto {

  @ApiProperty({
    default: 'active',
    enum: ['active', 'block', 'deleted']
  })
  status: 'active' | 'block' | 'deleted' = 'deleted';


  @ApiPropertyOptional()
  search?: string;

  @ApiProperty({ default: 1 })
  page: number;

  @ApiProperty({ default: 10 })
  limit: number;
}

export class RefferalsCustomerListingDto {
  @ApiProperty({ default: 1 })
  page: number;

  @ApiProperty({ default: 10 })
  limit: number;

  @ApiPropertyOptional()
  search?: string;

}

export class UpdateCustomerStatustDto {
  @ApiProperty()
  id: string;

  @ApiProperty({
    default: 'deactive',
    enum: ['active', 'deactive'],
  })
  status: 'active' | 'deactive' = 'active';

  @ApiPropertyOptional()
  reason: string;
}

export class BlockCustomerDto {
  @ApiProperty()
  id: string;

  @ApiProperty({
    default: 'block',
    enum: ['block', 'unblock'],
  })
  status: 'block' | 'unblock' = 'block';

  @ApiPropertyOptional()
  reason: string;
}

export class becomeDriverDto {
  @ApiProperty()
  country_code: string;

  @ApiProperty()
  phone: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  email: string;

  @ApiProperty()
  licence_front_image: string;

  @ApiProperty()
  licence_back_image: string;

  @ApiProperty()
  licence_expiry_date: number;

  @ApiProperty()
  aadhaar_number: string;

  @ApiProperty()
  pan_number: string;

  @ApiProperty()
  license_number: string;

  @ApiProperty()
  image: string;

  @ApiProperty()
  aadhaar_front_image: string;

  @ApiProperty()
  aadhaar_back_image: string;

  @ApiProperty()
  pan_front_image: string;

  @ApiProperty()
  pan_back_image: string;

  @ApiProperty()
  timeZone: string;
}
