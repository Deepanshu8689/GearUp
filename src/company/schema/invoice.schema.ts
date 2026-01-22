import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { HydratedDocument } from 'mongoose';
import { BillingDuration } from './company.schema';

export enum InvoiceStatus {
	PAID = 'PAID',
	UNPAID = 'UNPAID',
}

@Schema({ timestamps: true })
export class Invoice {

	@Prop({ type: Types.ObjectId, ref: 'Company' })
	company_id: Types.ObjectId;

	@Prop({ type: String, default: null })
	invoiceId: string;

	@Prop({ type: Number, default: 0 })
	amount: number;

	@Prop({ type: Number, default: 0 })
	rides_count: number;

	@Prop({ type: Number, default: 0 })
	adjusted_from_wallet: number;

	@Prop({ type: Number, default: 0 })
	due_amount: number;

	@Prop({ type: Number, default: 0 })
	total_base_fare: number;

	@Prop({ type: Number, default: 0 })
	commission_gst_amount: number;

	@Prop({ type: Number, default: 0 })
	payout_gst_amount: number;

	@Prop({ type: Number, default: 0 })
	total_tollCharge: number;

	@Prop({ type: String, enum: InvoiceStatus, default: InvoiceStatus.UNPAID })
	status: string;

	@Prop({ enum: BillingDuration, default: BillingDuration.WEEKLY })
	payout: BillingDuration

	@Prop({ type: Date, required: true })
	start_date: Date;

	@Prop({ type: Date, required: true })
	end_date: Date;

	@Prop({ type: String, default: null })
	invoice_url: string

}
export type InvoiceDocment = HydratedDocument<Invoice>;
export const InvoiceSchema = SchemaFactory.createForClass(Invoice);
