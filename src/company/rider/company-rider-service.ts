import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { DbService } from 'src/db/db.service';
import { BlockUnblockRiderDto, CreateCompanyClientDto, CreateCompanyRiderDto, ListCompanyRiderDto, UpdateCompanyRiderDto } from '../dto/update-company.dto';
import { CommonService } from 'src/common/common.service';

@Injectable()
export class CompanyRiderService {
    constructor(
        private readonly model: DbService,
        private readonly commonService: CommonService,
    ) { }

    private createClientId(): string {
        const timestamp = Date.now().toString().slice(-5);
        const random = Math.floor(10 + Math.random() * 90);
        return `CLIENT-${timestamp}${random}`;
    }

    async createCompanyRider(req: any, data: CreateCompanyRiderDto) {
        try {
            const { _id: companyId } = req.user;

            let user = await this.model.customers.findOne({
                country_code: data.country_code,
                phone: data.phone,
                is_deleted: false
            });

            const company = await this.model.CompanyModel.findOne({ _id: companyId }, { name: 1 });

            if (!user) {
                throw new HttpException(
                    {
                        error_code: "USER_NOT_FOUND",
                        error_description: "The employee must be registered on the Utrav app before being added."
                    },
                    HttpStatus.BAD_REQUEST
                );

                // user = await this.model.customers.create({
                //     name: data.name,
                //     country_code: data.country_code,
                //     phone: data.phone,
                //     is_active: true,
                //     is_phone_verify: true,
                //     client_id: this.createClientId(),
                // });
            }

            const is_associated_with_other = await this.model.CompanyRiderModel.findOne({
                user: new Types.ObjectId(user._id),
                is_deleted: false
            });

            if (is_associated_with_other && is_associated_with_other.company.toString() !== companyId.toString()) {
                throw new HttpException(
                    {
                        error_code: "USER_ALREADY_ASSOCIATED",
                        error_description: "This user is already associated with another company."
                    },
                    HttpStatus.BAD_REQUEST
                );
            }

            if (is_associated_with_other && is_associated_with_other.company.toString() === companyId.toString()) {
                throw new HttpException(
                    {
                        error_code: "USER_ALREADY_ASSOCIATED",
                        error_description: "This user is already associated with your company."
                    },
                    HttpStatus.BAD_REQUEST
                );
            }

            const payload = {
                user: new Types.ObjectId(user._id),
                company: companyId,
                // employee_id: data.employee_id || null,
                department: data.department || null,
                credit_limit: {
                    day: data.credit_limit_day || 0,
                    week: data.credit_limit_week || 0
                },
            };

            const rider = await this.model.CompanyRiderModel.create(payload);

            if (rider) {
                const fcm_token = await this.model.sessions.findOne({
                    user_id: user?._id,
                });

                const pushData = {
                    title: `Corporate Ride Access Enabled`,
                    message: `You have been assigned as a corporate rider for ${company?.name}. You may now place bookings under the corporate account.`,
                };

                const data_push = {
                    type: 'assign_as_rider_under_corporate',
                    title: `Corporate Access Enabled`,
                    body: `You are now authorized to book rides under ${company?.name}.`,
                };

                await this.commonService.send_notification(
                    pushData,
                    fcm_token.fcm_token,
                    data_push,
                );

            }

            return {
                message: "Company rider created successfully",
                data: rider
            };

        } catch (error) {
            throw error;
        }
    }


    async updateCompanyRider(id: string, data: UpdateCompanyRiderDto) {
        try {
            const rider = await this.model.CompanyRiderModel.findOne({
                _id: id,
                is_deleted: false
            });

            if (!rider) {
                throw new HttpException(
                    {
                        error_code: "RIDER_NOT_FOUND",
                        error_description: "Rider does not exist."
                    },
                    HttpStatus.BAD_REQUEST
                );
            }

            const updatePayload: any = {};

            if (data.employee_id) updatePayload.employee_id = data.employee_id;
            if (data.department) updatePayload.department = data.department;

            if (data.credit_limit_day !== undefined || data.credit_limit_week !== undefined) {
                updatePayload.credit_limit = {
                    day: data.credit_limit_day ?? rider.credit_limit.day,
                    week: data.credit_limit_week ?? rider.credit_limit.week,
                };
                updatePayload.credit_limit_left = {
                    day: data.credit_limit_day ?? rider.credit_limit.day,
                    week: data.credit_limit_week ?? rider.credit_limit.week,
                };
            }

            const updated = await this.model.CompanyRiderModel.findByIdAndUpdate(
                id,
                { $set: updatePayload },
                { new: true }
            ).lean();

            return {
                message: "Rider updated successfully",
                data: updated
            };

        } catch (error) {
            throw error;
        }
    }

