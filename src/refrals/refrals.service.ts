import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateReferralConfigDto, PaginationAdminListDto, PaginationDto } from './dto/create-refral.dto';
import { DbService } from 'src/db/db.service';
import { CommonService } from 'src/common/common.service';
import * as moment from 'moment';
import { NotificationDto } from 'src/admin/dto/admin.dto';

@Injectable()
export class RefralsService {
    constructor(
        private readonly model: DbService,
        private readonly commonService: CommonService
    ) { }

    async generateRefCode() {
        try {
            return Math.floor(1000 + Math.random() * 9000);
        } catch (error) {
            throw error;
        }
    }

    async create(createRefralDto: CreateReferralConfigDto) {
        try {
            let generateRefCode = await this.generateRefCode();
            let createRefral = await this.model.Refrals.create({ ...createRefralDto, is_active: true, created_at: moment().utc().valueOf(), camp_code: generateRefCode });
            await this.model.Refrals.updateMany({ _id: { $ne: createRefral._id } }, { is_active: false });
            return { message: "Refral create successfully." }
        }
        catch (error) {
            throw error;
        }
    }

    // FIND ALL
    async findAll(dto: PaginationAdminListDto) {
        let options = await this.commonService.set_options(dto.page, dto.limit);
        let query = {
            type: "DRIVER"
        }
        if (dto.type == "customer") query.type = "CUSTOMER";
        let data = await this.model.Refrals.find(query, { __v: 0 }, options).sort({ created_at: -1 })
        let count = await this.model.Refrals.countDocuments(query);

        const drivers_count = await this.model.Refrals.countDocuments({ type: "DRIVER" });
        const customers_count = await this.model.Refrals.countDocuments({ type: "CUSTOMER" });
        return { data: data, count: count, drivers_count, customers_count };
    }

    // FIND ONE
    async findOne(id: string) {
        const referral = await this.model.Refrals.findById(id);
        if (!referral) throw new NotFoundException('Referral not found');
        return { data: referral };
    }

    // SET ACTIVE
    async setActive(id: string) {
        const target = await this.model.Refrals.findById(id);
        if (!target) throw new NotFoundException('Referral not found');
        await this.model.Refrals.updateMany({ type: target.type }, { is_active: false });
        let message = 'Referral marked as inactive.'
        if (!target.is_active) {
            await this.model.Refrals.findByIdAndUpdate(id, { is_active: true });
            message = 'Referral marked as active.'
        }
        return { message };
    }


    fetchDiffInDays = async (timestampMs) => {
        try {
            const today = moment().startOf('day'); // current date at midnight
            const targetDate = moment(timestampMs).startOf('day'); // provided date at midnight

            return today.diff(targetDate, 'days'); // can be positive or negative
        }
        catch (error) {
            throw error;
        }
    }

    addDaysToDate = async (timestampMs, numberOfDays) => {
        try {
            const updatedDate = moment(timestampMs).add(numberOfDays, 'days');
            return updatedDate.valueOf(); // return as timestamp in milliseconds
        } catch (error) {
            throw error;
        }
    }

