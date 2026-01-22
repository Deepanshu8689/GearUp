import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { Types } from 'mongoose';

@Schema({
	timestamps: {
		currentTime: () => Date.now(), // UTC timestamp in ms
		createdAt: 'created_at',
		updatedAt: 'updated_at',
	}
})
export class CompanyRider {

	@Prop({ type: Types.ObjectId, ref: 'Customers', default: null })
	user: Types.ObjectId;

	@Prop({ type: Types.ObjectId, ref: 'Company', default: null })
	company: Types.ObjectId;

	@Prop({ type: String, default: null })
	employee_id: string;

	@Prop({ type: String, default: null })
	department: string;

	@Prop({
		type: {
			day: { type: Number, default: 1000 },
			week: { type: Number, default: 10000 }
		},
		default: {
			day: 0,
			week: 0
		}
	})
	credit_limit: {
		day: number;
		week: number;
	};

	@Prop({
		type: {
			day: { type: Number, default: 1000 },
			week: { type: Number, default: 10000 }
		},
		default: {
			day: 0,
			week: 0
		}
	})
	credit_limit_left: {
		day: number;
		week: number;
	};

	@Prop({ type: Boolean, default: true })
	is_active: boolean;

	@Prop({ type: Boolean, default: false })
	is_deleted: boolean;

	// Auto-generated UTC numeric timestamps
	created_at: number;
	updated_at: number;
}

export type CompanyRiderDocment = HydratedDocument<CompanyRider>;
export const CompanyRiderSchema = SchemaFactory.createForClass(CompanyRider);
