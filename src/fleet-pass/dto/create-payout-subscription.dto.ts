import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateSubscriptionDto {

  @ApiProperty()
  price: number;

  @ApiPropertyOptional()
  limit: number;

  @ApiProperty()
  type: string;

  @ApiProperty()
  category: string;

}

export class PaginationAdminListDto {

  @ApiProperty({ default: 'daily' })
  category: string;

  @ApiProperty({ default: 1 })
  page: number;

  @ApiProperty({ default: 10 })
  limit: number;

}

export class PaginationDto {

  @ApiProperty({ default: 1 })
  page: number;

  @ApiProperty({ default: 'daily' })
  category: string;

  @ApiProperty({ default: 10 })
  limit: number;

  @ApiProperty()
  type: string;

  @ApiPropertyOptional()
  status?: string;

  @ApiPropertyOptional()
  search?: string;

}

export class PurchaseSubscriptionDto {

  @ApiProperty({ example: "68c024fd672003e4585a53de" })
  subscriptionId: string;

}