import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as moment from "moment";
import { Types } from "mongoose";

export enum BillingDuration {
    WEEKLY = 'WEEKLY',
    MONTHLY = 'MONTHLY',
}

export enum CompanyRoleType {
    COMPANY_ADMIN = 'COMPANY_ADMIN',
    COMPANY_STAFF = 'COMPANY_STAFF',
}

@Schema({
    timestamps: {
        currentTime: () => Date.now(),  // always UTC
        createdAt: 'created_at',
        updatedAt: 'updated_at'
    }
})
export class Company {

    @Prop({ type: String, default: null })
    customer_id: string;

    @Prop({ type: String, required: false, default: CompanyRoleType.COMPANY_ADMIN })
    role_type: CompanyRoleType;

    @Prop({ type: String, default: null })
    name: string;

    @Prop({ type: String, default: null })
    email: string;

    @Prop({ type: String, default: null })
    phone: string;

    @Prop({ type: String, default: null })
    country_code: string;

    @Prop({ type: String, default: null })
    image: string;

    @Prop({ type: Boolean, default: false })
    is_email_verify: boolean;

    @Prop({ type: Boolean, default: false })
    is_phone_verify: boolean;

    @Prop({ type: String, default: null })
    temp_email: string;

    @Prop({ type: Number, default: null })
    temp_email_otp: number;

    @Prop({ type: Number, default: null })
    temp_phone_otp: number;

    @Prop({ type: Number, default: null })
    temp_email_otp_at: number;

    @Prop({ type: String, default: null })
    address: string;

    @Prop({ type: Number, default: null })
    temp_phone_otp_at: number;

    @Prop({ type: Boolean, default: true })
    is_notification: boolean;

    @Prop({ type: String, default: 'Asia/Kolkata' })
    timezone: string;

    @Prop({ type: String, default: "USD" })
    preferred_currency: string;

    @Prop({ type: String, default: "english" })
    preferred_language: string;

    @Prop({ type: String, default: "$" })
    currency_symbol: string;

    @Prop({ type: String, required: false })
    contact_person: string;

    @Prop({ required: false, default: 0 })
    credit_limit_assign?: number;

    @Prop({ required: false, default: 0 })
    credit_limit?: number;

    @Prop({ default: 0 })
    wallet_balance: number;

    @Prop({ default: 0 })
    hold_balance: number;

    @Prop({ default: 0 })
    pending_amount: number;

    @Prop({
        type: String,
        default: BillingDuration.MONTHLY,
        enum: BillingDuration,
    })
    billing_duration?: BillingDuration;

    @Prop({
        type: {
            type: String,
            enum: ['Point'],
            default: 'Point',
        },
        coordinates: {
            type: [Number],
            default: [0.00, 0.00],
        },
        name: String
    })
    location: { type: string; coordinates: number[], name: string };

    @Prop({ type: Number, default: null })
    heading: number;

    // For staff users
    @Prop({ type: Types.ObjectId, ref: 'Company', default: null })
    company_id: string;

    @Prop({ type: Types.ObjectId, ref: 'Booking', default: null })
    current_booking: string;

    @Prop({ type: [String], default: [] })
    permissions: string[];

    @Prop({ type: Boolean, default: false })
    is_block: boolean;

    @Prop({ type: Boolean, default: false })
    is_deleted: boolean;

    // Auto-managed by timestamps
    created_at: number;
    updated_at: number;
}

export const CompanySchema = SchemaFactory.createForClass(Company);
CompanySchema.index({ location: '2dsphere' });