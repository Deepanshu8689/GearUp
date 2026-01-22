import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { CommonService } from 'src/common/common.service';
import { DbService } from 'src/db/db.service';
import { AcceptOrRejectBookingDto, AddDriverDto, EditEmailPhoneDto, EditvehicleDetailDto, ForgotPasswordDto, ForgotPasswordSendOtpDto, ForgotPasswordVerifyOtpDto, SignInDto, UpdateFleetStatusDto, VerifyOtpDto } from './dto/fleet.dto';
import * as bcrypt from 'bcrypt';
import { UsersType } from 'src/auth/role/user.role';
import * as moment from 'moment';
import { FleetAggregation } from './fleet.aggregation';
import { HttpStatusCode } from 'axios';
import { FleetStatus, ServiceTypeForDrivers } from './schema/fleet.schema';
import { BookingStatus, BookingType, CommissionType } from 'src/booking/schema/booking.schema';
import { BookingActivites } from 'src/activity/activity-Schema';
import { DriverListOnDispatcherForAssignDto } from 'src/booking/dto/booking.dto';
import { Types } from 'mongoose';
import { ActivityService } from 'src/activity/activity.service';
import { status, VehicleDetailsOwner } from 'src/driver/schema/vehicle-detail.schema';
import { vehicleDetailDto } from 'src/driver/dto/driver.dto';
import { OwnerType } from 'src/vehicle/schema/vehicle-assignment.schema';
import { PayoutType } from 'src/configuration/schema/app-configuration.schema';
import { PaginationDto } from 'src/fleet-pass/dto/create-payout-subscription.dto';
import { CentralPointStatus } from 'src/service-location/schema/services-area.schema';
import * as Handlebars from 'handlebars';

enum FleetUpdateStatus {
    Approve = "approve",
    Reject = "reject",
    Block = "block",
    Unblock = "unblock"
}

@Injectable()
export class FleetService {

    constructor(
        private readonly model: DbService,
        private readonly jwtService: JwtService,
        private readonly commonService: CommonService,
        private readonly fleetAggregation: FleetAggregation,
        private readonly activityService: ActivityService
    ) { }

    async signup(signUpDto) {
        try {

            if (!signUpDto.email || !signUpDto.phone || !signUpDto.password || !signUpDto.name) {
                throw new HttpException(
                    {
                        error_code: 'INVALID_DATA',
                        error_description: 'All feilds are required.',
                    },
                    HttpStatus.BAD_REQUEST,
                );
            }

            const isEmailAlreadyExist = await this.model.Fleet.findOne({
                $or: [
                    {
                        email: String(signUpDto.email).toLowerCase()
                    },
                    {
                        temp_email: String(signUpDto.email).toLowerCase()
                    }
                ],
                status: {
                    $nin: [FleetStatus.DELETED]
                }
            }).lean();

            const isEmailAlreadyExistInAdmin = await this.model.admin.findOne({
                email: String(signUpDto.email).toLowerCase(),
                // is_deleted: false
            }).lean();

            if (isEmailAlreadyExist || isEmailAlreadyExistInAdmin) {
                throw new HttpException(
                    {
                        error_code: 'EMAIL_ALREADY_EXIST',
                        error_description: 'Another user already exist with this email.',
                    },
                    HttpStatus.BAD_REQUEST,
                );
            }

            const isPhoneAlreadyExist = await this.model.Fleet.findOne({
                $or: [
                    {
                        phone: signUpDto.phone,
                        country_code: signUpDto.country_code
                    },
                    {
                        temp_phone: signUpDto.phone,
                        country_code: signUpDto.country_code
                    }
                ],
                status: {
                    $nin: [FleetStatus.DELETED]
                }
            }).lean();

            const isPhoneAlreadyExistInAdmin = await this.model.admin.findOne({
                phone: signUpDto.phone,
                country_code: signUpDto.country_code,
                // is_deleted: false
            }).lean();

            if (isPhoneAlreadyExist || isPhoneAlreadyExistInAdmin) {
                throw new HttpException(
                    {
                        error_code: 'PHONE_ALREADY_EXIST',
                        error_description: 'Another user already exist with this phone.',
                    },
                    HttpStatus.BAD_REQUEST,
                );
            }


            const hashedPassword = bcrypt.hashSync(signUpDto.password, 10);

            const emailOtp = "1234";
            const phoneOtp = "1234";

            const serviceAreas = signUpDto.locations?.map((location) => ({
                service_area: new Types.ObjectId(location),
                isActive: true
            })) || [];

            console.log("serviceAwewsss", serviceAreas)

            const fleet = await this.model.Fleet.create({
                temp_email: String(signUpDto.email).toLowerCase(),
                password: hashedPassword,
                name: signUpDto.name,
                temp_phone: signUpDto.phone,
                type: UsersType.Fleet,
                locations: serviceAreas,
                payout_mode: signUpDto.payout_mode,
                selected_payout_mode: signUpDto.payout_mode,
                is_active: true,
                is_deleted: false,
                email_otp: emailOtp,
                phone_otp: phoneOtp,
                email_otp_expiry: moment().add(5, 'minutes').valueOf(),
                phone_otp_expiry: moment().add(5, 'minutes').valueOf(),
                image: signUpDto.image,
                country_code: signUpDto.country_code
            });

            this.commonService.sent_email_verify_mail(
                fleet,
                emailOtp,
                signUpDto,
                UsersType.Fleet
            );

            const token = this.jwtService.sign({
                user_id: fleet._id,
                scope: UsersType.Fleet,
                type: UsersType.Fleet,
                purpose: "register"
            });

            return {
                data: fleet,
                message: 'Fleet signed up successfully.',
                token
            };

        } catch (error) {
            console.log('error', error);
            throw error;
        }
    }

    async editEmailOrPhoneInSignup(editEmailPhoneDto: EditEmailPhoneDto, fleetId: string): Promise<any> {

        try {

            const fleet = await this.model.Fleet.findOne({
                _id: fleetId,
                status: {
                    $nin: [FleetStatus.BLOCK, FleetStatus.DELETED]
                }
            }).lean();

            if (!fleet) {
                throw new HttpException(
                    {
                        error_code: 'FLEET_NOT_FOUND',
                        error_description: 'Fleet not found.',
                    },
                    HttpStatus.NOT_FOUND,
                );
            }

            let updateData = {};

            if (editEmailPhoneDto.type === 'email') {

                if (fleet.email && !fleet.temp_email) {
                    throw new HttpException(
                        {
                            error_code: 'EMAIL_ALREADY_VERIFIED',
                            error_description: 'Email already verified.',
                        },
                        HttpStatus.BAD_REQUEST,
                    );
                }

                const otp = "1234";

                const tempEmail = editEmailPhoneDto.value ? editEmailPhoneDto.value : editEmailPhoneDto.value;

                updateData = {
                    temp_email: tempEmail,
                    email_otp: otp,
                    email_otp_expiry: moment().add(5, 'minutes').valueOf()
                }


                this.commonService.sent_email_verify_mail(
                    fleet,
                    otp,
                    {
                        email: tempEmail
                    },
                    UsersType.Fleet
                );

            } else {

                if (fleet.phone && !fleet.temp_phone) {
                    throw new HttpException(
                        {
                            error_code: 'PHONE_ALREADY_VERIFIED',
                            error_description: 'Phone already verified.',
                        },
                        HttpStatus.BAD_REQUEST,
                    );
                }

                const otp = "1234";

                const tempPhone = editEmailPhoneDto.value ? editEmailPhoneDto.value : editEmailPhoneDto.value;

                updateData = {
                    temp_phone: tempPhone,
                    country_code: editEmailPhoneDto.country_code,
                    phone_otp: otp,
                    phone_otp_expiry: moment().add(5, 'minutes').valueOf()
                };

            }

            const updatedFleet = await this.model.Fleet.findOneAndUpdate(
                {
                    _id: fleet?._id
                },
                {
                    $set: updateData
                },
                {
                    new: true
                }
            );

            return {
                data: updatedFleet,
                message: 'OTP resent successfully.'
            };

        } catch (error) {

            throw error;

        }

    }


    async FleetChangePassword(body, id: string) {
        try {
            const data = await this.model.Fleet.findOne({ _id: id });
            const is_password_valid = await bcrypt.compare(
                body.current_password,
                data.password,
            );
            if (is_password_valid) {
                let password = await bcrypt.hash(body.new_password, 10);
                const update_password = await this.model.Fleet.updateOne(
                    { _id: id },
                    { password: password },
                );
                return { message: 'Password update successfully' };
            } else {
                throw new HttpException(
                    {
                        error_code: 'Incorrect current password',
                        error_description: 'Incorrect current password',
                    },
                    HttpStatus.BAD_REQUEST,
                );
            }
        } catch (error) {
            throw error;
        }
    }

