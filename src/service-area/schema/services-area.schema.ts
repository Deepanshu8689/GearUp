import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";

// @Schema({ _id: false })
// export class Location {

//     @Prop({
//         type: {
//             type: String,
//             enum: ['Point'],
//             default: 'Point'
//         }
//     })
//     type: 'Point';

//     @Prop({
//         type: [Number],
//         required: true,
//         validate: {
//             validator: function (value: number[]) {
//                 if (!Array.isArray(value) || value.length !== 2) {
//                     return false;
//                 }
//                 const [lng, lat] = value;
//                 return (
//                     typeof lng === 'number' &&
//                     typeof lat === 'number' &&
//                     lng >= -180 && lng <= 180 &&
//                     lat >= -90 && lat <= 90
//                 );
//             },
//             message: 'Coordinates must be an array of two numbers [longitude, latitude] with longitude between -180 and 180 and latitude between -90 and 90'
//         }
//     })
//     coordinates: [number, number];
// }

export enum CentralPointStatus {
    ACTIVE = 'ACTIVE',
    INACTIVE = 'INACTIVE'
}

export type ServiceAreaDocument = ServiceArea & Document;

@Schema({
    timestamps: true,
})
export class ServiceArea {

    @Prop({ type: String, required: true })
    name: string;

    @Prop({
        type: {
            type: String,
            enum: ['Point'],
            required: true,
            default: 'Point'
        },
        coordinates: {
            type: [Number],
            required: true,
            validate: {
                validator: function (value: number[]) {
                    if (!Array.isArray(value) || value.length !== 2) return false;
                    const [lng, lat] = value;
                    return (
                        typeof lng === 'number' &&
                        typeof lat === 'number' &&
                        lng >= -180 && lng <= 180 &&
                        lat >= -90 && lat <= 90
                    );
                },
                message:
                    'Coordinates must be [longitude, latitude] with valid ranges',
            },
        },
    })
    location: {
        type: 'Point';
        coordinates: [number, number];
    };

    @Prop({ type: String })
    pointAddress: string;

    @Prop({ type: Number, required: true })
    serviceRadius: number;

    @Prop({ type: String, required: true, enum: CentralPointStatus, default: CentralPointStatus.ACTIVE })
    status: CentralPointStatus;

    @Prop({ type: Number, required: true, default: 1 })
    surcharge: number;

}

export const ServiceAreaSchema = SchemaFactory.createForClass(ServiceArea);

ServiceAreaSchema.index({
    location: '2dsphere'
});