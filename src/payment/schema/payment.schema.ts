import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as mongosse from 'mongoose';
import * as moment from 'moment';
import { HydratedDocument } from 'mongoose';
export enum PaymentStatus {
  Pending = "pending",
  Completed = 'completed',
  Failed = 'failed',
}
enum payout_to_driver {
  Pending = "pending",
  Completed = 'completed',

}

export enum Payment_type {
  Cash = "cash",
  Card = "card",
  Wallet = 'wallet',
  Pass = 'pass',
  Credit = 'credit'
}
@Schema()
export class Payments {
  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Customers' }) // Add reference to Vehicle schema
  customer_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Company' })
  company_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Drivers' }) // Add reference to Vehicle schema
  driver_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Booking' }) // Add reference to Vehicle schema
  booking_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Agent' }) // Add reference to Vehicle schema
  agent_id: string;

  @Prop({ default: null })
  agent_commission: number;
  
  @Prop({ default: null })
  amount: number;

  @Prop({ default: null })
  tax: number;

  @Prop({ default: null })
  tip_amount: number;

  @Prop({ default: null })
  admin_gst_amount: number;

  @Prop({ default: null })
  driver_gst_amount: number;

  @Prop({ default: null })
  payout_amount: number;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Fleet', default: null })
  fleet_id: string;

  @Prop({ default: null })
  commision_amount: number;

  @Prop({ enum: PaymentStatus, default: PaymentStatus.Pending })
  status: string;

  @Prop({ enum: Payment_type, default: Payment_type.Card })
  payment_type: string;

  @Prop({ enum: payout_to_driver, default: payout_to_driver.Pending })
  payout_to_driver: string;

  @Prop({ type: Number, default: null })
  payout_initiated: number;

  @Prop({ default: null })
  pending_amount_pay_on: number;

  @Prop({ default: "due" })
  pending_amount_status: string;

  @Prop({ default: null })
  pass_id: string;

  @Prop({ type: Number, default: moment().utc().valueOf() })
  created_at: number;

  @Prop({ type: Number, default: null })
  updated_at: number;
}
export type PaymentsDocment = HydratedDocument<Payments>;
export const PaymentsModel = SchemaFactory.createForClass(Payments);
