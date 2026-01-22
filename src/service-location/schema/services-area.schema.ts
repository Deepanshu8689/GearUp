import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose from "mongoose";

export enum CentralPointStatus {
    ACTIVE = 'ACTIVE',
    INACTIVE = 'INACTIVE'
}

export type ServiceLocationDocument = ServiceLocations & Document;

export enum LocationType {
    COUNTRY = 'COUNTRY',
    STATE = 'STATE',
    CITY = 'CITY',
    POLYGON = 'POLYGON'
}

@Schema({ timestamps: true })
export class ServiceLocations {

    @Prop({ required: true, enum: LocationType })
    type: LocationType;

    @Prop({ required: true })
    name: string;

    // @Prop({ required: true })
    // code: string;

    @Prop()
    lat: string;

    @Prop()
    lng: string;

    @Prop({
        type: {
            type: String,
            enum: ['Polygon'],
            required: true
        },
        coordinates: {
            type: [[[Number]]],
            required: true
        }
    })
    location: {
        type: 'Polygon';
        coordinates: number[][][];
    };

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'ServiceLocations', default: null })
    parent: string;

    @Prop({ type: String, enum: CentralPointStatus, default: CentralPointStatus.ACTIVE })
    status: CentralPointStatus;

}

export const ServiceLocationSchema = SchemaFactory.createForClass(ServiceLocations);
ServiceLocationSchema.index({ location: '2dsphere' });