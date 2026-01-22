import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as moment from 'moment';
import * as mongosse from 'mongoose';

import { HydratedDocument } from 'mongoose';

export enum CommissionUnit {
    Percentage = "percentage",
    Fixed = "fixed"
}

@Schema()
export class ServiceAreaPricing {

    @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Vehicle_types' })
    vehicle_id: string;

    @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'ServiceLocations' })
    service_area_id: string;

    @Prop({ default: null })
    commission_percentage: Number;

    @Prop({ default: 0, type: Number })
    app_commission_value: number;

    @Prop({ default: CommissionUnit.Percentage, type: String, enum: [CommissionUnit.Percentage, CommissionUnit.Fixed] })
    app_commission_unit: string;

    @Prop({ default: null })
    distance_price: Number;

    @Prop({ default: null })
    base_fare: Number;

    @Prop({ default: null })
    base_km: Number;

    @Prop({ default: 40 })
    base_fee_two_km: Number;

    @Prop({ default: 35 })
    base_fee_three_km: Number;

    @Prop({ default: 30 })
    base_fee_five_km: Number;

    @Prop({ default: 25 })
    base_fee_eight_km: Number;

    @Prop({ default: 22 })
    base_fee_twelve_km: Number;

    @Prop({ default: 17 })
    base_fee_upto_twelve_km: Number;

    @Prop({ default: null })
    surcharge_price: Number;

    @Prop({ default: "12" })
    gst_percentage: string;

    @Prop({ default: null })
    stop_charges: Number;

    @Prop({ default: null })
    city_fees: Number;

    @Prop({ default: null })
    insurance_fees: Number;

    @Prop({
        type: Number,
        default: null
    })
    airport_pickup_charges: number;

    @Prop({
        type: Number,
        default: null
    })
    airport_drop_charges: number;

    @Prop({ default: true })
    is_active: boolean;

    @Prop({ type: Number, default: () => moment().utc().valueOf() })
    created_at: number;

    @Prop({ type: Number, default: () => moment().utc().valueOf() })
    updated_at: number;

    //   @Prop({
    //     type: [{
    //       description: String,
    //       image: String
    //     }],
    //     default: () => null
    //   })
    //   parcel_details: {
    //     description: string;
    //     image: string;
    //   }[];

    //   @Prop({
    //     type : Number, 
    //     default : null
    //   })
    //   interncity_distance_price: string ;

    //   @Prop({
    //     type : Number, 
    //     default : null
    //   })
    //   intercity_commision_percentage : number ;

    //   @Prop({
    //     type : Number, 
    //     default : null
    //   })
    //   intercity_base_fare: number;

    //   @Prop({
    //     type : Number, 
    //     default : null
    //   })
    //   night_charges: number;

    //   @Prop({
    //     type : Number, 
    //     default : null
    //   })
    //   hourly_rate: number;

    //   @Prop({
    //     type : Number, 
    //     default : null
    //   })
    //   hourly_max_km: number;

    //   @Prop({
    //     type : Number, 
    //     default : null
    //   })
    //   hourly_km_rate : number;

    //   @Prop({type : [String], enum : ServiceType, default : [ServiceType.Ride, ServiceType.Parcel, ServiceType.Intercity]})
    //   service_type: string[]; 

}
export type ServiceAreaPricingDocment = HydratedDocument<ServiceAreaPricing>;
export const ServiceAreaPricingModel = SchemaFactory.createForClass(ServiceAreaPricing);
