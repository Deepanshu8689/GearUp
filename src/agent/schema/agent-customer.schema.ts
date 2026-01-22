import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Types } from 'mongoose';
import * as mongoose from 'mongoose';
import * as moment from 'moment';

@Schema({ timestamps: true })
export class AgentCustomer {
    @Prop({ type: String, default: null })
    name: string;

    @Prop({ type: Types.ObjectId, ref: "Agent", required: true })
    agent: Types.ObjectId;

    @Prop({ type: String, default: null })
    phone_number: String;

    @Prop({ type: String, default: null })
    country_code: string;

    @Prop({ type: String, default: null })
    email: string;

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Booking' }) // Add reference to Vehicle schema
    current_booking: string;

    @Prop({ type: Number, default: moment().utc().valueOf() })
    created_at: number;
}

export type AgentDocment = HydratedDocument<AgentCustomer>;
export const AgentCustomerModel = SchemaFactory.createForClass(AgentCustomer);