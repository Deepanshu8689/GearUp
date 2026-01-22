import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { UsersType } from 'src/auth/role/user.role';

export enum DocumentStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export enum DocumentResource {
  DRIVER = 'DRIVER',
}

export enum DocumentSidesRequired {
  FRONTSIDE = 'FRONT-SIDE',
  BACKSIDE = 'BACK-SIDE',
  BOTHSIDE = 'BOTH-SIDE',
}

@Schema({ timestamps: true })
export class DocumentTypes {
  @Prop({ enum: DocumentResource, default: DocumentResource.DRIVER })
  resource: DocumentResource;

  @Prop({ required: true })
  name: string;

  @Prop({ required: false, default: "" })
  description: string;

  @Prop({ enum: UsersType, default: UsersType.admin })
  added_by: UsersType;

  @Prop({ enum: DocumentStatus, default: DocumentStatus.ACTIVE })
  status: DocumentStatus;

  @Prop({
    enum: DocumentSidesRequired,
    default: DocumentSidesRequired.BOTHSIDE,
  })
  sides_required: DocumentSidesRequired;

  @Prop({ type: Types.ObjectId, ref: 'Users' })
  created_by?: Types.ObjectId;

  @Prop({ type: Boolean, default: false })
  is_deleted: boolean;
}

export type DocumentDocument = HydratedDocument<DocumentTypes>;
export const DocumentTypeModel = SchemaFactory.createForClass(DocumentTypes);
