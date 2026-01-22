import { IsNotEmpty, IsString } from "@nestjs/class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsArray, IsMongoId, IsOptional } from "class-validator";



export class addVehicleDto {
    @ApiProperty()
    vehicle_id: string

    @ApiProperty()
    commission_percentage: number

    @ApiProperty()
    base_fare: number

    @ApiProperty()
    vehicle_range: Number;

    @ApiProperty()
    base_fee_two_km: Number;

    @ApiProperty()
    base_fee_three_km: Number;

    @ApiProperty()
    base_fee_five_km: Number;

    @ApiProperty()
    base_fee_eight_km: Number;

    @ApiProperty()
    base_fee_twelve_km: Number;

    @ApiProperty()
    base_fee_upto_twelve_km: Number;

    @ApiProperty()
    distance_price: number

    @ApiProperty()
    surcharge_price: number

    @ApiProperty()
    stop_charges: number

    @ApiProperty()
    gst_percentage: number;

    @ApiProperty()
    parcel_details: {
        image: string;
        description: string;
    }[];

    @ApiProperty()
    vehicle_type: string;

    @ApiProperty()
    vehicle_image: string;

    @ApiProperty()
    map_icon: string;

    @ApiProperty()
    base_km: string;

    @ApiProperty()
    ac_extra_per_km: number;

    @ApiProperty()
    ac_availability: string;

    @ApiProperty()
    alternate_vehicle_types: string[];

    @ApiProperty()
    bundle_vehicle_ids: string[];

    @ApiProperty()
    service_area: {
        service_area_id: string;
        commission_percentage: number;
        base_fare: number;
        distance_price: number;
        base_fee_two_km: number,
        base_fee_three_km: Number,
        base_fee_five_km: Number,
        base_fee_eight_km: Number,
        base_fee_twelve_km: Number,
        base_fee_upto_twelve_km: Number,
        surcharge_price: number;
        stop_charges: number;
        gst_percentage: number;
        app_commission_value: number;
        app_commission_unit: string;
        city_fees: number;
        insurance_fees: number;
        airport_drop_charges: number;
        airport_pickup_charges: number;
        base_km: number;
    }[]

}

export class findVehicleDto {
    @ApiPropertyOptional()
    search?: string;

    @ApiPropertyOptional({ enum: ['bundle', 'simple'] })
    type?: string;

    @ApiProperty()
    page: number

    @ApiProperty()
    limit: number
}

export class AddVehicleDto {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    vehicle_type: string;

    @ApiProperty({ required: false })
    @IsString()
    image?: string;
}


export class AddBundleDto {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    vehicle_type: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    image?: string;

    @ApiProperty({ type: [String] })
    @IsArray()
    @IsMongoId({ each: true })
    bundle_vehicle_ids: string[];

    @ApiPropertyOptional()
    @IsOptional()
    commission_percentage?: number;

    @ApiPropertyOptional()
    @IsOptional()
    base_fare?: number;

    @ApiPropertyOptional()
    @IsOptional()
    distance_price?: number;

    @ApiPropertyOptional()
    @IsOptional()
    surcharge_price?: number;

    @ApiPropertyOptional()
    @IsOptional()
    stop_charges?: number;

    @ApiPropertyOptional()
    @IsOptional()
    gst_percentage?: number;

    @ApiPropertyOptional()
    @IsOptional()
    base_km?: string;

    @ApiPropertyOptional()
    @IsOptional()
    ac_extra_per_km?: number;

    @ApiPropertyOptional()
    @IsOptional()
    service_area?: {
        service_area_id: string;
        commission_percentage: number;
        base_fare: number;
        distance_price: number;
        surcharge_price: number;
        stop_charges: number;
        gst_percentage: number;
        app_commission_value: number;
        app_commission_unit: string;
        city_fees: number;
        insurance_fees: number;
        airport_drop_charges: number;
        airport_pickup_charges: number;
        base_km: number;
    }[]
}


export class UpdateBundleDto {
    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    vehicle_type?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    image?: string;

    @ApiPropertyOptional({ type: [String] })
    @IsOptional()
    @IsArray()
    @IsMongoId({ each: true })
    bundle_vehicle_ids?: string[];

    @ApiPropertyOptional()
    @IsOptional()
    commission_percentage?: number;

    @ApiPropertyOptional()
    @IsOptional()
    base_fare?: number;

    @ApiPropertyOptional()
    @IsOptional()
    distance_price?: number;

    @ApiPropertyOptional()
    @IsOptional()
    surcharge_price?: number;

    @ApiPropertyOptional()
    @IsOptional()
    stop_charges?: number;

    @ApiPropertyOptional()
    @IsOptional()
    gst_percentage?: number;

    @ApiPropertyOptional()
    @IsOptional()
    base_km?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    ac_availability?: string;

    @ApiPropertyOptional()
    @IsOptional()
    ac_extra_per_km?: number;
}

export class UpdateVehicleSequenceDto {
    @ApiProperty()
    @IsNotEmpty()
    @IsMongoId()
    vehicle_id: string;

    @ApiProperty()
    @IsNotEmpty()
    sequence: number;
}