import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as mongosse from 'mongoose';
import * as moment from 'moment';
import { HydratedDocument } from 'mongoose';
enum sent_by {
  Customer = 'customer',
  Driver = 'driver',
}
@Schema()
export class Chats {
  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Connections' }) // Add reference to Vehicle schema
  connection_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Drivers' }) // Add reference to Vehicle schema
  driver_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Customers' }) // Add reference to Vehicle schema
  customer_id: string;

  @Prop({ type: mongosse.Schema.Types.ObjectId, ref: 'Booking' }) // Add reference to Vehicle schema
  booking_id: string;

  @Prop({ enum: sent_by, default: sent_by.Customer })
  sent_by: string;

  @Prop({ default: false })
  read: boolean;


  @Prop({ default: null })
  message: string;

  @Prop({ default: +new Date() })
  updated_at: number;

  @Prop({ default: +new Date() })
  created_at: number;
}
export type ChatsDocment = HydratedDocument<Chats>;
export const ChatsModel =SchemaFactory.createForClass(Chats);