    async getCompanyRiderList(req: any, query: any) {
        try {
            const { _id: companyId } = req.user;
            const { search = "", page = 1, limit = 10 } = query;

            const skip = (page - 1) * limit;

            const searchFilter = search
                ? {
                    $or: [
                        { employee_id: { $regex: search, $options: 'i' } },
                        { department: { $regex: search, $options: 'i' } },
                    ]
                }
                : {};

            const filter = {
                company: companyId,
                is_deleted: false,
                ...searchFilter,
            };

            const [list, total] = await Promise.all([
                this.model.CompanyRiderModel.find(filter)
                    .populate("user", "name email country_code phone")
                    .skip(skip)
                    .limit(Number(limit))
                    .sort({ created_at: -1 })
                    .lean(),

                this.model.CompanyRiderModel.countDocuments(filter),
            ]);

            return {
                message: "Company riders fetched successfully",
                data: list,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit),
                }
            };

        } catch (error) {
            throw error;
        }
    }

    async blockUnblockCompanyRider(id: string, data: BlockUnblockRiderDto
    ) {
        try {
            const rider = await this.model.CompanyRiderModel.findOne({
                _id: id,
                is_deleted: false
            });

            if (!rider) {
                throw new HttpException(
                    {
                        error_code: "RIDER_NOT_FOUND",
                        error_description: "Rider does not exist."
                    },
                    HttpStatus.BAD_REQUEST
                );
            }

            if (data.is_active === false && !data.reason) {
                throw new HttpException(
                    {
                        error_code: "BLOCK_REASON_REQUIRED",
                        error_description: "Reason is required when blocking rider."
                    },
                    HttpStatus.BAD_REQUEST
                );
            }

            const updatePayload: any = {
                is_active: data.is_active
            };

            if (!data.is_active) {
                updatePayload.block_reason = data.reason;
            } else {
                updatePayload.block_reason = null;
            }

            const updated = await this.model.CompanyRiderModel.findByIdAndUpdate(
                id,
                { $set: updatePayload },
                { new: true }
            ).lean();

            return {
                message: data.is_active ? "Rider unblocked successfully" : "Rider blocked successfully",
                data: updated
            };

        } catch (error) {
            throw error;
        }
    }

    async deleteCompanyRider(id: string, req: any) {
        try {
            const { _id: companyId } = req.user;

            const rider = await this.model.CompanyRiderModel.findOneAndUpdate(
                {
                    _id: id,
                    company: companyId,
                    is_deleted: false
                },
                {
                    $set: {
                        is_deleted: true,
                        is_active: false
                    }
                },
                { new: true }
            );

            if (!rider) {
                return {
                    message: "Rider not found",
                    data: {}
                };
            }

            return {
                message: "Rider deleted successfully",
                data: rider
            };

        } catch (error) {
            return {
                message: error.message || "Something went wrong",
                data: {}
            };
        }
    }

    async getRiderById(id: string) {
        try {
            const data = await this.model.CompanyRiderModel.findOne({
                _id: new Types.ObjectId(id),
                is_deleted: false,
            })
                .populate("user", "name email country_code phone")
                .lean();

            if (!data) {
                throw new HttpException(
                    {
                        error_code: "RIDER_NOT_FOUND",
                        error_description: "Rider does not exist."
                    },
                    HttpStatus.BAD_REQUEST
                );
            }
            return {
                message: "Rider found successfully",
                data: data
            };

        } catch (error) {
            throw error;
        }
    }

}
