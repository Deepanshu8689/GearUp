import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose, { HydratedDocument } from 'mongoose';
import * as moment from "moment";

import { Types } from "mongoose";

export enum AcAvailability {
    AC = "ac",
    NonAC = "non_ac", 
    Both = "both"
}

@Schema()
export class Vehicle_types {
    @Prop({ default: null })
    vehicle_type: string;

    @Prop({ default: null })
    image: string;

    @Prop({ default: null })
    map_icon: string;

    @Prop({ type : String, enum : AcAvailability, default : AcAvailability.NonAC})
    ac_availability: AcAvailability;    

    @Prop({ default: null })
    vehicle_type_group: string;

    @Prop({ default: [], type: [mongoose.Schema.Types.ObjectId], ref: "Vehicle_types" })
    alternate_vehicle_types: mongoose.Schema.Types.ObjectId[];

    @Prop({ default: false })
    is_bundle: boolean;

    @Prop({
        type: [{ type: Types.ObjectId, ref: 'Vehicle_types' }],
        default: []
    })
    bundle_vehicle_ids: Types.ObjectId[];

}
export type Vehicle_typesDocment = HydratedDocument<Vehicle_types>;
export const Vehicle_typesModel = SchemaFactory.createForClass(Vehicle_types);