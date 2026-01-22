import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from 'mongoose';
import * as mongoose from 'mongoose';
import { Drivers } from "src/driver/schema/driver.schema";
import { Vehicle_details } from "src/driver/schema/vehicle-detail.schema";
import * as moment from 'moment';

export enum OwnerType {
    Fleet = 'fleet',
    Admin = 'admin'
}

export enum VehicleAssignmentType {
    TimeSlot = 'time_slot',
    WeekDays = 'week_days',
    DateRange = 'date_range',
    Permanent = 'permanent'
}

export enum WEEKDAYS {
    MONDAY = "MONDAY",
    TUESDAY = "TUESDAY",
    WEDNESDAY = "WEDNESDAY",
    THURSDAY = "THURSDAY",
    FRIDAY = "FRIDAY",
    SATURDAY = "SATURDAY",
    SUNDAY = "SUNDAY"
}

@Schema({
    _id: false
})
class DayAvailability {

    @Prop({ required: true })
    day: string;

    @Prop({ type: [{ start_time: String, end_time: String }], default: [] })
    time_slots: { start_time: string; end_time: string }[];

}

@Schema()
export class VehicleAssignment {

    @Prop({ default: null, type: mongoose.Schema.Types.ObjectId, ref: Vehicle_details.name })
    vehicle_detail_id: string;

    @Prop({ default: null, type: mongoose.Schema.Types.ObjectId, ref: Drivers.name })
    driver_id: string;

    @Prop({ default: OwnerType.Admin, enum: OwnerType })
    owner: string;

    @Prop({ default: null })
    owner_id: string;

    @Prop({ default: [], type: [DayAvailability] })
    weekdays: DayAvailability[];

    @Prop({ default: null })
    start_time: string;

    @Prop({ default: null })
    end_time: string;

    @Prop({ default: null })
    start_date_time: string;

    @Prop({ default: null })
    end_date_time: string;

    @Prop({ default: true })
    isActive: boolean;

    @Prop({ default: false })
    isDeleted: boolean;

    @Prop({ default: VehicleAssignmentType.Permanent, enum: VehicleAssignmentType })
    assignment_type: VehicleAssignmentType;

    @Prop({ default: () => moment().utc().valueOf() })
    created_at: number;

    @Prop({ default: () => moment().utc().valueOf() })
    updated_at: number;

}
export type VehicleAssignmentDocument = HydratedDocument<VehicleAssignment>;
export const VehicleAssignmentModel = SchemaFactory.createForClass(VehicleAssignment);