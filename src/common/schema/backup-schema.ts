import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as moment from 'moment';
import { HydratedDocument } from 'mongoose';
export type backupDocument = HydratedDocument<backup>;
@Schema()
export class backup {
    @Prop({ default: null })
    name: string;
    @Prop({ default: null })
    unique_key: string;
    @Prop({ default: null })
    date: string;
    @Prop({ default: null })
    file_url: string
    @Prop({ default: moment().utc().valueOf() })
    created_at: number;
}
export const backupSchema = SchemaFactory.createForClass(backup);