    async fetchReferrals(user_id, scope, query: PaginationDto) {
        try {
            let { page, limit } = query;
            let projections = { first_name: 1, name: 1, last_name: 1, referral_code: 1, referral_id: 1, created_at: 1 };
            let option = await this.commonService.set_options(page, limit);
            if (scope == "customer") {
                let fetchcustomer = await this.model.customers.findOne({ _id: user_id }).populate('referral_id');
                let query = { applied_referral_code: fetchcustomer.referral_code, is_deleted: false }
                let fetchUsers = await this.model.customers.find(query, projections, option).populate({ path: 'referral_id', select: "cus_ref_amount cus_ref_cond_no no_of_days_for_cus created_at" });

                const usersWithBookingCounts = await Promise.all(
                    fetchUsers.map(async (user: any) => {
                        const bookingCount = await this.model.booking.find({
                            customer_id: user?._id,
                            booking_status: 'completed',
                        }).sort({ _id: -1 }).limit(user?.referral_id?.cus_ref_cond_no);
                        let { status, valid_upto, completed_at, pending_no_of_days, expired_at } = await this.fetchRefralStatusAndDatesForCustomer(user, bookingCount);
                        return {
                            ...user, // if it's a Mongoose document
                            total_number_of_bookings: bookingCount?.length,
                            status,
                            valid_upto,
                            completed_at,
                            pending_no_of_days,
                            expired_at,
                        };
                    })
                );
                let count = await this.model.customers.countDocuments(query);
                return { data: usersWithBookingCounts, count }
            }
            if (scope == "driver") {
                let fetchcustomer = await this.model.drivers.findOne({ _id: user_id }).populate('referral_id');
                let query = { applied_referral_code: fetchcustomer.referral_code, is_deleted: false }
                let fetchUsers = await this.model.drivers.find(query, projections, option).populate({ path: 'referral_id', select: "driver_ref_amount driver_ref_cond_no no_of_days_for_driver" });
                const usersWithBookingCounts = await Promise.all(
                    fetchUsers.map(async (user: any) => {

                        const bookingCount = await this.model.booking.find({
                            driver_id: user._id,
                            booking_status: 'completed',
                        }).sort({ _id: -1 }).limit(user?.referral_id?.driver_ref_cond_no);;
                        let { status, valid_upto, completed_at, pending_no_of_days, expired_at } = await this.fetchRefralStatusAndDatesForDrivers(user, bookingCount);
                        return {
                            ...user, // if it's a Mongoose document
                            total_number_of_bookings: bookingCount?.length,
                            status,
                            valid_upto,
                            completed_at,
                            pending_no_of_days,
                            expired_at,
                        };
                    })
                );
                let count = await this.model.drivers.countDocuments(query);
                return { data: usersWithBookingCounts, count }
            }
        }
        catch (error) {
            throw error;
        }
    }

    fetchRefralStatusAndDatesForCustomer = async (user, bookingCount) => {
        try {
            let status = "PENDING";
            let valid_upto = null;
            let pending_no_of_days = null;
            let completed_at = null;
            let expired_at = await this.addDaysToDate(user?.created_at, user?.referral_id?.no_of_days_for_cus);
            let numberOfDays = await this.fetchDiffInDays(user?.created_at);

            if (user?.referral_id?.no_of_days_for_cus >= numberOfDays) {

                if (bookingCount?.length >= user?.referral_id?.cus_ref_cond_no) {
                    status = "COMPLETED"
                    completed_at = bookingCount[0].created_at;
                } else {
                    status = "PENDING";
                    pending_no_of_days = user?.referral_id?.no_of_days_for_cus - numberOfDays;
                    valid_upto = await this.addDaysToDate(user?.created_at, user?.referral_id?.no_of_days_for_cus)
                }
            }
            if (user?.referral_id?.no_of_days_for_cus < numberOfDays) {
                if (bookingCount?.length >= user?.referral_id?.cus_ref_cond_no) {
                    status = "COMPLETED"
                    completed_at = bookingCount[0].created_at;
                } {
                    status = "EXPIRED"
                }
            }
            return {
                status,
                valid_upto,
                pending_no_of_days,
                completed_at,
                expired_at,
            }
        } catch (error) {
            throw error;
        }
    }

    fetchRefralStatusAndDatesForDrivers = async (user, bookingCount) => {
        try {
            let status = "PENDING";
            let valid_upto = null;
            let pending_no_of_days = null;
            let completed_at = null;
            let expired_at = null;
            let numberOfDays = await this.fetchDiffInDays(user?.created_at);
            if (user?.referral_id?.no_of_days_for_driver >= numberOfDays) {
                if (bookingCount?.length >= user.referral_id?.driver_ref_cond_no) {
                    status = "COMPLETED"
                    completed_at = bookingCount[0].created_at;
                } else {
                    status = "PENDING";
                    pending_no_of_days = user?.referral_id?.no_of_days_for_driver - numberOfDays;
                    valid_upto = await this.addDaysToDate(user?.created_at, user?.referral_id?.no_of_days_for_driver)
                }
            }
            if (user?.referral_id?.no_of_days_for_driver < numberOfDays) {
                if (bookingCount?.length >= user?.referral_id?.driver_ref_cond_no) {
                    status = "COMPLETED"
                    completed_at = bookingCount[0].created_at;
                } {
                    expired_at = await this.addDaysToDate(user?.created_at, user?.referral_id?.no_of_days_for_driver)
                    status = "EXPIRED"
                }
            }
            return {
                status,
                valid_upto,
                pending_no_of_days,
                completed_at,
                expired_at,
            }
        } catch (error) {
            throw error;
        }
    }
}
