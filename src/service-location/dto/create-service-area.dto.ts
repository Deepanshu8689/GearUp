import { IsArray } from "@nestjs/class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsNumber, IsOptional, IsString, ValidateNested } from "class-validator";

export class CityDTO {

    @ApiProperty()
    @IsString()
    _id: string;

    @ApiProperty()
    @IsString()
    cityCode: string;

    @ApiProperty()
    @IsString()
    cityName: string;

    @ApiProperty()
    @IsOptional()
    @IsString()
    lat: string;

    @ApiProperty()
    @IsOptional()
    @IsString()
    lng: string;
}

export class StateDTO {

    @ApiProperty()
    @IsString()
    _id: string;

    @ApiProperty()
    @IsString()
    stateCode: string;

    @ApiProperty()
    @IsString()
    stateName: string;

    @ApiProperty()
    @IsOptional()
    @IsString()
    lat: string;

    @ApiProperty()
    @IsOptional()
    @IsString()
    lng: string;

    @ApiProperty({ type: [CityDTO] })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CityDTO)
    cities: CityDTO[];
}

export class CountryDTO {

    @ApiProperty()
    @IsString()
    _id: string;

    @ApiProperty()
    @IsString()
    code: string;

    @ApiProperty()
    @IsString()
    name: string;

    @ApiProperty()
    @IsOptional()
    @IsString()
    lat: string;

    @ApiProperty()
    @IsOptional()
    @IsString()
    lng: string;
}

export class CreateServiceAreaDto {

    @ApiProperty({ type: CountryDTO })
    @Type(() => CountryDTO)
    country: CountryDTO;

    @ApiProperty({ type: [StateDTO] })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => StateDTO)
    states: StateDTO[];

    @ApiProperty()
    name: string;

    @ApiProperty()
    location: any;

    @ApiProperty()
    type : string;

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

    @IsOptional()
    @IsString()
    status: string;

}