    async verifyOtp(verifyOtpDto: VerifyOtpDto, fleetId: string): Promise<any> {

        try {

            console.log("fleetId", fleetId)

            const fleet = await this.model.Fleet.findOne({
                _id: fleetId,
                status: {
                    $nin: [FleetStatus.BLOCK, FleetStatus.DELETED]
                }
            }).lean();

            console.log("fleet", fleet)

            if (!fleet) {
                throw new HttpException(
                    {
                        error_code: 'FLEET_NOT_FOUND',
                        error_description: 'Fleet not found.',
                    },
                    HttpStatus.NOT_FOUND,
                );
            }

            let isOtpValid = false;
            let isOtpMatched = false;

            console.log("type", verifyOtpDto.type)

            if (verifyOtpDto.type === 'email') {

                if (fleet.email && !fleet.temp_email) {
                    throw new HttpException(
                        {
                            error_code: 'EMAIL_ALREADY_VERIFIED',
                            error_description: 'Email already verified.',
                        },
                        HttpStatus.BAD_REQUEST,
                    );
                }

                isOtpValid = fleet.email_otp_expiry >= moment().valueOf();
                isOtpMatched = fleet.email_otp === verifyOtpDto.otp;

            } else {

                if (fleet.phone && !fleet.temp_phone) {
                    throw new HttpException(
                        {
                            error_code: 'PHONE_ALREADY_VERIFIED',
                            error_description: 'Phone already verified.',
                        },
                        HttpStatus.BAD_REQUEST,
                    );
                }

                isOtpValid = fleet.phone_otp_expiry >= moment().valueOf();
                isOtpMatched = fleet.phone_otp === verifyOtpDto.otp;

            }

            console.log("isOtpValid", isOtpValid)
            console.log("isOtpMatched", isOtpMatched)

            if (!isOtpValid) {
                throw new HttpException(
                    {
                        error_code: 'OTP_EXPIRED',
                        error_description: 'OTP expired.',
                    },
                    HttpStatus.BAD_REQUEST,
                );
            }

            if (!isOtpMatched) {
                throw new HttpException(
                    {
                        error_code: 'OTP_MISMATCH',
                        error_description: 'Invalid OTP.',
                    },
                    HttpStatus.BAD_REQUEST,
                );
            }

            let updateData = {};

            if (verifyOtpDto.type === 'email') {

                updateData = {
                    email: fleet?.temp_email,
                    temp_email: null,
                    email_otp: null,
                    email_otp_expiry: 0,
                    is_email_verify: true
                }

            } else {

                updateData = {
                    phone: fleet?.temp_phone,
                    temp_phone: null,
                    phone_otp: null,
                    phone_otp_expiry: 0,
                    is_phone_verify: true
                }

            }

            console.log("updateData", updateData)

            await this.model.Fleet.findOneAndUpdate(
                {
                    _id: fleet?._id
                },
                {
                    $set: updateData
                },
                {
                    new: true
                }
            );

            return {
                data: fleet,
                message: 'OTP verified successfully.'
            };

        } catch (error) {

            throw error;

        }

    }

    async resendOtp(verifyOtpDto: VerifyOtpDto, fleetId: string): Promise<any> {

        try {

            const fleet = await this.model.Fleet.findOne({
                _id: fleetId,
                status: {
                    $nin: [FleetStatus.BLOCK, FleetStatus.DELETED]
                }
            }).lean();

            if (!fleet) {
                throw new HttpException(
                    {
                        error_code: 'FLEET_NOT_FOUND',
                        error_description: 'Fleet not found.',
                    },
                    HttpStatus.NOT_FOUND,
                );
            }

            let updateData = {};

            if (verifyOtpDto.type === 'email') {

                if (fleet.email && !fleet.temp_email) {
                    throw new HttpException(
                        {
                            error_code: 'EMAIL_ALREADY_VERIFIED',
                            error_description: 'Email already verified.',
                        },
                        HttpStatus.BAD_REQUEST,
                    );
                }

                const otp = "1234";

                updateData = {
                    email_otp: otp,
                    email_otp_expiry: moment().add(5, 'minutes').valueOf()
                }


                this.commonService.sent_email_verify_mail(
                    fleet,
                    otp,
                    {
                        email: fleet?.temp_email
                    },
                    UsersType.Fleet
                );

            } else {

                if (fleet.phone && !fleet.temp_phone) {
                    throw new HttpException(
                        {
                            error_code: 'PHONE_ALREADY_VERIFIED',
                            error_description: 'Phone already verified.',
                        },
                        HttpStatus.BAD_REQUEST,
                    );
                }

                const otp = "1234";

                updateData = {
                    phone_otp: otp,
                    phone_otp_expiry: moment().add(5, 'minutes').valueOf()
                }

            }

            await this.model.Fleet.findOneAndUpdate(
                {
                    _id: fleet?._id
                },
                {
                    $set: updateData
                },
                {
                    new: true
                }
            );

            return {
                data: fleet,
                message: 'OTP resent successfully.'
            };

        } catch (error) {


        }

    }

    async updateFleetCommission(id: string, commission: number) {

        try {

            const fleet = await this.model.Fleet.findByIdAndUpdate(id, { commission_percentage: commission }, { new: true });

            if (!fleet) {
                throw new HttpException(
                    {
                        error_code: 'FLEET_NOT_FOUND',
                        error_description: 'Fleet not found',
                    },
                    HttpStatus.NOT_FOUND,
                );
            }

            return {
                data: fleet,
                message: "Commission updated successfully"
            };

        } catch (error) {

            throw error;

        }

    }

    async forgotPasswordSendOtp(forgotPasswordDto: ForgotPasswordSendOtpDto): Promise<any> {

        try {

            const fleet = await this.model.Fleet.findOne({
                email: String(forgotPasswordDto.email).toLowerCase(),
                status: {
                    $nin: [FleetStatus.DELETED]
                }
            }).lean();

            if (!fleet) {
                throw new HttpException(
                    {
                        error_code: 'FLEET_NOT_FOUND',
                        error_description: 'Fleet not found.',
                    },
                    HttpStatus.NOT_FOUND,
                );
            }

            // const otp = await this.commonService.generateOtp();
            const otp = "1234";

            await this.model.Fleet.findOneAndUpdate(
                {
                    _id: fleet?._id
                },
                {
                    $set: {
                        email_otp: String(otp),
                        email_otp_expiry: moment().add(5, 'minutes').valueOf()
                    }
                }
            );

            this.commonService.sent_email_verify_mail(
                fleet,
                otp,
                {
                    email: fleet?.email || fleet?.temp_email
                },
                {
                    scope: UsersType.Fleet
                }
            );

            return {
                message: 'OTP sent successfully.'
            };

        } catch (error) {

            throw error;

        }

    }

    async forgotPasswordVerifyOtp(verifyOtpDto: ForgotPasswordVerifyOtpDto): Promise<any> {

        try {

            const fleet = await this.model.Fleet.findOne({
                email: String(verifyOtpDto.email).toLowerCase(),
                status: {
                    $nin: [FleetStatus.DELETED]
                }
            }).lean();

            if (!fleet) {
                throw new HttpException(
                    {
                        error_code: 'FLEET_NOT_FOUND',
                        error_description: 'Fleet not found.',
                    },
                    HttpStatus.NOT_FOUND,
                );
            }

            const isOtpValid = fleet.email_otp_expiry >= moment().valueOf();
            const isOtpMatched = fleet.email_otp === verifyOtpDto.otp;

            if (!isOtpValid) {
                throw new HttpException(
                    {
                        error_code: 'OTP_EXPIRED',
                        error_description: 'OTP expired.',
                    },
                    HttpStatus.BAD_REQUEST,
                );
            }

            if (!isOtpMatched) {
                throw new HttpException(
                    {
                        error_code: 'OTP_MISMATCH',
                        error_description: 'Invalid OTP.',
                    },
                    HttpStatus.BAD_REQUEST,
                );
            }

            return {
                message: 'OTP verified successfully.'
            };

        } catch (error) {

            throw error;

        }

    }

    async login(signInDto: SignInDto): Promise<any> {

        try {

            const fetch_fleet = await this.model.Fleet.findOne({
                $or: [
                    {
                        email: String(signInDto.email).toLowerCase(),
                    },
                    {
                        temp_email: String(signInDto.email).toLowerCase(),
                    }
                ],
                type: {
                    $in: [
                        UsersType.Fleet,
                        UsersType.FleetStaff
                    ]
                },
                status: {
                    $ne: FleetStatus.DELETED
                }
            }).lean();

            if (fetch_fleet) {

                const isPasswordValid = await bcrypt.compare(
                    signInDto.password,
                    fetch_fleet.password,
                );

                if (isPasswordValid) {

                    if (fetch_fleet.is_email_verify && fetch_fleet.is_phone_verify) {
                        if (fetch_fleet.status === FleetStatus.REQUESTED) {
                            throw new HttpException(
                                {
                                    error_code: 'ACCOUNT_REQUESTED',
                                    error_description:
                                        'Your account is under verification. Please contact Admin',
                                    reason: fetch_fleet.rejection_reason
                                },
                                HttpStatus.BAD_REQUEST,
                            );
                        } else if (fetch_fleet.status === FleetStatus.REJECTED) {
                            throw new HttpException(
                                {
                                    error_code: 'ACCOUNT_REJECTED',
                                    error_description:
                                        'Your account is rejected. Please contact Admin',
                                    reason: fetch_fleet.rejection_reason
                                },
                                HttpStatus.BAD_REQUEST,
                            );
                        } else if (fetch_fleet.status === FleetStatus.BLOCK) {
                            throw new HttpException(
                                {
                                    error_code: 'ACCOUNT_BLOCKED',
                                    error_description:
                                        'Your account is blocked. Please contact Admin',
                                    reason: fetch_fleet.block_reason
                                },
                                HttpStatus.BAD_REQUEST,
                            );
                        }

                        const isStaffFleet = fetch_fleet.type === UsersType.FleetStaff;

                        if (isStaffFleet) {

                            const rootFleet = await this.model.Fleet.findOne({
                                _id: fetch_fleet.owner,
                                status: {
                                    $ne: FleetStatus.DELETED
                                }
                            }).lean();

                            if (!rootFleet) {
                                throw new HttpException(
                                    {
                                        error_code: 'ROOT_FLEET_NOT_FOUND',
                                        error_description: 'Root fleet not found.',
                                    },
                                    HttpStatus.NOT_FOUND,
                                );
                            } else if (rootFleet.status === FleetStatus.BLOCK) {
                                throw new HttpException(
                                    {
                                        error_code: 'ROOT_FLEET_BLOCKED',
                                        error_description: 'Root fleet is blocked.',
                                    },
                                    HttpStatus.BAD_REQUEST,
                                );
                            } else if (rootFleet.status === FleetStatus.REJECTED) {
                                throw new HttpException(
                                    {
                                        error_code: 'ROOT_FLEET_INACTIVE',
                                        error_description: 'Root fleet is deactivated.',
                                    },
                                    HttpStatus.BAD_REQUEST,
                                );
                            }

                        }
                    }

                    const payload = { user_id: fetch_fleet._id, scope: UsersType.admin, type: fetch_fleet.type };

                    const access_token = await this.jwtService.signAsync(payload);

                    console.log(access_token, "------acccesss tokein inadminsrvice")
                    console.log(access_token, "access token");

                    const sessiondata = await this.model.sessions.create({
                        user_id: fetch_fleet._id,
                        token: access_token,
                        scope: payload.scope,
                    });

                    console.log(sessiondata, "------------------sessiondata")

                    const config = await this.model.appConfiguration.findOne().lean();

                    const currency_symbol = this.commonService.getPrefferedCurrencySymbol(config?.currency);

                    return {
                        token: access_token,
                        data: {
                            ...fetch_fleet,
                            currency: config.currency,
                            currency_symbol: currency_symbol,
                            distance_unit: config?.distance_unit
                        },

                    };

                } else {
                    throw new HttpException(
                        {
                            error_code: 'INCORRECT_PASSWORD',
                            error_description: 'Invalid password',
                        },
                        HttpStatus.BAD_REQUEST,
                    );
                }
            } else {
                throw new HttpException(
                    {
                        error_code: 'INVALID_EMAIL',
                        error_description: 'Invalid email',
                    },
                    HttpStatus.BAD_REQUEST,
                );
            }
        } catch (error) {
            console.log('error', error);
            throw error;
        }
    }


