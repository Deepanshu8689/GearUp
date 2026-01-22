import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as moment from 'moment';
import { HydratedDocument } from 'mongoose';
import * as mongosse from 'mongoose';

export enum Phase {
    IDLE = "idle",
    GOING_TO_PICKUP = "going_to_pickup",
    ON_RIDE = "on_ride"
}

@Schema()
export class DriverLocationLogs {

    @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Driver' })
    driver_id: string;

    @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Booking' })
    ride_id?: string;

    @Prop({ default: null })
    distance: number;

    @Prop({ default: moment().utc().valueOf() })
    start_time: number;

    @Prop({ default: null })
    end_time: number;

    @Prop({ default: [], type: Array })
    way_points: {
        lat: number;
        lng: number;
    }[]; 

    @Prop({ default: null, type: String, enum: Phase })
    phase : Phase;

    @Prop({ type: Number, default: moment().utc().valueOf() })
    created_at: number;

    @Prop({ type: Number, default: null })
    updated_at: number;

}
export type DriverLocationLogsDocment = HydratedDocument<DriverLocationLogs>;
export const DriverLocationLogsModel = SchemaFactory.createForClass(DriverLocationLogs);