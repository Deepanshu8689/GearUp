import { ApiProperty } from '@nestjs/swagger';

export class CreateConnectionDto {
  @ApiProperty()
  booking_id: string;

}
export class SendMessageDto {
  @ApiProperty()
  connection_id: string;

  @ApiProperty()
  message: string;

  @ApiProperty()
  booking_id: string;
}
export class GetMessageDto {
    @ApiProperty()
    connection_id: string;
    @ApiProperty()
    booking_id: string;
  
  }
