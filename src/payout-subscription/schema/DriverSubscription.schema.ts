import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as moment from "moment";
import mongoose, { HydratedDocument } from "mongoose";
import { SubscriptionCategory, SubscriptionType } from "./Subscription.schema";

@Schema({ timestamps: true })
export class DriverSubscription {

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Driver', required: true })
  driverId: string;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Subscription', required: true })
  subscriptionId: string;

  @Prop({ required: true, default: moment().utc().valueOf() })
  startDate: number;

  @Prop({ required: true, default : null})
  endDate: number;

  @Prop({ required: true, default : null})
  amount: number;

  @Prop({ required: true, default : false, type: Boolean})
  limit_exceeded: boolean;

  @Prop({ default : 0, type : Number })
  limit: number;

  @Prop({ default : SubscriptionCategory.Monthly, type : String })
  category: string;

  @Prop({ default : 0, type : Number })
  avail_on_rides: number;

  @Prop({ default: SubscriptionType.UnLimited, type: String })
  type : string;

  @Prop({ required: true, default : true })
  isActive: boolean;

}

export type DriverSubscriptionDocument = HydratedDocument<DriverSubscription>;
export const DriverSubscriptionModel = SchemaFactory.createForClass(DriverSubscription);