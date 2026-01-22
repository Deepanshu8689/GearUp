import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose, { HydratedDocument } from "mongoose";

@Schema()
export class Scanner {
    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Drivers', default: null })
    driver_id: string
    
    @Prop({ default: null })
    scanner_image: string

}

export type ScannerDocument = HydratedDocument<Scanner>
export const ScannersModel = SchemaFactory.createForClass(Scanner)