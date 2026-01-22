import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as moment from "moment";
import mongoose, { HydratedDocument } from 'mongoose';
import { UsersType } from "src/auth/role/user.role";
import { PayoutType } from "src/configuration/schema/app-configuration.schema";
import { ServiceLocations } from "src/service-location/schema/services-area.schema";

export enum FleetStatus {
    REQUESTED = "requested",
    APPROVED = "approved",
    REJECTED = "rejected",
    BLOCK = "block",
    DELETED = "deleted"
}

export enum ServiceTypeForDrivers {

    FREELANCE = "freelance",
    SALARIED = "salaried"

}

@Schema({ _id: false })
class Locations {

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: ServiceLocations.name })
    service_area: mongoose.Types.ObjectId;

    @Prop({ default: false })
    isActive: boolean;

}

@Schema()
export class Fleet {

    @Prop({ enum: UsersType, default: UsersType.Fleet })
    type: string

    @Prop({ default: null, trim: true })
    name: string

    @Prop({ default: null })
    customer_id: string

    @Prop({ default: null })
    email: string;

    @Prop({ default: null })
    temp_email: string;

    @Prop({ default: null })
    email_otp: string;

    @Prop({ default: () => moment().utc().valueOf() + 60 * 60 * 1000 })
    email_otp_expiry: number;

    @Prop({ default: false })
    is_email_verify: boolean;

    @Prop({ default: null, trim: true })
    password: string;

    @Prop({ default: null })
    image: string;

    @Prop({ default: null })
    pending_submit_cash: string;

    @Prop({ default: null })
    pending_submit_cash_upated_at: string;

    @Prop({ default: null })
    rzr_contact_id: string;

    @Prop({ default: null })
    beneId: string;

    @Prop({ default: 0 })
    total_tax_pay: number;

    @Prop({ default: 0 })
    commission_percentage: number;

    @Prop({ enum: FleetStatus, default: FleetStatus.REQUESTED })
    status: string;

    @Prop({ type: [String], default: null })
    roles: string[];

    @Prop({ default: null, trim: true })
    country_code: string;

    @Prop({ default: null, trim: true })
    phone: string;

    @Prop({ default: null, trim: true })
    temp_phone: string;

    @Prop({ default: null, trim: true })
    phone_otp: string;

    @Prop({ default: () => moment().utc().valueOf() + 60 * 60 * 1000 })
    phone_otp_expiry: number;

    @Prop({ default: false })
    is_phone_verify: boolean;

    @Prop({ default: null })
    rejection_reason: string;

    @Prop({ default: false })
    is_bank_added: boolean;

    @Prop({ default: null })
    block_reason: string;

    @Prop({ default: 0 })
    approved_at: number;

    @Prop({ type: [String], default: [ServiceTypeForDrivers.FREELANCE, ServiceTypeForDrivers.SALARIED] })
    service_type: string[];

    @Prop({ default: 0 })
    drivers_limit: number;

    @Prop({
        type: [Locations],
        default: []
    })
    locations: {
        service_area: mongoose.Types.ObjectId;
        isActive: boolean;
    }[];

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: Fleet.name })
    owner: mongoose.Types.ObjectId;

    @Prop({ default: null })
    timeZone: string;

    @Prop({ type: Number, default: moment().utc().valueOf() })
    created_at: number;

    @Prop({ type: Number, default: null })
    updated_at: number;

    @Prop({ type: Number, default: null })
    deleted_at: number;

    @Prop({ default: PayoutType.COMMISSION, enum: PayoutType })
    payout_mode: PayoutType;

    @Prop({ default: PayoutType.COMMISSION, enum: PayoutType })
    selected_payout_mode: PayoutType;

}

export type FleetDocment = HydratedDocument<Fleet>;
export const FleetModel = SchemaFactory.createForClass(Fleet);


