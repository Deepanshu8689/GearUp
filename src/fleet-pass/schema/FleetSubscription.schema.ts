import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as moment from "moment";
import mongoose, { HydratedDocument } from "mongoose";
import { SubscriptionCategory, SubscriptionType } from "./FleetPass.schema";

@Schema({ timestamps: true })
export class FleetSubscription {

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Fleet', required: true })
  fleetId: string;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'FleetPass', required: true })
  passId: string;

  @Prop({ required: true, default: moment().utc().valueOf() })
  startDate: number;

  @Prop({ required: true, default: null })
  endDate: number;

  @Prop({ required: true, default: null })
  amount: number;

  @Prop({ default: 0, type: Number })
  limit: number;

  @Prop({ required: true, default: false, type: Boolean })
  limit_exceeded: boolean;

  @Prop({ default: SubscriptionCategory.Monthly, type: String })
  category: string;

  @Prop({ default: 0, type: Number })
  avail_on_rides: number;

  @Prop({ default: SubscriptionType.UnLimited, type: String })
  type: string;

  @Prop({ required: true, default: true })
  isActive: boolean;

}

export type FleetSubscriptionDocument = HydratedDocument<FleetSubscription>;
export const FleetSubscriptionModel = SchemaFactory.createForClass(FleetSubscription);