import { ApiProperty } from "@nestjs/swagger";
import { IsOptional, IsString } from "class-validator";

export class editProfileDto {
    @ApiProperty()
    name: string;

    @ApiProperty()
    email: string;

    @ApiProperty()
    image: string

    @ApiProperty()
    country_code: string;

    @ApiProperty()
    phone: string;

    @ApiProperty()
    currency: string;

    @ApiProperty()
    type: string;

    @ApiProperty()
    language: string;
}

export class GetAgentListDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    status?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    search?: string;

    @ApiProperty({ required: false, default: 1 })
    @IsOptional()
    page?: number;

    @ApiProperty({ required: false, default: 10 })
    @IsOptional()
    limit?: number;
}