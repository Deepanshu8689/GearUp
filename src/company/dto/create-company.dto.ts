import { ApiProperty } from "@nestjs/swagger";
import { BillingDuration } from "../schema/company.schema";

export class CreateCompanyDto {
    @ApiProperty({ default: "Example Company" })
    name: string;

    @ApiProperty({ default: "company@example.com" })
    email: string;

    @ApiProperty({ default: "91" })
    country_code: string;

    @ApiProperty({ default: "9900000000" })
    phone: string;

    @ApiProperty({ default: "Tech" })
    department: string;

    @ApiProperty({ default: 0 })
    credit_limit: number;

    @ApiProperty({ enum: BillingDuration, default: BillingDuration.MONTHLY })
    billing_duration: number;

}

