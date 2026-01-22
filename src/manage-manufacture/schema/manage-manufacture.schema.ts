import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose, { HydratedDocument } from "mongoose";
import * as moment from "moment";

@Schema({
    timestamps: {
        createdAt: 'created_at',
        updatedAt: 'updated_at',
        currentTime: () => moment().valueOf(),
    },
})
export class ManageManufacture {

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle_types' })
    vehicle_type: string;

    @Prop({ default: null, trim: true })
    quick_fill: string;

    @Prop({ default: null, trim: true })
    name: string;

    @Prop({ default: false })
    is_deleted: boolean;

    // optional but recommended for clarity
    @Prop({ type: Number })
    created_at: number;

    @Prop({ type: Number })
    updated_at: number;
}

export type ManageManufactureDocument =
    HydratedDocument<ManageManufacture>;

export const ManageManufactureSchema =
    SchemaFactory.createForClass(ManageManufacture);