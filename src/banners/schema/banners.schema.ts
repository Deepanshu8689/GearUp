import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

@Schema()
export class Banners extends Document {
    
    @Prop({
        type: String
    })
    title: string;

    @Prop({
        type: String
    })
    description: string;

    @Prop({
        type: String,
        required: true
    })
    image: string;

}

export const BannersSchema = SchemaFactory.createForClass(Banners);