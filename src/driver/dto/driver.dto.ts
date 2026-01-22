import { IsArray, IsBoolean, IsDateString, IsNumber, IsOptional, ValidateNested } from "@nestjs/class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { ServiceType } from "src/vehicle/schema/vehicle.schema";

export class UpdateLocationDto {
    @ApiProperty()
    latitude: string

    @ApiProperty()
    longitude: string

    @ApiProperty()
    heading: string

    @ApiProperty()
    token: string

}
export class near_rides_dto {
    @ApiProperty()
    latitude: string

    @ApiProperty()
    longitude: string


}

export class SetDocExpiryDateDto {
    @ApiProperty()
    document_id: string

    @ApiProperty()
    expire_date: number
}

export class DocumentDto {
    @ApiProperty()

    type_id: string;

    @ApiProperty()
    @IsOptional()
    front_image_id: string;

    @ApiProperty()
    @IsOptional()
    back_image_id?: string;

    @ApiProperty()
    @IsOptional()
    @IsDateString()
    expire_date?: number;

    @ApiProperty()
    @IsBoolean()
    is_expired: boolean;
}

export class UpdateLicenceDto {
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
    license_number: string;

    @ApiProperty()
    pan_number: string;

    @ApiProperty()
    aadhaar_number: string;
}

export class driver_location_dto {
    @ApiProperty()
    id: string

}

export class RefferalsDriverListingDto {

    @ApiProperty()
    page: number

    @ApiProperty()
    limit: number

    @ApiPropertyOptional()
    search?: string

}

export class AvailablilityCheckDto {
    @ApiProperty()
    pick_up_lat: string;

    @ApiProperty()
    pick_up_long: string;

    @ApiProperty()
    drop_lat: string;

    @ApiProperty()
    drop_long: string;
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

    @ApiProperty()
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

}

export class DocumentDetailDto {

    @ApiProperty()
    vehicle_detail_id: string

    @ApiProperty()
    licence_front_image: string

    @ApiProperty()
    licence_back_image: string

    @ApiProperty()
    vehicle_insurance_image: string

    @ApiProperty()
    vehicle_registration_image: string

}

export class licence_update {


    @ApiProperty()
    licence_front_image: string

    @ApiProperty()
    licence_back_image: string



}


export class DriverStatusDto {
    @ApiProperty()
    status: string
}
export class findDriverDto {

    @ApiProperty({
        default: 'active',
        enum: ['active', 'in-active', 'block', 'deleted']
    })
    status: 'active' | 'in-active' | 'block' | 'deleted' = 'deleted';

    @ApiPropertyOptional()
    search?: string;

    @ApiProperty()
    page: number

    @ApiProperty()
    limit: number
}
export class findDriverRequestDto {

    @ApiProperty({
        default: 'pending',
        enum: ['pending', 'reject']
    })
    status: 'pending' | 'reject' = 'reject';

    @ApiPropertyOptional()
    search?: string;

    @ApiProperty()
    page: number

    @ApiProperty()
    limit: number
}

export class DocUpdateDto {

    @ApiPropertyOptional()
    search?: string;

    @ApiProperty()
    page: number

    @ApiProperty()
    limit: number
}
export class UpdateDriverRequestDto {

    @ApiProperty()
    id: string;

    @ApiProperty({
        default: 'accept',
        enum: ['accept', 'decline']
    })
    status: 'accept' | 'decline' = 'accept';

    @ApiPropertyOptional()
    reason: string
}


export class UpdateDriverStatusDto {

    @ApiProperty()
    id: string

    @ApiProperty({
        default: 'deactive',
        enum: ['active', 'deactive']
    })
    status: 'active' | 'deactive' = 'active';

    @ApiPropertyOptional()
    reason: string

}

export class UpdateDriverBlockStatusDto {

    @ApiProperty()
    id: string

    @ApiProperty({
        default: 'block',
        enum: ['block', 'unblock']
    })
    status: 'block' | 'unblock' = 'block';

    @ApiPropertyOptional()
    reason: string

}


export class SetExpiryDateDto {
    @ApiProperty()
    vehicle_detail_id: string

    @ApiProperty()
    licence_expiry_date: number

    @ApiProperty()
    insurance_expiry_date: number

    @ApiProperty()
    registration_expiry_date: number
}

export class driverVehicleListingDto {
    @ApiProperty()
    page: number

    @ApiProperty()
    limit: number
}

export class EditCommission {
    @ApiProperty()
    id: string
    @ApiProperty()
    commission: number
}

export class searchDriver {
    @ApiPropertyOptional()
    search?: string;
}



export class GetPaginationDto {
    @Transform(({ value }) => parseInt(value))
    @ApiProperty({ required: false })
    @IsNumber()
    @IsOptional()
    pagination: number;

    @Transform(({ value }) => parseInt(value))
    @ApiProperty({ required: false })
    @IsNumber()
    @IsOptional()
    limit: number;
}

export class ReviewDto {
    @Transform(({ value }) => parseInt(value))
    @ApiProperty({ required: false })
    @IsNumber()
    @IsOptional()
    page: number;

    @Transform(({ value }) => parseInt(value))
    @ApiProperty({ required: false })
    @IsNumber()
    @IsOptional()
    limit: number;
}

export class SetDriverServicePrefrenceDto {

    @ApiProperty({
        default: 'fleet',
        enum: [ServiceType.Ride, ServiceType.Hourly, ServiceType.Intercity, ServiceType.Parcel]
    })
    service_prefrence: ServiceType[];

    @ApiProperty({
        default: []
    })
    alternate_vehicle_types: string[];

}

export class SetAlternateVehicleOptionsDto {

    @ApiProperty({
        default: [],
        type: [String]
    })
    vehicle_ids: string[];

}