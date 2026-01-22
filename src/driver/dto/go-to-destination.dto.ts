import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class EnableGoToDto {
    @ApiPropertyOptional({ example: '28.6139' })
    @IsOptional()
    lat?: string;

    @ApiPropertyOptional({ example: '77.2090' })
    @IsOptional()
    long?: string;

    @ApiPropertyOptional({ example: 'Home' })
    @IsOptional()
    destination_name?: string;

    @ApiProperty()
    status: string;
}