    async get_fleet_profile(payload): Promise<any> {
        try {
            console.log(payload.user_id, "payload.user_id")
            const data = await this.model.Fleet.findById({ _id: payload.user_id }).lean();
            const config = await this.model.appConfiguration.findOne().lean();
            const currency_symbol = this.commonService.getPrefferedCurrencySymbol(config?.currency);
            return {
                data: {
                    ...data,
                    is_approve: data?.status === FleetStatus.APPROVED,
                    currency: config.currency,
                    currency_symbol: currency_symbol,
                    distance_unit: config?.distance_unit
                }
            };
        } catch (error) {
            console.log('error', error);
            throw error;
        }
    }

    async getFleetActivePasses(fleetId: string) {

        try {

            const fleet = await this.model.Fleet.findById({ _id: fleetId }).lean();

            if (!fleet) {
                throw new HttpException(
                    {
                        error_code: 'FLEET_NOT_FOUND',
                        error_description: 'Fleet not found',
                    },
                    HttpStatus.NOT_FOUND,
                );
            }

            const allActivePasses = await this.model.FleetSubscription.find({
                isActive: true,
                fleetId: fleetId
            }).populate('passId').lean();

            return {
                passes: allActivePasses
            }

        } catch (error) {

            throw error;

        }

    }

    async get_fleet_details(fleetId: string): Promise<any> {
        try {
            const data = await this.model.Fleet.findById({ _id: fleetId }).lean();
            return {
                data
            };
        } catch (error) {
            console.log('error', error);
            throw error;
        }
    }

    async FindAllwithStatus(body) {
        try {
            let options = await this.commonService.set_options(body.page, body.limit);
            let data_to_aggregate;
            const match = {
                created_at: {
                    $gte: parseInt(body.start_date) || 0,
                    $lte: parseInt(body.end_date) || moment().valueOf()
                },
                type: UsersType.Fleet,
            }

            console.log(match, "<-------match")

            if (body.status === 'request') {
                data_to_aggregate = [
                    await this.fleetAggregation.requestedFleetMatch(match),
                    await this.fleetAggregation.booking_count_lookup(),
                    await this.fleetAggregation.AddField(),
                    await this.fleetAggregation.fillter_data(body.search),
                    await this.fleetAggregation.projectFields(),
                    await this.fleetAggregation.face_set(options),
                ];
            } else if (body.status === 'active') {
                data_to_aggregate = [
                    await this.fleetAggregation._fleetmatch(match),
                    await this.fleetAggregation.booking_count_lookup(),
                    await this.fleetAggregation.AddField(),
                    await this.fleetAggregation.fillter_data(body.search),
                    await this.fleetAggregation.projectFields(),
                    await this.fleetAggregation.face_set(options),
                ];
            } else if (body.status === 'in-active') {
                data_to_aggregate = [
                    await this.fleetAggregation.InActivefleetMatch(match),
                    await this.fleetAggregation.booking_count_lookup(),
                    await this.fleetAggregation.AddField(),
                    await this.fleetAggregation.fillter_data(body.search),
                    await this.fleetAggregation.projectFields(),
                    await this.fleetAggregation.face_set(options),
                ];
            } else if (body.status === 'block') {
                data_to_aggregate = [
                    await this.fleetAggregation.Blockfleetmatch(match),
                    await this.fleetAggregation.booking_count_lookup(),
                    await this.fleetAggregation.AddField(),
                    await this.fleetAggregation.fillter_data(body.search),
                    await this.fleetAggregation.projectFields(),
                    await this.fleetAggregation.face_set(options),
                ];
            } else if (body.status === 'deleted') {
                data_to_aggregate = [
                    await this.fleetAggregation.Deletedfleetmatch(match),
                    await this.fleetAggregation.booking_count_lookup(),
                    await this.fleetAggregation.AddField(),
                    await this.fleetAggregation.fillter_data(body.search),
                    await this.fleetAggregation.projectFields(),
                    await this.fleetAggregation.face_set(options),
                ];
            }

            const request_fleet = await this.model.Fleet.countDocuments({
                status: FleetStatus.REQUESTED, is_email_verify: true, is_phone_verify: true, type: UsersType.Fleet
            });

            const active_fleet = await this.model.Fleet.countDocuments({
                status: FleetStatus.APPROVED, type: UsersType.Fleet
            });
            const in_active_fleet = await this.model.Fleet.countDocuments({
                status: FleetStatus.REJECTED, type: UsersType.Fleet
            });
            const block_fleet = await this.model.Fleet.countDocuments({
                status: FleetStatus.BLOCK, type: UsersType.Fleet
            });
            const deleted_fleet = await this.model.Fleet.countDocuments({
                status: FleetStatus.DELETED, type: UsersType.Fleet
            });

            const data: any = await this.model.Fleet.aggregate(data_to_aggregate);
            console.log('data', data)
            return {
                count: data[0]?.count[0]?.count,
                data: data[0]?.data,
                request_fleet,
                active_fleet,
                in_active_fleet,
                block_fleet,
                deleted_fleet,
            };
        } catch (error) {
            console.log('error', error);
            throw error;
        }
    }

    async FindAllwithStatusAndExport(body) {
        try {
            let data_to_aggregate;
            let options = await this.commonService.set_options(body.page, body.limit);
            const match = {
                created_at: {
                    $gte: parseInt(body.start_date) || 0,
                    $lte: parseInt(body.end_date) || moment().valueOf()
                }
            }

            if (body.status === 'request') {
                data_to_aggregate = [
                    await this.fleetAggregation.requestedFleetMatch(match),
                    await this.fleetAggregation.booking_count_lookup(),
                    await this.fleetAggregation.AddField(),
                    await this.fleetAggregation.fillter_data(body.search),
                    await this.fleetAggregation.projectFields(),
                    await this.fleetAggregation.face_set(options),
                ];
            } else if (body.status === 'active') {
                data_to_aggregate = [
                    await this.fleetAggregation._fleetmatch(match),
                    await this.fleetAggregation.booking_count_lookup(),
                    await this.fleetAggregation.AddField(),
                    await this.fleetAggregation.fillter_data(body.search),
                    await this.fleetAggregation.projectFields(),
                    await this.fleetAggregation.face_set(options),
                ];
            } else if (body.status === 'in-active') {
                data_to_aggregate = [
                    await this.fleetAggregation.InActivefleetMatch(match),
                    await this.fleetAggregation.booking_count_lookup(),
                    await this.fleetAggregation.AddField(),
                    await this.fleetAggregation.fillter_data(body.search),
                    await this.fleetAggregation.projectFields(),
                    await this.fleetAggregation.face_set(options),
                ];
            } else if (body.status === 'block') {
                data_to_aggregate = [
                    await this.fleetAggregation.Blockfleetmatch(match),
                    await this.fleetAggregation.booking_count_lookup(),
                    await this.fleetAggregation.AddField(),
                    await this.fleetAggregation.fillter_data(body.search),
                    await this.fleetAggregation.projectFields(),
                    await this.fleetAggregation.face_set(options),
                ];
            } else if (body.status === 'deleted') {
                data_to_aggregate = [
                    await this.fleetAggregation.Deletedfleetmatch(match),
                    await this.fleetAggregation.booking_count_lookup(),
                    await this.fleetAggregation.AddField(),
                    await this.fleetAggregation.fillter_data(body.search),
                    await this.fleetAggregation.projectFields(),
                    await this.fleetAggregation.face_set(options),
                ];
            }
            const data: any = await this.model.Fleet.aggregate(data_to_aggregate);
            return { count: data[0]?.count[0]?.count, data: data[0]?.data };
        } catch (error) {
            console.log('error', error);
            throw error;
        }
    }

    async updateFleetStatus(updateFleetStatusDto: UpdateFleetStatusDto) {

        try {
            const fleet = await this.model.Fleet.findById(updateFleetStatusDto.id);

            if (!fleet) {
                throw new HttpException({
                    error_code: "FLEET_NOT_FOUND",
                    error_description: "Fleet not found."
                }, HttpStatusCode.BadRequest);
            }

            let updatePayload: Record<string, any> = {};

            switch (updateFleetStatusDto.status) {

                case FleetUpdateStatus.Approve: {

                    updatePayload = {
                        status: FleetStatus.APPROVED,
                        approved_at: moment().valueOf(),
                        reject_reason: null
                    }

                    const template = await this.model.EmailTemplateModel.findOne({
                        name: 'fleet-request-accept',
                    })

                    const language = this.commonService.getUserLanguage(null, fleet);

                    const content = template?.[language] || template?.english;

                    const compiledTemplate = Handlebars.compile(content.body);
                    const htmlToSend = compiledTemplate({
                        fleetName: fleet.name,
                    });

                    const subject = await this.commonService.addProductName(content.subject);

                    this.commonService.sendmail(
                        fleet?.email,
                        subject ||
                        'Welcome to the Utrav Team! Start Earning Today 🚗',
                        null,
                        htmlToSend,
                    );

                    break;

                }

                case FleetUpdateStatus.Reject: {

                    updatePayload = {
                        status: FleetStatus.REJECTED,
                        reject_reason: updateFleetStatusDto.reason
                    }

                    break;

                }

                case FleetUpdateStatus.Block: {

                    updatePayload = {
                        status: FleetStatus.BLOCK,
                        block_reason: updateFleetStatusDto.reason
                    }

                    break;

                }

                case FleetUpdateStatus.Unblock: {

                    updatePayload = {
                        status: FleetStatus.APPROVED,
                        block_reason: null
                    }

                    break;

                }

                default: {

                    throw new HttpException({
                        error_code: "INVALID_STATUS",
                        error_description: "Invalid action."
                    }, HttpStatusCode.BadRequest);

                }

            }

            const updatedFleet = await this.model.Fleet.findOneAndUpdate({ _id: fleet._id }, {
                $set: {
                    ...updatePayload
                }
            },
                {
                    new: true
                });

            return {
                message: "Fleet status updated successfully.",
                data: updatedFleet
            }


        } catch (error) {
            console.log("error in updateFleetStatus", error);
        }

    }

