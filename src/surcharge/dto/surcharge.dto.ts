import { ApiProperty } from '@nestjs/swagger';
import { surchargeType, WEEKDAYS } from "../schema/surcharge-dates.schema";
import { IsArray, IsEnum, IsOptional, IsString, ValidateNested } from '@nestjs/class-validator';

export class SlotDto {
  @ApiProperty({})
  @IsString()
  start_time: number;

  @ApiProperty({})
  @IsString()
  end_time: number;
}

export class DayAvailabilityDto {
  @ApiProperty({})
  @IsString()
  day: string;

  @ApiProperty({ type: [SlotDto] })
  time_slots: SlotDto[];
}

export class AddSurchargeDateDto {
  @ApiProperty({ enum: surchargeType })
  @IsEnum(surchargeType)
  type: string;

  @ApiProperty({ type: [DayAvailabilityDto] })
  @IsOptional()
  availibility_by_day?: DayAvailabilityDto;


  @ApiProperty()
  vehicle_id: string;

  @ApiProperty()
  no_of_driver: number;

  @ApiProperty()
  date: number;

  @ApiProperty()
  start_time: string;

  @ApiProperty()
  end_time: string;
}


export class PaginationDto {

  @ApiProperty({ default: 1 })
  page: number;

  @ApiProperty({})
  status: string;

  @ApiProperty({ default: 10 })
  limit: number;

}