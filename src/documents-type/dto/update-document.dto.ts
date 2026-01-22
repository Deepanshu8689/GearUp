import {
  IsEnum,
  IsMongoId,
  IsOptional,
  ValidateNested,
} from '@nestjs/class-validator';
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';

import {
  DocumentResource,
  DocumentSidesRequired,
  DocumentStatus,
} from '../schema/document-type.schema';

export class UpdateDocumentDto {
  @ApiProperty({ type: String, example: '' })
  @IsMongoId()
  @IsOptional()
  _id?: DocumentStatus;

  @ApiProperty({ enum: DocumentStatus, required: false })
  @IsEnum(DocumentStatus)
  @IsOptional()
  status?: DocumentStatus;

  @ApiProperty({ enum: DocumentResource, required: false })
  @IsEnum(DocumentResource)
  @IsOptional()
  resource?: DocumentResource;

  @ApiProperty({ required: false })
  @IsOptional()
  name?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  description?: string;

  @ApiProperty({
    enum: DocumentSidesRequired,
    required: false,
    default: DocumentSidesRequired.FRONTSIDE,
  })
  @IsEnum(DocumentSidesRequired)
  @IsOptional()
  sides_required?: DocumentSidesRequired;
}

export class AddUpdateDocumentDto {
  @ApiProperty({ type: [UpdateDocumentDto] })
  @ValidateNested()
  @Type(() => UpdateDocumentDto)
  type_array: UpdateDocumentDto[];
}