    async dashboard_count(fleet_id: string) {
        try {
            const today = new Date();

            console.log('today', today)

            // ---------- precompute time ranges ----------
            const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
            startOfDay.setHours(0, 0, 0, 0);

            const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
            startOfMonth.setHours(0, 0, 0, 0);

            const startOfYear = new Date(today.getFullYear(), 0, 1);
            startOfYear.setHours(0, 0, 0, 0);

            const startOfWeek = new Date(new Date().setDate(today.getDate() - today.getDay()));
            startOfWeek.setHours(0, 0, 0, 0);
            // ---------- fetch aggregation pipelines in parallel ----------
            const [
                bookingOverallPipe,
                bookingTodayPipe,
                bookingMonthPipe,
                bookingWeekPipe,

                driversOverallPipe,
                driverIdlePipe,
                driverOnRidePipe,
                driverOfflinePipe,

                // earningsOverallPipe,
                // earningsFaceSet,
                // earningsTodayPipe,
                // earningsWeekPipe,
                // earningsMonthPipe,

            ] = await Promise.all([
                this.fleetAggregation.bookingoverallmatchQuery(),
                this.fleetAggregation.bookingTodaymatchQuery(),
                this.fleetAggregation.bookingMonthmatchQuery(),
                this.fleetAggregation.bookingWeekmatchQuery(),

                this.fleetAggregation.DriversoverallmatchQuery(),
                this.fleetAggregation.DriverIdleMatchQuery(),
                this.fleetAggregation.DriverOnRideMatchQuery(),
                this.fleetAggregation.DriverOfflineMatchQuery(),

                // this.fleetAggregation.Earningsoverallmatch(),
                // this.fleetAggregation.face_set_booking(),
                // this.fleetAggregation.TodayEarningMatch(),
                // this.fleetAggregation.weekEarningsoverallmatch(),
                // this.fleetAggregation.monthlyEarningsoverallmatch(),
            ]);

            console.log('bookingOverallPipe')

            // ---------- run aggregates in parallel (use the pipelines retrieved) ----------
            const aggregatePromises = [
                this.model.booking.countDocuments({
                    ...bookingOverallPipe,
                    fleet_id
                }),
                this.model.booking.countDocuments({
                    ...bookingTodayPipe,
                    fleet_id
                }),
                this.model.booking.countDocuments({
                    ...bookingMonthPipe,
                    fleet_id
                }),
                this.model.booking.countDocuments({
                    ...bookingWeekPipe,
                    fleet_id
                }),

                this.model.drivers.countDocuments({
                    ...driversOverallPipe,
                    fleet_id
                }),
                this.model.drivers.countDocuments({
                    ...driverIdlePipe,
                    fleet_id
                }),
                this.model.drivers.countDocuments({
                    ...driverOnRidePipe,
                    fleet_id
                }),
                this.model.drivers.countDocuments({
                    ...driverOfflinePipe,
                    fleet_id
                }),

                // earnings pipelines combine face_set with each earning pipeline (preserve original composition)
                // this.model.payments.aggregate([earningsOverallPipe, earningsFaceSet]),
                // this.model.payments.aggregate([earningsTodayPipe, earningsFaceSet]),
                // this.model.payments.aggregate([earningsWeekPipe, earningsFaceSet]),
                // this.model.payments.aggregate([earningsMonthPipe, earningsFaceSet])
            ];

            console.log('aggregatePromises', aggregatePromises)

            const [
                OverallBooking,
                TodayBooking,
                MonthlyBooking,
                WeeklyBooking,

                Overalldriver,
                Idledriver,
                OnRidedriver,
                Offlinedriver,

                // overallearning,
                // todayearning,
                // weeklyearning,
                // monthlyearning

            ]: any[] = await Promise.all(aggregatePromises);

            // ---------- format response exactly as original ----------
            return {
                OverallBooking: OverallBooking,
                TodayBooking: TodayBooking,
                MonthlyBooking: MonthlyBooking,
                WeeklyBooking: WeeklyBooking,
                Overalldriver: Overalldriver,
                Idledriver: Idledriver,
                OnRidedriver: OnRidedriver,
                Offlinedriver: Offlinedriver,
                overallEarning: 0,
                todayEarning: 0,
                weeklyEarning: 0,
                monthlyEarning: 0,
                // overallEarning: parseFloat(overallearning[0]?.total_earning[0]?.total_earning.toFixed(2)),
                // todayEarning: parseFloat(todayearning[0]?.total_earning[0]?.total_earning.toFixed(2)),
                // weeklyEarning: parseFloat(weeklyearning[0]?.total_earning[0]?.total_earning.toFixed(2)),
                // monthlyEarning: parseFloat(monthlyearning[0]?.total_earning[0]?.total_earning.toFixed(2)),
            };
        } catch (error) {
            throw error;
        }
    }

    //         try {

    //     let query: any = {};

    //     if (body.status === "requested") {
    //         query = { requested_fleet_id: fleetId };
    //     } else if (body?.type === "unassigned" && body?.status === "scheduled") {
    //         query = { fleet_id: fleetId, driver_id: null };
    //     } else if (body?.type === "assigned" && body?.status === "scheduled") {
    //         query = { fleet_id: fleetId, driver_id: { $ne: null } };
    //     }

    //     console.log('query', query, body, 'body')

    //     const created_at = {
    //         $gte: parseInt(body.start_date) || 0,
    //         $lte: parseInt(body.end_date) || Infinity
    //     }

    //     query.schedule_date = created_at;

    //     console.log('query', query)


    //     const page = parseInt(body.page) || 1;
    //     const limit = parseInt(body.limit) || 10;
    //     const skip = (page - 1) * limit;
    //     const data = await this.model.booking
    //         .find(query, {
    //             booking_id: 1,
    //             customer_id: 1,
    //             driver_id: 1,
    //             pickup_address: 1,
    //             total_amount: 1,
    //             created_at: 1,
    //             request_type: 1,
    //             guest_name: 1,
    //             guest_phone: 1,
    //             guest_country_code: 1,
    //             requested_by: 1,
    //             schedule_date: 1,
    //             drop_address: 1
    //         })
    //         .skip(skip)
    //         .limit(limit)
    //         .sort({ created_at: -1 })
    //         .populate('customer_id', 'name')
    //         .populate('driver_id', 'name');

    //     const data_count = await this.model.booking.countDocuments(query);

    //     const active_count = await this.model.booking.countDocuments({
    //         booking_status: BookingStatus.Accept,
    //         fleet_id: fleetId
    //     });
    //     const failed_count = await this.model.booking.countDocuments({
    //         booking_status: BookingStatus.Failed,
    //         fleet_id: fleetId,
    //         created_at: created_at
    //     });

    //     const cancelled_count = await this.model.booking.countDocuments({
    //         booking_status: BookingStatus.Cancelled,
    //         fleet_id: fleetId,
    //         created_at: created_at
    //     });

    //     const completed_count = await this.model.booking.countDocuments({
    //         booking_status: BookingStatus.Completed,
    //         fleet_id: fleetId,
    //         created_at: created_at
    //     });

    //     const schedule_count = await this.model.booking.countDocuments({
    //         booking_type: BookingType.Schedule,
    //         schedule_date: created_at,
    //         fleet_id: fleetId
    //     });

    //     if (body.search) {
    //         const regex = new RegExp(body.search, 'i');
    //         return {
    //             data: data.filter((booking) => regex.test(booking.booking_id)),
    //         };
    //     }
    //     return {
    //         active_count: active_count,
    //         completed_count: completed_count,
    //         cancelled_count: cancelled_count,
    //         failed_count: failed_count,
    //         schedule_count: schedule_count,
    //         count: data_count,
    //         data: data,
    //     };
    // } catch (error) {
    //     console.error('error', error);
    //     throw error;
    // }


