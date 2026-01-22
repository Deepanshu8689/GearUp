import { ApiProperty } from "@nestjs/swagger";
import { IsNumber, IsOptional, IsString } from "class-validator";

export class CreateServiceAreaDto {

    @ApiProperty()
    name: string;

    @ApiProperty()
    pointAddress: string;

    @ApiProperty()
    location: {
        name: string,
        type: "Point",
        coordinates: number[]
    };

    @ApiProperty()
    serviceRadius: number;

    @ApiProperty()
    surcharge: number;

}

export class PaginationDto {

    @IsOptional()
    @IsNumber()
    page: number;

    @IsNumber()
    @IsOptional()
    limit: number;

    @IsOptional()
    @IsString()
    search: string;

}
