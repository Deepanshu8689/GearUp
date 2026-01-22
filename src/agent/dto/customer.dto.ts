import { ApiProperty } from "@nestjs/swagger";

export class CreateCustomerDto {
    @ApiProperty()
    name: string;

    @ApiProperty()
    phone_number: string;

    @ApiProperty()
    country_code: string;

    @ApiProperty()
    email: string;
}

export class GetCustomerQueryDto {
    @ApiProperty({ required: false })
    search?: string;

    @ApiProperty({ required: false, default: 1 })
    page?: number;

    @ApiProperty({ required: false, default: 10 })
    limit?: number;
}