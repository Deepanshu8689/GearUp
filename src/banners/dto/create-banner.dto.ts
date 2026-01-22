import { ApiProperty } from "@nestjs/swagger";

export class CreateBannerDto {

    @ApiProperty()
    image: string;

    @ApiProperty()
    title: string;

    @ApiProperty()
    description: string;

}
