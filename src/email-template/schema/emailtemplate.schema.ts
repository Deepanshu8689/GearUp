import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ _id: false })
export class EmailTemplateContent {
  @Prop({ required: true })
  subject: string;

  @Prop({ required: true })
  body: string;
}

export const EmailTemplateContentSchema =
  SchemaFactory.createForClass(EmailTemplateContent);

@Schema({ timestamps: true })
export class EmailTemplates {
  @Prop({ required: true, unique: true })
  name: string;

  @Prop({ type: EmailTemplateContentSchema, required: true })
  english: EmailTemplateContent;

  @Prop({ type: EmailTemplateContentSchema })
  hindi: EmailTemplateContent;
  
  @Prop({ type: EmailTemplateContentSchema })
  french: EmailTemplateContent;
  
  @Prop({ type: EmailTemplateContentSchema })
  spanish: EmailTemplateContent;
  
  @Prop({ type: EmailTemplateContentSchema })
  kannada: EmailTemplateContent;
  
  @Prop({ type: EmailTemplateContentSchema })
  tamil: EmailTemplateContent;
  
  @Prop({ type: EmailTemplateContentSchema })
  telugu: EmailTemplateContent;
  
  @Prop({ type: EmailTemplateContentSchema })
  marathi: EmailTemplateContent;

  @Prop({ type: EmailTemplateContentSchema })
  odia: EmailTemplateContent;
  
  @Prop({ type: EmailTemplateContentSchema })
  bengali: EmailTemplateContent;
  
  @Prop({ type: EmailTemplateContentSchema })
  malayalam: EmailTemplateContent;
  
  @Prop({ type: EmailTemplateContentSchema })
  gujarati: EmailTemplateContent;

  @Prop({ type: [String], default: [] })
  variables: string[];
}

export type EmailTemplatesDocument = HydratedDocument<EmailTemplates>;

export const EmailTemplatesModel = SchemaFactory.createForClass(EmailTemplates);
