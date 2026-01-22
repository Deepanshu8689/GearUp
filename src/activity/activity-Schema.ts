/**
 * Schema for Activities
 */

import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as moment from 'moment';
import mongoose from "mongoose";
export type ActitvityDocument = Activity & Document;

export enum BookingActivites {
    Create = "Create",
    Cancel = "Cancel",
    Decline = "Decline",
    RequestSent = "RequestSent",
    Accept = "Accept",
    Start = "Start",
    ReachAtPick = "ReachAtPick",
    ReachAtStop1 = "ReachAtStop1",
    ReachAtStop2 = "ReachAtStop2",
    Complete = "Complete",
    ReachAtIntercityDestination = "ReachAtIntercityDestination",
    StartReturnTrip = "StartReturnTrip",
    StartFromStop1 = "StartFromStop1",
    StartFromStop2 = "StartFromStop2",
    Fail = "Fail"
}

@Schema({ timestamps: true })
export class Activity {

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Customers' })
    userId: string;

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Drivers' })
    driverId: string;

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Company' })
    companyId: string;

    @Prop()
    action: string;

    @Prop()
    resource: string;

    @Prop()
    description: string;

    @Prop({ type: Object })
    payload?: any;

    @Prop({ default: [] })
    requestdata?: [];

    @Prop({ default: null })
    booking_id: string;

    @Prop({ default: null })
    record_model: string;

    @Prop({ default: null })
    record_id: string;

    @Prop({ default: () => moment().utc().valueOf() })
    created_at: number;

}
export const ActivityModel = SchemaFactory.createForClass(Activity);