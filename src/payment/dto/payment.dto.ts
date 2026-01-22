import { ApiProperty } from "@nestjs/swagger";

export enum PaymentType {
  Cash = 'cash',
  Card = 'card',
  Wallet = 'wallet',
  Pass = 'pass',
  Subscription = 'subscription',
  Credit = 'credit'
}
export class MakePaymentDto {
  @ApiProperty()
  booking_id: string;

  @ApiProperty()
  payment_method_id: string

  @ApiProperty({ type: String, enum: PaymentType, default: PaymentType.Card })
  payment_type: PaymentType;
}

export class transferMoneyDto {
  @ApiProperty()
  amount: number

  @ApiProperty()
  destination: string
}

export class VerifyAmountDto {

  @ApiProperty()
  razorpay_payment_id: string

  @ApiProperty()
  razorpay_order_id: string

  @ApiProperty()
  razorpay_signature: string
}