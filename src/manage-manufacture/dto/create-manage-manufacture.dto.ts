import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateManufactureDto {

    @ApiProperty({
        example: 'car',
        description: 'Vehicle type (car, bike, truck etc.)',
    })
    @IsString()
    @IsNotEmpty()
    vehicle_type: string;

    // @ApiProperty({
    //     example: 'Toyota',
    //     description: 'Manufacture name',
    // })
    // @IsString()
    // @IsNotEmpty()
    // name: string;

    @ApiProperty({
        example: ['Toyota', 'Honda', 'Hyundai'],
        description: 'Manufacture names',
        type: [String],
    })
    @IsArray()
    @ArrayNotEmpty()
    @IsString({ each: true })
    name: string[];

    // @ApiPropertyOptional({
    //     example: 'TYT',
    //     description: 'Quick fill / short code',
    // })
    // @IsString()
    // @IsOptional()
    // quick_fill?: string;
}

export class UpdateManufactureDto {

    @ApiPropertyOptional({
        example: 'Honda',
        description: 'Manufacture name',
    })
    @IsString()
    @IsOptional()
    name?: string;

    @ApiPropertyOptional({
        example: 'HND',
        description: 'Quick fill / short code',
    })
    @IsString()
    @IsOptional()
    quick_fill?: string;
}

export class ListManufactureDto {

    @ApiPropertyOptional({ example: 1 })
    @Type(() => Number)
    @IsNumber()
    @Min(1)
    @IsOptional()
    page?: number = 1;

    @ApiPropertyOptional({ example: 10 })
    @Type(() => Number)
    @IsNumber()
    @Min(1)
    @IsOptional()
    limit?: number = 10;

    @ApiPropertyOptional({
        example: 'car',
        description: 'Filter by vehicle type',
    })
    @IsString()
    @IsOptional()
    vehicle_type?: string;
}
