import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as mongosse from 'mongoose';
import * as moment from 'moment';
import { HydratedDocument } from 'mongoose';
enum sent_by {
  Customer = 'customer',
  Driver = 'driver',
}
@Schema()
export class Connections {
  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Drivers' }) // Add reference to Vehicle schema
  driver_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Customers' }) // Add reference to Vehicle schema
  customer_id: string;

//   @Prop({ enum: sent_by, default: sent_by.Customer })
//   sent_by: string;

  @Prop({ default: null })
  last_message: string;

  @Prop({ default: +new Date() })
  updated_at: number;

  @Prop({ default: +new Date() })
  created_at: number;
}
export type ConnectionsDocment = HydratedDocument<Connections>;
export const ConnectionsModel =SchemaFactory.createForClass(Connections);