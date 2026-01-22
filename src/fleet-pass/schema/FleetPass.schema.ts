import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose from 'mongoose';
import { HydratedDocument } from 'mongoose';

export enum SubscriptionType {
  Limited = 'limited', 
  UnLimited = 'unlimited'
}

export enum SubscriptionCategory {
  Daily = 'daily', 
  Weekly = 'weekly',
  Monthly = 'monthly',
  Yearly = 'yearly'
}

@Schema({ timestamps: true })
export class FleetPass {

  @Prop({ required: true, enum : SubscriptionType, default: SubscriptionType.UnLimited, type : String })
  type: string;

  @Prop({ required: true, enum : SubscriptionCategory, default: SubscriptionCategory.Monthly, type : String })
  category: string;

  @Prop({ default : 0 , type : Number })
  limit: number;

  @Prop({ required: true })
  price: number; 

  @Prop({ required: true, default: true })
  isActive: boolean;

}

export type FleetPassDocument = HydratedDocument<FleetPass>;
export const FleetPassModel = SchemaFactory.createForClass(FleetPass);