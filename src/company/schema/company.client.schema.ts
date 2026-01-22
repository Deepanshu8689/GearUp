import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';


export enum ClientStatus {
	ACTIVE = 'ACTIVE',
	INACTIVE = 'INACTIVE',
	DEACTIVATED = 'DEACTIVATED',
	BLOCK = 'BLOCKED',
	PENDIND = 'PENDING',
	DELETED = 'DELETED',
}

@Schema({
	timestamps: {
		currentTime: () => Date.now(),        // always UTC
		createdAt: 'created_at',
		updatedAt: 'updated_at',
	}
})
export class CompanyClient extends Document {

	@Prop({ type: String, default: null })
	client_id: string;

	@Prop({ type: Types.ObjectId, ref: 'Company', default: null })
	company_id: string;

	@Prop({ type: String, default: null })
	name: string;

	@Prop({ type: String, default: null })
	email: string;

	@Prop({ type: String, default: null })
	phone: string;

	@Prop({ type: String, default: null })
	country_code: string;

	@Prop({ type: String, default: null })
	contact_person: string;

	@Prop({ type: String, default: null })
	image: string;

	@Prop({ type: String, default: null })
	otp: string;

	@Prop({ type: Date, default: null })
	otp_expiry: Date;

	@Prop({ type: Boolean, default: false })
	is_verified: boolean;

	@Prop({ type: Boolean, default: false })
	is_deleted: boolean;

	@Prop({
		type: String,
		default: ClientStatus.ACTIVE,
		enum: ClientStatus,
	})
	status: string;

	// will store UTC timestamps in ms
	created_at: number;
	updated_at: number;
}

export const CompanyClientSchema = SchemaFactory.createForClass(CompanyClient);
