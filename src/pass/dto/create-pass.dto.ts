import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreatePassDto {

    @ApiProperty()
    name: string;

    @ApiProperty()
    category: string;

    @ApiProperty()
    vehicleType: string;

    @ApiProperty()
    price: number;

    @ApiProperty()
    description?: string;

}

export class PaginationAdminListDto {

  @ApiProperty({ default: 'daily' })
  category : string;

  @ApiProperty({ default: 1 })
  page: number;

  @ApiProperty({ default: 10 })
  limit: number;
    
}

export class PaginationDto {

  @ApiProperty({ default: 1 })
  page: number;

  @ApiProperty({ default: 10 })
  limit: number;
    
}

export class PurchasePassDto { 

  @ApiProperty({example : "68c024fd672003e4585a53de"})
  passId: string;

}

export class CheckPassDto { 

  @ApiProperty({example : "68c024fd672003e4585a53de"})
  vehicle_id: string;

  @ApiPropertyOptional({ example: 12222222 })
  time: number;

}