    async FleetBookingListing(body, fleetId: string) {

        try {

            let query: any = {};

            if (body.status === "requested") {
                query = { requested_fleet_id: fleetId };
            } else if (body.status === BookingStatus.Accept) {
                query = { booking_status: BookingStatus.Accept, fleet_id: fleetId };
            } else if (body.status === BookingStatus.Completed) {
                query = { booking_status: BookingStatus.Completed, fleet_id: fleetId };
            } else if (body.status === BookingStatus.Failed) {
                query = { booking_status: BookingStatus.Failed, fleet_id: fleetId };
            } else if (body.status === BookingStatus.Cancelled) {
                query = { booking_status: BookingStatus.Cancelled, fleet_id: fleetId };
            } else if (body.status === 'scheduled') {
                if (body?.type == 'assigned') {
                    query = {
                        booking_type: BookingType.Schedule,
                        fleet_id: fleetId,
                        driver_id: { $ne: null },
                        booking_status: {
                            $in: [null, BookingStatus.Accept]
                        }
                    };
                } else if (body?.type == 'unassigned') {
                    query = {
                        booking_type: BookingType.Schedule,
                        fleet_id: fleetId,
                        driver_id: null
                    };
                } else {
                    query = {
                        booking_type: BookingType.Schedule,
                        fleet_id: fleetId,
                        $or: [
                            {
                                driver_id: null,
                            },
                            {
                                driver_id: { $ne: null },
                                booking_status: {
                                    $in: [null, BookingStatus.Accept],
                                },
                            },
                        ],
                    };
                }
            }

            const created_at = {
                $gte: parseInt(body.start_date) || 0,
                $lte: parseInt(body.end_date) || Infinity
            }

            if (body?.status !== BookingStatus.Accept) {
                query.created_at = created_at;
            } else if (body?.status === 'scheduled') {
                query.schedule_date = created_at;
            }

            const page = parseInt(body.page) || 1;
            const limit = parseInt(body.limit) || 10;
            const skip = (page - 1) * limit;
            const data = await this.model.booking
                .find(query, {
                    booking_id: 1,
                    customer_id: 1,
                    driver_id: 1,
                    pickup_address: 1,
                    total_amount: 1,
                    created_at: 1,
                    request_type: 1,
                    guest_name: 1,
                    guest_phone: 1,
                    guest_country_code: 1,
                    requested_by: 1,
                    schedule_date: 1,
                    drop_address: 1
                })
                .skip(skip)
                .limit(limit)
                .sort({ created_at: -1 })
                .populate('customer_id', 'name')
                .populate('driver_id', 'name');

            const data_count = await this.model.booking.countDocuments(query);

            const active_count = await this.model.booking.countDocuments({
                booking_status: BookingStatus.Accept,
                fleet_id: fleetId
            });
            const failed_count = await this.model.booking.countDocuments({
                booking_status: BookingStatus.Failed,
                created_at: created_at,
                fleet_id: fleetId
            });

            const cancelled_count = await this.model.booking.countDocuments({
                booking_status: BookingStatus.Cancelled,
                created_at: created_at,
                fleet_id: fleetId
            });

            const completed_count = await this.model.booking.countDocuments({
                booking_status: BookingStatus.Completed,
                created_at: created_at,
                fleet_id: fleetId
            });

            const schedule_count = await this.model.booking.countDocuments({
                booking_type: BookingType.Schedule,
                fleet_id: fleetId,
                $or: [
                    {
                        driver_id: null,
                    },
                    {
                        driver_id: { $ne: null },
                        booking_status: {
                            $in: [null, BookingStatus.Accept],
                        },
                    },
                ],
                schedule_date: created_at
            });

            if (body.search) {
                const regex = new RegExp(body.search, 'i');
                return {
                    data: data.filter((booking) => regex.test(booking.booking_id)),
                };
            }
            return {
                active_count: active_count,
                completed_count: completed_count,
                cancelled_count: cancelled_count,
                failed_count: failed_count,
                schedule_count: schedule_count,
                count: data_count,
                data: data,
            };

        } catch (error) {

            console.error('error', error);
            throw error;

        }
    }

    async FleetBookingListingExport(body, fleetId: string) {
        try {

            let query: any = {};

            if (body.status === "requested") {
                query = { requested_fleet_id: fleetId };
            }

            const created_at = {
                $gte: parseInt(body.start_date) || 0,
                $lte: parseInt(body.end_date) || Infinity
            }

            query.schedule_date = created_at;

            const data = await this.model.booking
                .find(query, {
                    booking_id: 1,
                    customer_id: 1,
                    driver_id: 1,
                    pickup_address: 1,
                    total_amount: 1,
                    created_at: 1,
                    request_type: 1,
                    guest_name: 1,
                    guest_phone: 1,
                    guest_country_code: 1,
                    requested_by: 1,
                    schedule_date: 1,
                    drop_address: 1,
                    vehicleDetail_id: 1
                })
                .sort({ created_at: -1 })
                .populate('customer_id', 'name')
                .populate('driver_id', 'name')
                .populate('vehicleDetail_id')
                .lean();


            const finalData = await Promise.all(
                data.map(async (booking) => {
                    const activities = await this.model.activity.find(
                        { booking_id: booking?._id },
                        { action: 1, created_at: 1 }
                    ).lean();

                    const timeline = {
                        request_time: null,
                        acceptance_time: null,
                        pickup_time: null,
                        completion_time: null,
                    };

                    for (const act of activities) {
                        if (act.action === BookingActivites.Create)
                            timeline.request_time = act.created_at;

                        if (act.action === BookingActivites.Accept)
                            timeline.acceptance_time = act.created_at;

                        if (act.action === BookingActivites.ReachAtPick)
                            timeline.pickup_time = act.created_at;

                        if (act.action === BookingActivites.Complete)
                            timeline.completion_time = act.created_at;
                    }

                    return {
                        ...booking,
                        timeline
                    };
                })
            );

            if (body.search) {
                const regex = new RegExp(body.search, 'i');
                return {
                    data: data.filter((booking) => regex.test(booking.booking_id)),
                };
            }
            return {
                data: finalData
            };
        } catch (error) {
            console.error('error', error);
            throw error;
        }
    }


    async listOfFleetForAssinByDispatcher(req: any, dto: any) {

        try {

            const { pagination, limit, search, booking_id } = dto;
            const booking = await this.model.booking.findById(booking_id);

            if (!booking) {
                throw new Error('Booking not found');
            }

            const match: any = {};
            const serviceArea = await this.commonService.isServiceArea(booking?.pickup_lat, booking?.pickup_long);

            if (serviceArea?.is_service_area && serviceArea?.service_area) {
                match.locations = {
                    $elemMatch: {
                        service_area: serviceArea.service_area._id,
                        isActive: true,
                    },
                };
            }

            const options = await this.commonService.set_options(pagination, limit);

            const fleets: any = await this.model.Fleet.aggregate([
                {
                    $match: {
                        status: FleetStatus.APPROVED,
                        type: UsersType.Fleet,
                        ...(search && {
                            $or: [
                                { name: { $regex: search, $options: 'i' } },
                                { email: { $regex: search, $options: 'i' } },
                                { phone: { $regex: search, $options: 'i' } },
                            ]
                        }),
                        ...match
                    }
                },
                {
                    $project: {
                        _id: 1,
                        status: 1,
                        name: 1,
                        phone: 1,
                        country_code: 1,
                        email: 1,
                        image: 1,
                    },
                },
                {
                    $facet: {
                        count: [{ $count: "count" }],
                        data: [
                            {
                                $sort: {
                                    _id: -1
                                }
                            },
                            { $skip: options.skip },
                            { $limit: options.limit },
                        ]
                    }
                },
            ]);

            const fleetsDetailsPromise = (fleets?.[0]?.data || [])?.map(async (fleet) => {
                const availableDrivers = await this.listOfDriverForAssinByDispatcher(
                    {
                        fleet_id: fleet._id
                    },
                    {
                        pagination: 1,
                        limit: 200,
                        search: "",
                        booking_id: booking_id
                    }
                );
                return {
                    ...fleet,
                    availableDrivers: availableDrivers?.count || 0
                }
            });

            const fleetsDetails = await Promise.all(fleetsDetailsPromise);

            const availableFleets = fleetsDetails.filter((fleet) => fleet.availableDrivers > 0);

            return {
                data: availableFleets,
                count: availableFleets?.length || 0
            };

        } catch (error) {
            console.error("listOfDriverForAssinByDispatcher error:", error);
            throw error;
        }
    }

    async acceptOrRejectBookingRequest(body: AcceptOrRejectBookingDto, fleetId: string) {

        try {

            const { booking_id, status } = body;

            const fleet = await this.model.Fleet.findOne({ _id: fleetId });

            const booking = await this.model.booking.findOne(
                {
                    _id: booking_id,
                    requested_fleet_id: fleetId,
                    bookingStatus: {
                        $nin: [
                            BookingStatus.Accept,
                            BookingStatus.Cancelled,
                            BookingStatus.Completed,
                            BookingStatus.Failed
                        ]
                    }
                });

            if (!booking) {
                throw new HttpException('Booking not availble to reject or accept.', HttpStatus.NOT_FOUND);
            }

            let activity_data: any;

            if (status === "accept") {

                const checkFleetHaveActivePass = await this.commonService.checkFleetHasAcivePass(fleetId);

                if (checkFleetHaveActivePass?.isAvailable) {

                    booking.commission_type = CommissionType.Pass;
                    booking.pass_id = checkFleetHaveActivePass?.pass?._id;
                    this.commonService.updateFleetPassUsage(checkFleetHaveActivePass?.pass);

                } else {

                    booking.commission_type = CommissionType.Commission;

                }

                booking.fleet_id = new Types.ObjectId(fleetId);
                booking.requested_fleet_id = null;

                activity_data = {
                    action: "FLEET_REQUEST_ACCEPT",
                    resource: 'Booking',
                    description: `Booking assingment request accepted by fleet : ${fleet?.name}`,
                    booking_id: booking?._id,
                    payload: {
                        fleet_id: fleet?._id,
                        fleet_name: fleet?.name
                    }
                };

            } else {

                booking.requested_fleet_id = null;
                booking.fleet_id = null;
                booking.booking_status = null;

                activity_data = {
                    action: "FLEET_REQUEST_REJECT",
                    resource: 'Booking',
                    description: `Booking assingment request rejected by fleet : ${fleet?.name}`,
                    booking_id: booking?._id,
                    payload: {
                        fleet_id: fleet?._id,
                        fleet_name: fleet?.name
                    }
                };

            }

            await booking.save();
            await this.activityService.logActivity(activity_data);

            return {
                message: 'Booking request ' + status + ' by fleet.',
            };

        } catch (error) {

            console.error("acceptOrRejectBookingRequest error:", error);
            throw error;

        }

    }

