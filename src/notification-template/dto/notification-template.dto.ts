import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class NotificationTranslationDto {
  @ApiProperty({
    example: 'Driver SOS Alert!',
    description: 'Notification title',
  })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({
    example:
      'Driver {{driver_name}} has triggered a SOS alert. Please reach to the driver at {{driver_location}} as soon as possible.',
    description: 'Notification body',
  })
  @IsString()
  @IsNotEmpty()
  body: string;
}

export class CreateNotificationTemplateDto {
  @ApiProperty({
    example: 'DRIVER_SOS_ALERT',
    description: 'Unique notification key',
  })
  @IsString()
  @IsNotEmpty()
  key: string;

  @ApiProperty({
    description: 'English translation (required)',
    type: NotificationTranslationDto,
  })
  @ValidateNested()
  @Type(() => NotificationTranslationDto)
  english: NotificationTranslationDto;

  @ApiPropertyOptional({
    description: 'Hindi translation (auto-generated if missing)',
    type: NotificationTranslationDto,
  })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationDto)
  hindi?: NotificationTranslationDto;

  @ApiPropertyOptional({
    description: 'Kannada translation (auto-generated if missing)',
    type: NotificationTranslationDto,
  })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationDto)
  kannada?: NotificationTranslationDto;


  @ApiPropertyOptional({
    description: 'Tamil translation (auto-generated if missing)',
    type: NotificationTranslationDto,
  })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationDto)
  tamil?: NotificationTranslationDto;

  @ApiPropertyOptional({
    description: 'Telugu translation (auto-generated if missing)',
    type: NotificationTranslationDto,
  })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationDto)
  telugu?: NotificationTranslationDto;

  @ApiPropertyOptional({
    description: 'Marathi translation (auto-generated if missing)',
    type: NotificationTranslationDto,
  })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationDto)
  marathi?: NotificationTranslationDto;

  @ApiPropertyOptional({
    description: 'Odia translation (auto-generated if missing)',
    type: NotificationTranslationDto,
  })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationDto)
  odia?: NotificationTranslationDto;


  @ApiPropertyOptional({
    description: 'Bengali translation (auto-generated if missing)',
    type: NotificationTranslationDto,
  })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationDto)
  bengali?: NotificationTranslationDto;

  @ApiPropertyOptional({
    description: 'Malayalam translation (auto-generated if missing)',
    type: NotificationTranslationDto,
  })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationDto)
  malayalam?: NotificationTranslationDto;


  @ApiPropertyOptional({
    description: 'Gujarati translation (auto-generated if missing)',
    type: NotificationTranslationDto,
  })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationDto)
  gujarati?: NotificationTranslationDto;

  @ApiPropertyOptional({
    description: 'French translation (auto-generated if missing)',
    type: NotificationTranslationDto,
  })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationDto)
  french?: NotificationTranslationDto;

  @ApiPropertyOptional({
    description: 'Spanish translation (auto-generated if missing)',
    type: NotificationTranslationDto,
  })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationDto)
  spanish?: NotificationTranslationDto;

  @ApiPropertyOptional({
    example: ['driver_name', 'driver_location'],
    description: 'Template variables used in title/body',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  variables?: string[];
}

// export class UpdateNotificationTemplateDto {
//   @ApiPropertyOptional({
//     description: 'Update English translation',
//     type: NotificationTranslationDto,
//   })
//   @ValidateNested()
//   @IsOptional()
//   @Type(() => NotificationTranslationDto)
//   english?: NotificationTranslationDto;

//   @ApiPropertyOptional({
//     description: 'Update Hindi translation',
//     type: NotificationTranslationDto,
//   })
//   @ValidateNested()
//   @IsOptional()
//   @Type(() => NotificationTranslationDto)
//   hindi?: NotificationTranslationDto;

//   @ApiPropertyOptional({
//     description: 'Update French translation',
//     type: NotificationTranslationDto,
//   })
//   @ValidateNested()
//   @IsOptional()
//   @Type(() => NotificationTranslationDto)
//   french?: NotificationTranslationDto;

//   @ApiPropertyOptional({
//     description: 'Update Spanish translation',
//     type: NotificationTranslationDto,
//   })
//   @ValidateNested()
//   @IsOptional()
//   @Type(() => NotificationTranslationDto)
//   spanish?: NotificationTranslationDto;

//   @ApiPropertyOptional({
//     example: ['pass_type', 'vehicle_type'],
//     description: 'Update variables',
//   })
//   @IsOptional()
//   @IsArray()
//   @IsString({ each: true })
//   variables?: string[];
// }

export class NotificationTranslationUpdateDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  body?: string;
}

export class UpdateNotificationTemplateDto {
  @ApiPropertyOptional({ type: NotificationTranslationUpdateDto })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationUpdateDto)
  english?: NotificationTranslationUpdateDto;

  @ApiPropertyOptional({ type: NotificationTranslationUpdateDto })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationUpdateDto)
  hindi?: NotificationTranslationUpdateDto;

  @ApiPropertyOptional({ type: NotificationTranslationUpdateDto })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationUpdateDto)
  french?: NotificationTranslationUpdateDto;

  @ApiPropertyOptional({ type: NotificationTranslationUpdateDto })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationUpdateDto)
  kannada?: NotificationTranslationUpdateDto;

  @ApiPropertyOptional({ type: NotificationTranslationUpdateDto })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationUpdateDto)
  tamil?: NotificationTranslationUpdateDto;

  @ApiPropertyOptional({ type: NotificationTranslationUpdateDto })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationUpdateDto)
  telugu?: NotificationTranslationUpdateDto;

  @ApiPropertyOptional({ type: NotificationTranslationUpdateDto })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationUpdateDto)
  marathi?: NotificationTranslationUpdateDto;

  @ApiPropertyOptional({ type: NotificationTranslationUpdateDto })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationUpdateDto)
  odia?: NotificationTranslationUpdateDto;

  @ApiPropertyOptional({ type: NotificationTranslationUpdateDto })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationUpdateDto)
  bengali?: NotificationTranslationUpdateDto;

  @ApiPropertyOptional({ type: NotificationTranslationUpdateDto })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationUpdateDto)
  malayalam?: NotificationTranslationUpdateDto;

  @ApiPropertyOptional({ type: NotificationTranslationUpdateDto })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationUpdateDto)
  gujarati?: NotificationTranslationUpdateDto;

  @ApiPropertyOptional({ type: NotificationTranslationUpdateDto })
  @ValidateNested()
  @IsOptional()
  @Type(() => NotificationTranslationUpdateDto)
  spanish?: NotificationTranslationUpdateDto;

  @ApiPropertyOptional({ example: ['pass_type', 'vehicle_type'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  variables?: string[];
}
