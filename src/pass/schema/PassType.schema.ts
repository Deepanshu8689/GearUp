import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose from 'mongoose';
import { HydratedDocument } from 'mongoose';

export enum PassTypeCategory {
  Daily = 'daily',
  Weekly = 'weekly',
  Monthly = 'monthly',
  Yearly = 'yearly'
}

@Schema({ timestamps: true })
export class PassType {

  @Prop({ required: true })
  name: string;

  @Prop({
    required: true,
    enum: PassTypeCategory
  })
  category: PassTypeCategory; 

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle_types', required: true })
  vehicleType: string;

  @Prop({ required: true })
  price: number; 

  @Prop({ required: true, default: true })
  isActive: boolean;

  @Prop()
  description?: string;
  
}

export type PassTypeDocment = HydratedDocument<PassType>;
export const PassTypeModel = SchemaFactory.createForClass(PassType);
