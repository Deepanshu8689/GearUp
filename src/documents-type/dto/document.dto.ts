import { IsEnum, IsNumber, IsOptional, IsString } from "@nestjs/class-validator";
import { ApiProperty, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { DocumentResource, DocumentSidesRequired } from "../schema/document-type.schema";


export class DocumentDto {
  @ApiProperty({ enum: DocumentResource })
  @IsEnum(DocumentResource)
  resource: DocumentResource;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ enum: DocumentSidesRequired, default: DocumentSidesRequired.FRONTSIDE })
  @IsEnum(DocumentSidesRequired)
  sides_required: DocumentSidesRequired;

}

export class GetPaginationDto {
  @Transform(({ value }) => parseInt(value))
  @ApiProperty({ required: false })
  @IsNumber()
  @IsOptional()
  pagination: number;

  @Transform(({ value }) => parseInt(value))
  @ApiProperty({ required: false })
  @IsNumber()
  @IsOptional()
  limit: number;  
}

