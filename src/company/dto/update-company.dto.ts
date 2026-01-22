import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { CreateCompanyDto } from './create-company.dto';
import { IsArray, IsEmail, IsEnum, IsNotEmpty, IsNumber, IsNumberString, IsObject, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateCompanyDto extends PartialType(CreateCompanyDto) { }

export class PhoneDto {
    @ApiProperty({ example: '+971' })
    @IsString()
    @IsNotEmpty()
    prefix: string;

    @ApiProperty({ example: '501234567' })
    @IsString()
    @IsNotEmpty()
    number: string;
}

export class AddCompanyRiderRequestDto {
    @ApiProperty({ type: String })
    @IsNotEmpty()
    @IsString()
    name: string;

    @ApiProperty({ type: String })
    @IsEmail()
    @IsNotEmpty()
    email: string;

    @ApiProperty({ type: PhoneDto })
    @IsObject()
    @IsNotEmpty()
    phone: PhoneDto;
}

export class CreateCompanyStaffDto {
    @ApiProperty({ type: String, example: 'John Doe' })
    @IsNotEmpty()
    @IsString()
    name: string;

    @ApiProperty({ type: String, example: 'johndoe@example.com' })
    @IsNotEmpty()
    @IsString()
    email: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    image: string;

    @ApiProperty()
    @IsNotEmpty()
    @IsArray()
    @Type(() => String)
    permissions: string[];
}

export class GetCompanyStaffQueryDto {
    @ApiProperty({ required: false })
    search?: string;

    @ApiProperty({ required: false, default: 1 })
    page?: number;

    @ApiProperty({ required: false, default: 10 })
    limit?: number;
}

export class UpdateCompanyStaffDto {
    @ApiProperty({ required: false })
    name?: string;

    @ApiProperty({ required: false })
    email?: string;

    @ApiProperty({ required: false })
    phone?: string;

    @ApiProperty({ required: false })
    image?: string;

    @ApiProperty({ required: false, type: [String] })
    permissions?: string[];
}

export class BlockUnblockStaffDto {
    @ApiProperty({ required: true })
    is_block: boolean;

    @ApiProperty({ required: false })
    block_reason?: string;
}

export class CreateCompanyClientDto {
    @ApiProperty() name: string;
    @ApiProperty() email: string;
    @ApiProperty() phone: string;
    @ApiProperty() country_code: string;
    @ApiProperty({ required: false }) contact_person?: string;
    @ApiProperty({ required: false }) image?: string;
}


export class UpdateClientStatusDto {
    @ApiProperty({ enum: ['ACTIVE', 'INACTIVE'] })
    status: 'ACTIVE' | 'INACTIVE';
}

export class ListCompanyRiderDto {

    @ApiPropertyOptional({ description: 'Search by name, phone, or email' })
    @IsOptional()
    @IsString()
    search?: string;

    @ApiPropertyOptional({ default: 1 })
    @IsOptional()
    @IsNumber()
    page?: number = 1;

    @ApiPropertyOptional({ default: 10 })
    @IsOptional()
    @IsNumber()
    limit?: number = 10;
}

export class CreateCompanyRiderDto {
    @ApiProperty()
    name: string; // Customer ID

    @ApiProperty()
    country_code: string;

    @ApiProperty()
    phone: string;

    @ApiProperty()
    department: string;

    @ApiProperty()
    credit_limit_day: number;

    @ApiProperty()
    credit_limit_week: number;
}

export class UpdateCompanyRiderDto {
    @ApiProperty({ required: false })
    employee_id?: string;

    @ApiProperty({ required: false })
    department?: string;

    @ApiProperty({ required: false })
    credit_limit_day?: number;

    @ApiProperty({ required: false })
    credit_limit_week?: number;
}

export class BlockUnblockRiderDto {
    @ApiProperty()
    is_active: boolean;

    @ApiProperty({ required: false })
    reason?: string;
}

export class ListCompanyBookingDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsNumberString()
    page?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsNumberString()
    company_id?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsNumberString()
    limit?: string;

    @ApiProperty({ required: false })
    rider?: string;

    @ApiProperty({ required: false })
    client?: string;

    @ApiProperty({ required: false })
    status?: string;

    @ApiProperty({ required: false })
    search?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsEnum(['day', 'week', 'month'])
    filter?: 'day' | 'week' | 'month';
}

export class ListCompanyDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsNumberString()
    page?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsNumberString()
    limit?: string;

    @ApiProperty({ required: false })
    search?: string;

    @ApiProperty({ required: false })
    status?: string;
}

export class DashboardCardDto {
    @IsOptional()
    @IsEnum(['day', 'week', 'month'])
    duration?: 'day' | 'week' | 'month';
}