    async addVehicle(body: vehicleDetailDto, fleetId: string) {

        try {

            const fleet = await this.model.Fleet.findOne({ _id: fleetId });

            const isNumberPlateAlreadyExist = await this.model.vehicle_detail.findOne({
                number: body.number,
                status: {
                    $ne: status.Deativate
                }
            });

            if (isNumberPlateAlreadyExist) {
                throw new HttpException({
                    error_code: "VEHICLE_NUMBER_ALREADY_EXIST",
                    error_description: "Vehicle number already exist"
                }, HttpStatus.BAD_REQUEST);
            }

            const add = await this.model.vehicle_detail.create({
                name: body.name,
                model: body.model,
                color: body.color,
                number: body.number,
                vehicle_id: body.vehicle_id,
                fleet_id: fleet?._id,
                child_seat_availabilty: body.child_seat_availabilty,
                wheel_chair_availabilty: body.wheel_chair_availabilty,
                vehicle_registration_image: body.vehicle_registration_image,
                vehicle_insurance_image: body.vehicle_insurance_image,
                status: status.Requested,
                owner: VehicleDetailsOwner.Fleet,
                vin: body?.vin
            });

            const vehicle_type = await this.model.vehicleType.findOne({ _id: body.vehicle_id });

            let add_history = {
                fleet_id: fleet?._id,
                vehicle_detail_id: add._id,
                description: 'Add new vehicle',
                created_at: Date.now(),
                vehicle_name: body?.name,
                vehicle_number: body?.number,
                vehicle_type: vehicle_type?.vehicle_type
            };

            await this.model.docsUpdateHistory.create(add_history);

            return { message: "Vehicle details added successfully" };

        } catch (error) {
            console.log('error', error);
            throw error;
        }

    }

    async editVehicle(body: EditvehicleDetailDto, fleetId: string) {

        try {
            let finalMessage;
            const update_data: any = {};
            const vehicle_detail = await this.model.vehicle_detail.findOneAndUpdate(
                { _id: body.vehicle_detail_id },
                {
                    $set: {
                        ...body,
                        status: 'requested',
                    },
                },
                {
                    new: true
                }
            );
            if (body.edit_items) {

                let messages = [];

                if (body.edit_items.includes('model')) {
                    messages.push('Model');
                }
                if (body.edit_items.includes('category')) {
                    messages.push('category');
                }
                if (body.edit_items.includes('color')) {
                    messages.push('color');
                }
                if (body.edit_items.includes('number')) {
                    messages.push('number');
                }
                if (body.edit_items.includes('name')) {
                    messages.push('Name');
                }

                if (body.edit_items.includes('insurance')) {
                    update_data.insurance_expiry_date = null;
                    messages.push('Insurance');
                }

                if (body.edit_items.includes('registration')) {
                    update_data.registration_expiry_date = null;
                    messages.push('Registration');
                }
                if (body.edit_items.includes('comfort')) {
                    messages.push('comfort');
                }

                finalMessage = messages.join(', ');
                if (finalMessage) {
                    finalMessage = 'Fleet, update these details ' + finalMessage;
                }

                console.log("vehicle_id", vehicle_detail.vehicle_id);

                const vehicleType = await this.model.vehicleType.findOne({ _id: vehicle_detail.vehicle_id });

                console.log('vehicleType', vehicleType)

                let add_history = {
                    fleet_id: fleetId,
                    vehicle_detail_id: vehicle_detail._id,
                    description: finalMessage,
                    vehicle_type: vehicleType.vehicle_type,
                    vehicle_name: vehicle_detail.name,
                    vehicle_number: vehicle_detail.number,
                    created_at: Date.now(),
                };

                console.log('add_history', add_history);

                await this.model.docsUpdateHistory.create(add_history);

            }

            await this.model.vehicle_detail.findOneAndUpdate({ _id: vehicle_detail?._id }, { $set: update_data });

            return { message: 'vehicle update successfully' };

        } catch (error) {

            console.error('error', error);
            throw error;

        }

    }

    async getAllVehicles(fleetId: string) {

        try {

            const vehicles = await this.model.vehicle_detail.find({ fleet_id: fleetId }).populate([
                {
                    path: 'vehicle_id',
                    select: 'vehicle_type'
                }
            ]).lean();

            return { message: 'All vehicles fetched successfully', data: vehicles };

        } catch (error) {

            console.error('error', error);
            throw error;

        }

    }

    async getVehicleDetail(vehicleId: string) {

        try {

            const vehicles = await this.model.vehicle_detail.findOne({ _id: vehicleId }).populate([
                {
                    path: 'vehicle_id',
                    select: 'vehicle_type'
                }
            ]).lean();

            return { message: 'Vehicle details fetched successfully', data: vehicles };

        } catch (error) {

            console.error('error', error);
            throw error;

        }

    }

    async assignVehicleToDriver(body: any, fleetId: string) {

        try {

            const assignmentCheck = await this.commonService.checkIsVehicleAlreadyAssignedToDriver(body);

            console.log("body", body)

            console.log("assignmentCheck", assignmentCheck);

            if (assignmentCheck.conflict) {
                let errorMessage = "";
                let errorCode = "";

                if (assignmentCheck.type === "vehicle_conflict") {
                    errorCode = "VEHICLE_ALREADY_ASSIGNED_TO_DRIVER";
                    errorMessage = "This vehicle is already assigned to another driver.";
                }

                if (assignmentCheck.type === "driver_conflict") {
                    errorCode = "DRIVER_ALREADY_HAS_VEHICLE";
                    errorMessage = "This driver already has a vehicle assigned.";
                }

                throw new HttpException({
                    success: false,
                    error_code: errorCode,
                    error_description: errorMessage,
                }, HttpStatus.BAD_REQUEST);
            }

            const newAssignment = await this.model.VehicleAssignment.create({
                ...body,
                owner_id: fleetId,
                owner_type: OwnerType.Fleet
            });

            const sessions = await this.model.sessions.find({ user_id: body.driver_id });

            for (const session of sessions) {


                const title = "New Vehicle Assignment";
                const message = "A new vehicle is assigned to you.";

                let pushData = {
                    title: title,
                    message: message,
                };
                let data_push = {
                    type: 'vehicle_assigned',
                    title: title,
                    body: message,
                };

                this.commonService.send_notification(
                    pushData,
                    session.fcm_token,
                    data_push,
                );

            }

            return { message: 'Vehicle assigned to driver successfully', data: newAssignment };

        } catch (error) {

            console.log('error', error);
            throw error;

        }

    }

    async updateVehicleAssignment(body: any, assignmentId: string, fleetId: string) {

        try {

            const assignment = await this.model.VehicleAssignment.findOne({ _id: assignmentId, owner_id: fleetId });

            if (!assignment) {
                throw new HttpException({
                    success: false,
                    error_code: "VEHICLE_ASSIGNMENT_NOT_FOUND",
                    error_description: "Vehicle assignment not found.",
                }, HttpStatus.BAD_REQUEST);
            }

            const assignmentCheck = await this.commonService.checkIsVehicleAlreadyAssignedToDriver(body);

            console.log("assignmentCheck", assignmentCheck);

            if (assignmentCheck.conflict) {
                let errorMessage = "";
                let errorCode = "";

                if (assignmentCheck.type === "vehicle_conflict") {
                    errorCode = "VEHICLE_ALREADY_ASSIGNED_TO_DRIVER";
                    errorMessage = "This vehicle is already assigned to another driver.";
                }

                if (assignmentCheck.type === "driver_conflict") {
                    errorCode = "DRIVER_ALREADY_HAS_VEHICLE";
                    errorMessage = "This driver already has a vehicle assigned.";
                }

                throw new HttpException({
                    success: false,
                    error_code: errorCode,
                    error_description: errorMessage,
                }, HttpStatus.BAD_REQUEST);
            }

            const newAssignment = await this.model.VehicleAssignment.findOneAndUpdate({
                _id: assignmentId,
                owner_id: fleetId
            }, {
                ...body,
                owner_id: fleetId,
                owner_type: OwnerType.Fleet
            }, { new: true });

            return { message: 'Vehicle assignment updated successfully', data: newAssignment };

        } catch (error) {

            console.log('error', error);
            throw error;

        }

    }

    async getAssignedDriversForVehicle(vehicleId: string, fleetId: string) {

        try {

            console.log("vehicleId", vehicleId);
            console.log("fleetId", String(fleetId));

            const assignedDrivers = await this.model.VehicleAssignment.find({ vehicle_detail_id: new Types.ObjectId(vehicleId), owner: OwnerType.Fleet, owner_id: fleetId, isDeleted: false }).populate([
                {
                    path: 'driver_id'
                }
            ]).sort({ _id: -1 }).lean();

            console.log("assignedDrivers", assignedDrivers);

            return { message: 'Assigned drivers fetched successfully', data: assignedDrivers };

        } catch (error) {

            console.log('error', error);
            throw error;

        }
    }

    async unAssignVehicleFromDriver(assignmentId: string) {

        try {

            console.log("assignmentId", assignmentId);

            const assignedDrivers = await this.model.VehicleAssignment.findOneAndUpdate(
                { _id: new Types.ObjectId(assignmentId) },
                { $set: { isDeleted: true } },
                { new: true }
            ).lean();

            const driver = await this.model.drivers.findByIdAndUpdate(
                { _id: assignedDrivers.driver_id },
                { $set: { status: "offline" } },
                { new: true }
            );

            const sessions = await this.model.sessions.find({ user_id: driver._id });

            for (const session of sessions) {


                const title = "Vehicle Unassigned";
                const message = "A vehicle is unassigned from you.";

                let pushData = {
                    title: title,
                    message: message,
                };
                let data_push = {
                    type: 'vehicle_assigned',
                    title: title,
                    body: message,
                };

                this.commonService.send_notification(
                    pushData,
                    session.fcm_token,
                    data_push,
                );

            }

            console.log("assignedDrivers", assignedDrivers);

            return { message: 'Vehicle unassigned from driver successfully', data: assignedDrivers };

        } catch (error) {

            console.log('error', error);
            throw error;

        }
    }

