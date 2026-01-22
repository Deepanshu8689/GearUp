import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as moment from "moment";
import mongoose, { HydratedDocument } from "mongoose";

@Schema({ timestamps: true })
export class UserPass {

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true })
  customerId: string;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'PassType', required: true })
  passTypeId: string;

  @Prop({ required: true, default: moment().utc().valueOf() })
  startDate: number;

  @Prop({ required: true, default : null})
  endDate: number;

  @Prop({ required: true, default : null})
  amount: number;

  @Prop({ required: true, default : true })
  isActive: boolean;

}

export type UserPassDocment = HydratedDocument<UserPass>;
export const UserPassModel = SchemaFactory.createForClass(UserPass);