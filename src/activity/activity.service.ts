/**
 *  Service responsible for logging user activities to the database
 */
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ActitvityDocument, Activity } from './activity-Schema';
import * as mongoose from 'mongoose';

@Injectable()

export class ActivityService {

    constructor(@InjectModel(Activity.name) private activityModel: Model<ActitvityDocument>) { }

    async logActivity(params: {
        booking_id: string;
        userId?: string;
        driverId?: string;
        action: string;
        resource?: string;
        description?: string;
        payload?: any;
    }) {
        const { booking_id, userId, driverId, action, resource, description, payload } = params;

        let status = this.activityModel.create({
            booking_id,
            userId,
            driverId,
            action,
            resource,
            description,
            payload,
        });
    }

    async logActivityCompany(params: {
        booking_id: string;
        companyId?: string;
        driverId?: string;
        action: string;
        resource?: string;
        description?: string;
        payload?: any;
    }) {
        const { booking_id, companyId, driverId, action, resource, description, payload } = params;

        let status = this.activityModel.create({
            booking_id,
            companyId,
            driverId,
            action,
            resource,
            description,
            payload,
        });
    }


    async getAllActivities() {
        return this.activityModel.find().sort({ createdAt: -1 }).exec(); // optional: latest first
    }

    async getAllBookingActivities(booking_id: any): Promise<any> {
        return this.activityModel.find({
            booking_id: booking_id, action: { $ne: "WALLET_ADD" }
        }).sort({ createdAt: -1 }).populate('userId driverId').lean().exec();
    }

}