    async listOfDriverForAssinByDispatcher(

        req: any,
        dto: DriverListOnDispatcherForAssignDto

    ) {

        try {
            const { booking_id, pagination, limit, search } = dto;
            const options = await this.commonService.set_options(pagination, limit);

            const booking = await this.model.booking.findById(booking_id);
            if (!booking) throw new BadRequestException("Booking not found");
            const fleetId = req.fleet_id;

            const bookingTime = moment.utc(booking.schedule_date ?? booking.created_at);
            const fromTime = bookingTime.clone().subtract(30, "minutes").valueOf();
            const toTime = bookingTime.clone().add(30, "minutes").valueOf();

            /* ----------------------------------
               Exclude busy drivers
            ---------------------------------- */
            const bookingsInWindow = await this.model.booking.find({
                booking_status: { $nin: ["cancelled", "completed", "failed"] },
                schedule_date: { $gte: fromTime, $lte: toTime },
            }).select("driver_id");

            const excludedDriverIds = bookingsInWindow
                .map(b => b.driver_id)
                .filter(Boolean);

            const bookingVehicleTypeId = booking.vehicle_id
                ? new Types.ObjectId(booking.vehicle_id)
                : null;

            /* ----------------------------------
               Base match (COMMON)
            ---------------------------------- */
            const baseMatch: any = {
                is_block: false,
                is_deleted: false,
                is_active: true,
                is_approved: true,
                fleet_id: fleetId,
                ...(search && {
                    $or: [
                        { name: { $regex: search, $options: "i" } },
                        { email: { $regex: search, $options: "i" } },
                        { phone: { $regex: search, $options: "i" } },
                    ],
                }),
            };

            let pipeline: any[] = [];

            /* ======================================================
               1️⃣ FREELANCE DRIVERS PIPELINE
            ====================================================== */
            const freelancePipeline = [
                {
                    $match: {
                        ...baseMatch,
                        driver_service_type: ServiceTypeForDrivers.FREELANCE,
                        status: "online",
                        ride_status: "free",
                        ...(bookingVehicleTypeId && { vehicle_type_id: bookingVehicleTypeId }),
                        ...(excludedDriverIds.length && { _id: { $nin: excludedDriverIds } }),
                    },
                },
                await this.fleetAggregation.lookupVehicleTypeStage(),
                { $unwind: { path: "$vehicle_types", preserveNullAndEmptyArrays: true } },
                await this.fleetAggregation.lookupVehicleDetails(),
                { $unwind: { path: "$vehicle_details", preserveNullAndEmptyArrays: true } },
                {
                    $project: {
                        _id: 1,
                        status: 1,
                        name: 1,
                        phone: 1,
                        country_code: 1,
                        email: 1,
                        ride_status: 1,
                        image: 1,
                        latitude: 1,
                        longitude: 1,
                        currently_send_ride_request: 1,
                        currently_send_ride_request_id: 1,
                        vehicle_detail: "$vehicle_details",
                        vehicle_types: "$vehicle_types",
                    },
                },
            ];

            /* ======================================================
               2️⃣ SALARIED DRIVERS PIPELINE
            ====================================================== */
            const vehicleDetails = await this.model.vehicle_detail.find({
                fleet_id: fleetId,
                driver_id: null,
                status: "active",
                vehicle_id: bookingVehicleTypeId,
            });

            const vehicleDetailsIds = vehicleDetails.map(v => v._id);

            const assignments: any[] = await this.model.VehicleAssignment.find({
                owner: "fleet",
                owner_id: fleetId,
                isActive: true,
                isDeleted: false,
                vehicle_detail_id: { $in: vehicleDetailsIds },
            }).populate("driver_id");

            const availableSalariedDriverIds: Types.ObjectId[] = [];
            const assignedVehicleDetailMap = new Map<string, Types.ObjectId>();

            for (const a of assignments) {
                let isAvailable = false;

                const driverTz = a?.driver_id?.timeZone || "Asia/Kolkata";
                const localBookingTime = bookingTime.clone().tz(driverTz);

                switch (a.assignment_type) {
                    case "permanent":
                        isAvailable = true;
                        break;

                    case "time_slot": {
                        const minutes = localBookingTime.hours() * 60 + localBookingTime.minutes();
                        const [sh, sm] = a.start_time.split(":").map(Number);
                        const [eh, em] = a.end_time.split(":").map(Number);
                        const start = sh * 60 + sm;
                        const end = eh * 60 + em;
                        isAvailable = start <= end
                            ? minutes >= start && minutes <= end
                            : minutes >= start || minutes <= end;
                        break;
                    }

                    case "week_days": {
                        const day = localBookingTime.format("dddd").toUpperCase();
                        const rule = a.weekdays.find(w => w.day === day);
                        if (rule) {
                            const slots = this.commonService.normalizeTimeSlots(rule.time_slots);
                            for (const slot of slots) {
                                const s = moment(slot.start_time, "HH:mm").tz(driverTz);
                                const e = moment(slot.end_time, "HH:mm").tz(driverTz);
                                if (localBookingTime.isBetween(s, e, null, "[]")) {
                                    isAvailable = true;
                                    break;
                                }
                            }
                        }
                        break;
                    }

                    case "date_range": {
                        const start = moment(a.start_date_time).tz(driverTz);
                        const end = moment(a.end_date_time).tz(driverTz);
                        isAvailable = localBookingTime.isBetween(start, end, null, "[]");
                        break;
                    }
                }

                if (isAvailable) {
                    availableSalariedDriverIds.push(new Types.ObjectId(a.driver_id._id));
                    assignedVehicleDetailMap.set(
                        a.driver_id._id.toString(),
                        new Types.ObjectId(a.vehicle_detail_id),
                    );
                }
            }

            const salariedPipeline = [
                {
                    $match: {
                        ...baseMatch,
                        driver_service_type: ServiceTypeForDrivers.SALARIED,
                        status: { $in: ["online", "offline"] },
                        ride_status: { $in: ["free", "busy"] },
                        _id: { $in: availableSalariedDriverIds, $nin: excludedDriverIds },
                    },
                },
                {
                    $addFields: {
                        assigned_vehicle_detail_id: {
                            $let: {
                                vars: {
                                    map: Array.from(assignedVehicleDetailMap).map(([driverId, vId]) => ({
                                        driverId,
                                        vId,
                                    })),
                                },
                                in: {
                                    $arrayElemAt: [
                                        {
                                            $map: {
                                                input: {
                                                    $filter: {
                                                        input: "$$map",
                                                        as: "m",
                                                        cond: { $eq: ["$$m.driverId", { $toString: "$_id" }] },
                                                    },
                                                },
                                                as: "x",
                                                in: "$$x.vId",
                                            },
                                        },
                                        0,
                                    ],
                                },
                            },
                        },
                    },
                },
                {
                    $lookup: {
                        from: "vehicle_details",
                        localField: "assigned_vehicle_detail_id",
                        foreignField: "_id",
                        as: "vehicle_details",
                    },
                },
                { $unwind: { path: "$vehicle_details", preserveNullAndEmptyArrays: true } },
                {
                    $project: {
                        _id: 1,
                        status: 1,
                        name: 1,
                        phone: 1,
                        country_code: 1,
                        email: 1,
                        ride_status: 1,
                        image: 1,
                        latitude: 1,
                        longitude: 1,
                        currently_send_ride_request: 1,
                        currently_send_ride_request_id: 1,
                        vehicle_detail: "$vehicle_details",
                    },
                },
            ];

            /* ----------------------------------
               MERGE BOTH PIPELINES
            ---------------------------------- */
            const drivers = await this.model.drivers.aggregate([
                {
                    $facet: {
                        freelance: freelancePipeline,
                        salaried: salariedPipeline,
                    },
                },
                {
                    $project: {
                        merged: { $concatArrays: ["$freelance", "$salaried"] },
                    },
                },
                { $unwind: "$merged" },
                { $replaceRoot: { newRoot: "$merged" } },
                {
                    $facet: {
                        count: [{ $count: "count" }],
                        data: [
                            { $sort: { _id: -1 } },
                            { $skip: options.skip },
                            { $limit: options.limit },
                        ],
                    },
                },
            ]);

            const vehicleType = await this.model.vehicleType.findById(bookingVehicleTypeId);

            return {
                data:
                    drivers?.[0]?.data?.map(d => ({
                        ...d,
                        vehicle_types: vehicleType,
                    })) || [],
                count: drivers?.[0]?.count?.[0]?.count || 0,
            };
        } catch (error) {
            console.error("listOfDriverForAssinByDispatcher error:", error);
            throw error;
        }
    }

    async getAllFleetBookings(fleetId: string, query: any) {

        try {

            const data = await this.model.booking
                .find({
                    fleet_id: fleetId
                }, {
                    booking_id: 1,
                    customer_id: 1,
                    driver_id: 1,
                    pickup_address: 1,
                    total_amount: 1,
                    created_at: 1,
                    request_type: 1,
                    guest_name: 1,
                    guest_phone: 1,
                    guest_country_code: 1,
                    requested_by: 1,
                    schedule_date: 1,
                    drop_address: 1,
                    fleet_id: 1
                })
                .sort({ created_at: -1 })
                .populate('customer_id', 'name')
                .populate('driver_id', 'name');

            if (query.search) {
                const regex = new RegExp(query.search, 'i');
                return {
                    data: data?.filter((booking) => regex.test(booking?.booking_id)),
                };
            }

            return {
                data: data
            };

        } catch (error) {

            throw error;

        }

    }

    async getServiceAreasOfFleet(fleetId: string): Promise<{ data: any }> {

        try {

            const fleet = await this.model.Fleet.findOne({
                _id: fleetId
            });

            const serviceAreas = fleet?.locations?.map((location) => location?.service_area) || [];

            const serviceAreasDetails = await this.model.ServiceLocation.find({
                _id: {
                    $in: serviceAreas
                }
            }).select("-location").lean();

            const finalResult = serviceAreasDetails.map((serviceArea) => {
                return {
                    _id: serviceArea?._id,
                    name: serviceArea?.name,
                    status: fleet?.locations?.find((location) => location?.service_area?.toString() === serviceArea?._id?.toString())?.isActive ? "ACTIVE" : "INACTIVE"
                };
            });

            return {
                data: finalResult
            };

        } catch (error) {

            throw error;

        }

    }

