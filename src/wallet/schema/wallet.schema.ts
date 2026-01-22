import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as mongosse from 'mongoose';
import * as moment from 'moment';
import { HydratedDocument } from 'mongoose';


export enum WalletType {
  FromBank = 'from_bank',
  FromCustomerRefer = 'from_customer_refer',
  FromDriverRefer = 'from_driver_refer',
  ForOwnerRefer = 'for_owner_refer',
  FromCustomerTipToDriver = 'from_customer_tip_to_driver',
  CustomerBookingRefund = 'customer_booking_refund',
}

@Schema()
export class Wallets {
  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Customers' }) // Add reference to Vehicle schema
  customer_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, default: null, ref: 'Drivers' }) // Add reference to Vehicle schema
  driver_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Company', default: null })
  company_id: string;

  @Prop({
    type: mongosse.Schema.Types.ObjectId,
    default: null,
    ref: 'Booking',
  })
  booking_id: string;

  @Prop({ default: null })
  amount: number;

  @Prop({ default: null })
  status: string;

  @Prop({ type: String, enum: WalletType, default: 'from_bank' })
  wallet_type: string;

  @Prop({ default: null })
  applied_refer_code: string;

  @Prop({ default: false })
  refer_amount_consumed: boolean;

  @Prop({ type: Number, default: moment().utc().valueOf() })
  created_at: number;

  @Prop({ type: Number, default: null })
  updated_at: number;
}
export type WalletsDocment = HydratedDocument<Wallets>;
export const WalletsModel = SchemaFactory.createForClass(Wallets);
