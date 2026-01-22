import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsNumberString, IsOptional } from "class-validator";
import { requestStatus } from "src/booking/dto/booking.dto";
import { BookingType, RequestType, RequestedBy } from "src/booking/schema/booking.schema";

class Stop {
    @ApiProperty()
    name: string;

    @ApiProperty()
    lat: string;

    @ApiProperty()
    long: string;
}


export class BookingDto {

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

    @ApiProperty()
    vehicle_id: string;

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

    @ApiProperty()
    agent_customer_id: string;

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

    @ApiProperty()
    customer_phone: string;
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

    @ApiProperty()
    vehicle_id: string;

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

    @ApiProperty()
    agent_customer_id: string;

    @ApiProperty()
    customer_phone: string;

}

export class ListAgentBookingDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsNumberString()
    page?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsNumberString()
    limit?: string;

    @ApiProperty({ required: false })
    status?: string;

    @ApiProperty({ required: false })
    duration?: string;

    @ApiProperty({ required: false })
    agent_id?: string;
}