    async getServiceAreasForFleet(
        fleetId: string,
        status: string,
        dto: PaginationDto
    ): Promise<{
        data: any[];
        meta: {
            total: number;
            activeCount: number;
            inactiveCount: number;
            page: number;
            limit: number;
        };
    }> {
        try {
            const { limit: limitArg, page: pageArg, search } = dto;
            const limit = Number(limitArg) || 10;
            const page = Number(pageArg) || 1;
            const skip = (page - 1) * limit;

            const fleet = await this.model.Fleet.findOne(
                { _id: fleetId },
                { locations: 1 }
            ).lean();

            const locations = fleet?.locations || [];

            // 🔹 Counts
            const activeLocations = locations.filter(l => l.isActive);
            const inactiveLocations = locations.filter(l => (!l.isActive));

            const activeCount = activeLocations.length;
            const inactiveCount = inactiveLocations.length;

            // 🔹 Filter by status first
            let filteredLocations =
                status === "active"
                    ? activeLocations
                    : status === "inactive"
                        ? inactiveLocations
                        : locations;

            // Extract IDs from filtered locations
            const filteredLocationIds = filteredLocations.map(l => l.service_area);

            let serviceAreasDetails: any[] = [];

            // 🔹 Total should be based on filtered locations (by status) NOT affected by search
            const total = filteredLocations.length;

            if (search) {
                // 🔹 Search with Regex + Pagination in DB
                const query = {
                    _id: { $in: filteredLocationIds },
                    name: { $regex: search, $options: "i" }
                };

                // Note: Not updating total here as per requirement

                serviceAreasDetails = await this.model.ServiceLocation.find(query)
                    .select("name location")
                    .skip(skip)
                    .limit(limit)
                    .lean();

            } else {
                // 🔹 Standard Pagination (Array slicing)

                const paginatedLocationsIds = filteredLocations
                    .slice(skip, skip + limit)
                    .map(loc => loc.service_area);

                serviceAreasDetails = await this.model.ServiceLocation.find({
                    _id: { $in: paginatedLocationsIds },
                })
                    .select("name location")
                    .lean();
            }

            const finalData = serviceAreasDetails.map((serviceArea) => {
                const fleetLoc = fleet?.locations?.find((location) => location?.service_area?.toString() === serviceArea?._id?.toString());
                return {
                    _id: serviceArea?._id,
                    name: serviceArea?.name,
                    location: serviceArea?.location,
                    // Note: If search found it, it was in filteredLocationIds, so fleetLoc should exist.
                    status: fleetLoc?.isActive ? "ACTIVE" : "INACTIVE"
                };
            });

            return {
                data: finalData,
                meta: {
                    total, // Total matches for the current filter (status + search)
                    activeCount, // Total active in fleet (unfiltered by search)
                    inactiveCount, // Total inactive in fleet (unfiltered by search)
                    page,
                    limit,
                },
            };
        } catch (error) {
            throw error;
        }
    }


    async updateServiceArea(fleetId: string, serviceArea: string[]) {

        try {

            const fleet = await this.model.Fleet.findById(fleetId);

            if (!fleet) {
                throw new HttpException({
                    error_code: "Fleet not found.",
                    error_description: "Fleet not found.",
                }, HttpStatus.BAD_REQUEST);
            }

            const serviceAreas = serviceArea?.map((location) => ({
                service_area: new Types.ObjectId(location),
                isActive: true
            })) || [];

            fleet.locations = [
                ...fleet.locations,
                ...serviceAreas
            ];

            await fleet.save();

            return fleet;

        } catch (error) {

            throw error;

        }

    }

    async getActiveServiceAreas() {

        try {

            const serviceAreas = await this.model.ServiceLocation.find({
                status: CentralPointStatus.ACTIVE
            })

            return {
                data: serviceAreas
            };

        } catch (error) {

            throw error;

        }

    }

    async updateServiceAreaStatus(fleetId: string, serviceAreaId: string, status: string) {

        try {

            const fleet = await this.model.Fleet.findOne({
                _id: fleetId
            });

            if (!fleet) {
                throw new HttpException({
                    error_code: "Fleet not found.",
                    error_description: "Fleet not found.",
                }, HttpStatus.BAD_REQUEST);
            }

            const serviceArea = fleet.locations.find((location) => location?.service_area?.toString() === serviceAreaId?.toString());

            if (!serviceArea) {
                throw new HttpException({
                    error_code: "Service area not found.",
                    error_description: "Service area not found.",
                }, HttpStatus.BAD_REQUEST);
            }

            serviceArea.isActive = status === "active";

            await fleet.save();

            return {
                message: "Service area status updated successfully."
            };

        } catch (error) {

            throw error;

        }

    }

    async getRemainingActiveServiceAreasForFleet(fleetId: string): Promise<{ data: any }> {

        try {

            const fleet = await this.model.Fleet.findById(fleetId);

            if (!fleet) {
                throw new HttpException({
                    error_code: "Fleet not found.",
                    error_description: "Fleet not found.",
                }, HttpStatus.BAD_REQUEST);
            }

            const serviceAreas = fleet.locations?.map((location) => location?.service_area) || [];

            const serviceAreasDetails = await this.model.ServiceLocation.find({
                _id: {
                    $nin: serviceAreas
                },
                status: "ACTIVE"
            }).lean();

            return {
                data: serviceAreasDetails
            };

        } catch (error) {

            throw error;

        }

    }

    async changePayoutModel(fleetId: string, payoutModel: string) {

        try {

            console.log("fleetId", fleetId);
            console.log("payoutModel", payoutModel);

            const fleet = await this.model.Fleet.findById(fleetId);

            console.log("fleet", fleet);

            if (payoutModel === fleet?.payout_mode) {

                throw new HttpException({
                    error_code: "Already same payout mode is enabled.",
                    error_description: "Already same payout mode is enabled.",
                }, HttpStatus.BAD_REQUEST);

            }

            const config = await this.model.appConfiguration.findOne({});

            console.log("config", config);

            if (payoutModel === PayoutType.COMMISSION) {

                if (!config?.payout_type_fleet?.includes(PayoutType?.COMMISSION)) {
                    throw new HttpException({
                        error_code: "Can't switch payout model to commission as commission model is currenlty unavailable.",
                        error_description: "Can't switch payout model to commission as commission is currenlty unavailable.",
                    }, HttpStatus.BAD_REQUEST);
                }

                const isFleetHasPass = await this.model.FleetSubscription.findOne({
                    fleetId: fleetId,
                    isActive: true,
                    endDate: { $gte: moment().utc().valueOf() }
                });

                console.log("isFleetHasPass", isFleetHasPass);

                if (isFleetHasPass) {

                    throw new HttpException({
                        error_code: "Can't switch payout model to commission as you has active pass.",
                        error_description: "Can't switch payout model to commission as you has active pass.",
                    }, HttpStatus.BAD_REQUEST);

                }

                fleet.payout_mode = PayoutType.COMMISSION;

            } else {

                if (!config?.payout_type_fleet?.includes(PayoutType?.SUBSCRIPTION)) {
                    throw new HttpException({
                        error_code: "Can't switch payout model to pass as pass model is currenlty unavailable.",
                        error_description: "Can't switch payout model to pass as pass model is currenlty unavailable.",
                    }, HttpStatus.BAD_REQUEST);
                }

                fleet.payout_mode = PayoutType.SUBSCRIPTION;

            }


            await fleet.save();

            return {
                message: "Payout model changed successfully."
            };

        } catch (error) {

            throw error;

        }

    }


    async getPayoutModel(fleetId: string) {

        try {

            const fleet = await this.model.Fleet.findById(fleetId);

            return {
                message: "Payout model fetched successfully.",
                payout_mode: fleet?.payout_mode
            };

        } catch (error) {

            throw error;

        }

    }

    async getAllFleetsForDrivers() {

        try {

            const fleets = await this.model.Fleet.find({
                status: FleetStatus?.APPROVED,
                type: UsersType.Fleet
            });

            const superAdmin = await this.model.admin.findOne({
                superAdmin: true
            });

            const allFleets = fleets.map(fleet => ({
                name: fleet?.name,
                id: fleet?._id,
                is_default_fleet: false,
                driver_service_type: fleet?.service_type
            }));

            const config = await this.model.appConfiguration.findOne({});

            return {
                data: [{ name: "Utrav", id: superAdmin?._id, is_default_fleet: true, driver_service_type: config?.driver_service_type }, ...allFleets]
            }

        } catch (error) {

            throw error;

        }

    }

    async addDriver(body: AddDriverDto, fleetId: string) {
        try {

            // const vehicleDetail = await this.model.vehicle_detail.findById(body.vehicle_id)
            // const vehicle_type_id = vehicleDetail?.vehicle_id
            // console.log("body of add driver from fleet", body, vehicle_type_id)

            const existingAadhaar = await this.model.drivers.findOne({
                aadhaar_number: body.aadhaar_number
            })

            if (existingAadhaar) {
                throw new HttpException({
                    error_code: "DUPLICATE_AADHAAR",
                    error_description: "Aadhaar number already exists.",
                }, HttpStatus.BAD_REQUEST);
            }

            const driver = await this.model.drivers.create({
                name: body.name,
                email: body.email,
                phone: body.phone,
                gender: body.gender,
                country_code: body.country_code,
                license_number: body.license_number,
                licence_front_image: body.licence_front_image,
                licence_back_image: null,
                licence_expiry_date: body.licence_expiry_date,
                aadhaar_number: (body.aadhaar_number.replace(/\D/g, '')),
                aadhaar_back_image: body.aadhaar_back_image,
                aadhaar_front_image: body.aadhaar_front_image,
                pan_number: body.pan_number,
                pan_front_image: body.pan_front_image,
                image: body.image,
                // vehicle_type_id,
                is_email_verify: true,
                is_phone_verify: true,
                is_approved: true,
                approved_on: new Date(),
                set_up_profile: true,
                set_up_vehicle: true,
                set_up_documents: true,
                is_doc_update: false,
                is_active: true,
                status: "offline",
                is_deleted: false,
                is_block: false,
                fleet_id: new Types.ObjectId(fleetId)
            })

            if (!driver) {
                throw new HttpException({
                    error_code: "Error in adding driver.",
                    error_description: "Error in adding driver.",
                }, HttpStatus.BAD_REQUEST);
            }

            // vehicleDetail.driver_id = driver?._id.toString()
            // await vehicleDetail.save()

            return {
                message: "Driver added successfully.",
            }

        } catch (error) {

            if (error?.code === 11000 && error?.keyPattern?.aadhaar_number) {
                throw new HttpException(
                    {
                        error_code: 'DUPLICATE_AADHAAR',
                        error_description: 'Aadhaar number already exists',
                    },
                    HttpStatus.CONFLICT, // 409
                );
            }
            throw error;
        }
    }

}
