import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as moment from "moment";
import { HydratedDocument } from 'mongoose';
import { UsersType } from "src/auth/role/user.role";
import * as mongoose from "mongoose";
import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsOptional } from "class-validator";

export enum Gender {
    Male = 'male',
    Female = 'female',
    Other = 'other'
}

export enum DashboardCardsDuration {
    DAY = 'day',
    MONTH = 'month',
    WEEK = 'week',
    YEAR = 'year',
}

export class DashboardCardsFiltersDto {
    @ApiProperty({ required: false, default: DashboardCardsDuration.MONTH })
    @IsOptional()
    @IsEnum(Object.values(DashboardCardsDuration))
    duration?: DashboardCardsDuration;
}

@Schema()
export class Agent {

    @Prop({ enum: UsersType.Agent })
    type: string

    @Prop({ default: null, trim: true })
    name: string

    @Prop({ lowercase: true, unique: true, trim: true, sparse: true })
    email: string;

    @Prop({ default: null })
    image: string;

    @Prop({ default: '18' })
    commission_percentage: string;

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Booking' }) // Add reference to Vehicle schema
    current_booking: string;

    @Prop({ default: null, trim: true })
    country_code: string;

    @Prop({ default: null, trim: true })
    phone: string;

    @Prop({ type: String, default: 'Asia/Kolkata' })
    timezone: string;

    @Prop({ type: String })
    customer_id: string;

    @Prop({ type: String, default: null })
    temp_email: string;

    @Prop({ type: String, default: null })
    temp_phone: string;

    @Prop({ type: String, default: null })
    temp_country_code: string;

    @Prop({ type: Number, default: null })
    temp_email_otp: number;

    @Prop({ type: Number, default: null })
    temp_phone_otp: number;

    @Prop({ type: Number, default: null })
    temp_email_otp_at: number;

    @Prop({ type: Number, default: null })
    temp_phone_otp_at: number;

    @Prop({ type: Boolean, default: false })
    is_email_verify: boolean;

    @Prop({ type: Boolean, default: false })
    is_phone_verify: boolean;

    @Prop({ type: String, default: "USD" })
    preferred_currency: string;

    @Prop({ type: String, default: "english" })
    preferred_language: string;

    @Prop({ type: String, default: "$" })
    currency_symbol: string;

    @Prop({ default: null })
    socket_id: string;

    @Prop({ type: Number, default: moment().utc().valueOf() })
    created_at: number;

    @Prop({ type: Number, default: null })
    updated_at: number;

    @Prop({ type: String, enum: Gender, default: null })
    gender: Gender;

    @Prop({ type: Boolean, default: false })
    is_deleted: boolean;

    @Prop({ type: Boolean, default: false })
    is_block: boolean;

    @Prop({ type: Boolean, default: true })
    is_requested: boolean;

    @Prop({ type: Boolean, default: false })
    is_active: boolean;

    @Prop({ type: Boolean, default: false })
    is_rejected: boolean;
}

export type AgentDocment = HydratedDocument<Agent>;
export const AgentModel = SchemaFactory.createForClass(Agent);


