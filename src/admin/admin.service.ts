import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { DbService } from 'src/db/db.service';
import { ForgotPasswordDto, SignInDto } from './dto/admin.dto';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { AdminAggregation } from './admin.aggregation';
import { CommonService } from 'src/common/common.service';
import { EarningService } from 'src/earning/earning.service';
import * as path from 'path';
import * as fs from 'fs';
import * as Handlebars from 'handlebars';
import { PaymentService } from 'src/payment/payment.service';
import * as momentTz from 'moment-timezone';
import { UsersType } from 'src/auth/role/user.role';
import { EditvehicleDetailDto } from 'src/fleet/dto/fleet.dto';
import { vehicleDetailDto } from 'src/driver/dto/driver.dto';
import { VehicleDetailsOwner } from 'src/driver/schema/vehicle-detail.schema';
import { OwnerType } from 'src/vehicle/schema/vehicle-assignment.schema';
import mongoose from 'mongoose';
import { PaginationDto } from 'src/fleet-pass/dto/create-payout-subscription.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly model: DbService,
    private readonly jwtService: JwtService,
    private readonly adminAggregation: AdminAggregation,
    private readonly commonService: CommonService,
    private readonly earningService: EarningService,
    private readonly paymentService: PaymentService,
  ) { }

  async bootstrap_for_admin() {
    try {
      const fetch_admin = await this.model.admin.findOne({
        email: 'subadmin@gmail.com',
      });
      if (!fetch_admin) {
        const hashedPassword = bcrypt.hashSync('SubAdmin@#123', 10);
        const admin = await this.model.admin.create({
          email: 'subadmin@gmail.com',
          password: hashedPassword,
          subAdmin: true,
          is_active: true,
        });
      }
    } catch (error) {
      throw error;
    }
  }

  async login(signInDto: SignInDto) {
    try {
      const fetch_admin = await this.model.admin
        .findOne({
          email: String(signInDto.email).toLowerCase(),
        })
        .lean();
      if (fetch_admin) {
        if (fetch_admin.is_active === false) {
          throw new HttpException(
            {
              error_code: 'Your account is deactivated.Please contact Admin',
              error_description:
                'Your account is deactivated.Please contact Admin',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
        const isPasswordValid = await bcrypt.compare(
          signInDto.password,
          fetch_admin.password,
        );
        if (isPasswordValid) {
          const payload = { user_id: fetch_admin._id, scope: UsersType.admin };
          const access_token = await this.jwtService.signAsync(payload);
          const sessiondata = await this.model.sessions.create({
            user_id: fetch_admin._id,
            token: access_token,
            scope: payload.scope,
          });

          const config = await this.model.appConfiguration.findOne().lean();
          const currency_symbol = this.commonService.getPrefferedCurrencySymbol(
            config?.currency,
          );
          return {
            token: access_token,
            data: {
              ...fetch_admin,
              currency: config.currency,
              currency_symbol: currency_symbol,
              distance_unit: config?.distance_unit,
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
          HttpStatus.NOT_FOUND,
        );
      }
    } catch (error) {
      throw error;
    }
  }

  async get_admin_profile(payload) {
    try {
      const data = await this.model.admin
        .findById({ _id: payload.user_id })
        .lean();
      const config = await this.model.appConfiguration.findOne().lean();
      const currency_symbol = this.commonService.getPrefferedCurrencySymbol(
        config?.currency,
      );
      return {
        data: {
          ...data,
          currency: config.currency,
          currency_symbol: currency_symbol,
          distance_unit: config?.distance_unit,
        },
      };
    } catch (error) {
      throw error;
    }
  }

  async addVehicle(body: vehicleDetailDto) {
    try {
      const isNumberPlateAlreadyExist = await this.model.vehicle_detail.findOne(
        {
          number: body.number,
          status: {
            $ne: 'deactive',
          },
        },
      );

      if (isNumberPlateAlreadyExist) {
        throw new HttpException(
          {
            error_code: 'VEHICLE_NUMBER_ALREADY_EXIST',
            error_description: 'Vehicle number already exist',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const add = await this.model.vehicle_detail.create({
        name: body.name,
        model: body.model,
        color: body.color,
        number: body.number,
        vehicle_id: body.vehicle_id,
        child_seat_availabilty: body.child_seat_availabilty,
        wheel_chair_availabilty: body.wheel_chair_availabilty,
        vehicle_registration_image: body.vehicle_registration_image,
        vehicle_insurance_image: body.vehicle_insurance_image,
        status: 'active',
        owner: VehicleDetailsOwner.Admin,
        vin: body?.vin,
      });

      return { message: 'Vehicle details added successfully' };
    } catch (error) {
      throw error;
    }
  }

  async editVehicle(body: EditvehicleDetailDto) {
    try {
      const vehicle_detail = await this.model.vehicle_detail.findOneAndUpdate(
        { _id: body.vehicle_detail_id },
        {
          $set: {
            ...body,
          },
        },
        {
          new: true,
        },
      );

      return { message: 'vehicle update successfully', data: vehicle_detail };
    } catch (error) {
      console.error('error', error);
      throw error;
    }
  }


  async getAllVehicles(dto: PaginationDto) {

    try {

      const options = await this.commonService.set_options(dto.page, dto.limit);

      const vehicles = await this.model.vehicle_detail.find({ owner: VehicleDetailsOwner.Admin }).populate([
        {
          path: 'vehicle_id',
          select: 'vehicle_type'
        }
      ]).skip(options?.skip).limit(options?.limit).sort(options?.sort).lean();

      const total = await this.model.vehicle_detail.countDocuments({ owner: VehicleDetailsOwner.Admin });

      return { message: 'All vehicles fetched successfully', data: vehicles, count: total };

    } catch (error) {
      console.error('error', error);
      throw error;
    }
  }

  async getVehicleDetail(vehicleId: string) {
    try {
      const vehicles = await this.model.vehicle_detail
        .findOne({ _id: vehicleId })
        .populate([
          {
            path: 'vehicle_id',
            select: 'vehicle_type',
          },
        ])
        .lean();

      return {
        message: 'Vehicle details fetched successfully',
        data: vehicles,
      };
    } catch (error) {
      console.error('error', error);
      throw error;
    }
  }

  async assignVehicleToDriver(body: any) {
    try {
      const assignmentCheck =
        await this.commonService.checkIsVehicleAlreadyAssignedToDriver(body);

      if (assignmentCheck.conflict) {
        let errorMessage = '';
        let errorCode = '';

        if (assignmentCheck.type === 'vehicle_conflict') {
          errorCode = 'VEHICLE_ALREADY_ASSIGNED_TO_DRIVER';
          errorMessage = 'This vehicle is already assigned to another driver.';
        }

        if (assignmentCheck.type === 'driver_conflict') {
          errorCode = 'DRIVER_ALREADY_HAS_VEHICLE';
          errorMessage = 'This driver already has a vehicle assigned.';
        }

        throw new HttpException(
          {
            success: false,
            error_code: errorCode,
            error_description: errorMessage,
          },
          HttpStatus.BAD_REQUEST,
        );
      }


      const newAssignment = await this.model.VehicleAssignment.create({
        ...body,
        owner: OwnerType.Admin,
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
      throw error;
    }
  }

  async updateVehicleAssignment(body: any, assignmentId: string) {
    try {
      const assignment = await this.model.VehicleAssignment.findOne({
        _id: assignmentId,
      });

      if (!assignment) {
        throw new HttpException(
          {
            success: false,
            error_code: 'VEHICLE_ASSIGNMENT_NOT_FOUND',
            error_description: 'Vehicle assignment not found.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const assignmentCheck =
        await this.commonService.checkIsVehicleAlreadyAssignedToDriver(body);

      if (assignmentCheck.conflict) {
        let errorMessage = '';
        let errorCode = '';

        if (assignmentCheck.type === 'vehicle_conflict') {
          errorCode = 'VEHICLE_ALREADY_ASSIGNED_TO_DRIVER';
          errorMessage = 'This vehicle is already assigned to another driver.';
        }

        if (assignmentCheck.type === 'driver_conflict') {
          errorCode = 'DRIVER_ALREADY_HAS_VEHICLE';
          errorMessage = 'This driver already has a vehicle assigned.';
        }

        throw new HttpException(
          {
            success: false,
            error_code: errorCode,
            error_description: errorMessage,
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const newAssignment = await this.model.VehicleAssignment.findOneAndUpdate(
        {
          _id: assignmentId,
        },
        {
          ...body,
        },
        { new: true },
      );

      return {
        message: 'Vehicle assignment updated successfully',
        data: newAssignment,
      };
    } catch (error) {
      throw error;
    }
  }

  async getAssignedDriversForVehicle(vehicleId: string) {
    try {
      const assignedDrivers = await this.model.VehicleAssignment.find({
        vehicle_detail_id: new mongoose.Types.ObjectId(vehicleId),
        owner: OwnerType.Admin,
        isDeleted: false,
      })
        .populate([
          {
            path: 'driver_id',
          },
        ])
        .sort({ _id: -1 })
        .lean();

      return {
        message: 'Assigned drivers fetched successfully',
        data: assignedDrivers,
      };
    } catch (error) {
      throw error;
    }
  }

  async unAssignVehicleFromDriver(assignmentId: string) {
    try {
      const assignedDrivers =
        await this.model.VehicleAssignment.findOneAndUpdate(
          { _id: new mongoose.Types.ObjectId(assignmentId) },
          { $set: { isDeleted: true } },
        )
          .populate([
            {
              path: 'driver_id',
            },
          ])
          .lean();
      return {
        message: 'Vehicle unassigned from driver successfully',
        data: assignedDrivers,
      };
    } catch (error) {
      throw error;
    }
  }

  async sent_notification(body) {
    try {
      let emails = [];
      let data_to_aggregate = [];
      //sent notification to all customer
      if (body.send_notification_to === 'customer') {
        data_to_aggregate = [
          await this.adminAggregation.match(),
          await this.adminAggregation.SessionLookup(),
          await this.adminAggregation.project(),
        ];
        let data: any = await this.model.customers.aggregate(data_to_aggregate);
        if (body.send_notification_via === 'email') {
          await this.sent_email(data, body.title, body.description);
        } else {
          await this.sent_push(data, body.title, body.description);
        }
      }
      //sent notification to selected customer
      else if (body.send_notification_to === 'selected_customer') {
        data_to_aggregate = [
          await this.adminAggregation.selectedmatch(body.selected_ids),
          await this.adminAggregation.SessionLookup(),
          await this.adminAggregation.project(),
        ];
        let data: any = await this.model.customers.aggregate(data_to_aggregate);
        if (body.send_notification_via === 'email') {
          await this.sent_email(data, body.title, body.description);
        } else {
          await this.sent_push(data, body.title, body.description);
        }
      }
      //sent notification to all drivers
      else if (body.send_notification_to === 'driver') {
        data_to_aggregate = [
          await this.adminAggregation.drivermatch(),
          await this.adminAggregation.SessionLookup(),
          await this.adminAggregation.project(),
        ];
        let data: any = await this.model.drivers.aggregate(data_to_aggregate);
        if (body.send_notification_via === 'email') {
          await this.sent_email(data, body.title, body.description);
        } else {
          await this.sent_push(data, body.title, body.description);
        }
      }
      //sent notification to selected driver
      else if (body.send_notification_to === 'selected_driver') {
        data_to_aggregate = [
          await this.adminAggregation.selectedmatch(body.selected_ids),
          await this.adminAggregation.SessionLookup(),
          await this.adminAggregation.project(),
        ];
        let data: any = await this.model.drivers.aggregate(data_to_aggregate);
        if (body.send_notification_via === 'email') {
          await this.sent_email(data, body.title, body.description);
        } else {
          await this.sent_push(data, body.title, body.description);
        }
      }
    } catch (error) {
      throw error;
    }
  }

  // async sent_email(data, title, description) {
  //   try {
  //     const currentDir = __dirname;
  //     const cabAppDir = path.resolve(currentDir, '../../');
  //     console.log('hello', cabAppDir);

  //     let file_path = path.join(
  //       __dirname,
  //       '../../dist/email-template/cloud-notification.hbs',
  //     );

  //     console.log('file_path', file_path);
  //     let html = fs.readFileSync(file_path, { encoding: 'utf-8' });

  //     // Compile the template

  //     const template = Handlebars.compile(html);
  //     const email_data = {
  //       description: description,
  //     };
  //     const htmlToSend = template(email_data);

  //     let i = 0;
  //     for (const email of data) {
  //       console.log('emails', data[i].email);
  //       console.log('emails', data[i].email);

  //       let mail_data = {
  //         to: data[i].email,
  //         subject: title,
  //         html: htmlToSend,
  //       };
  //       await this.commonService.sendmail(
  //         mail_data.to,
  //         mail_data.subject,
  //         null,
  //         mail_data.html,
  //       );
  //       i++;
  //     }
  //   } catch (error) {
  //     console.log('error', error);
  //     throw error;
  //   }
  // }
  async sent_email(data, title, description) {
    try {
      const template = await this.model.EmailTemplateModel.findOne({
        name: 'cloud-notification',
      });

      let i = 0;
      for (const emailData of data) {
        const language = this.commonService.getUserLanguage(null, emailData);

        const content = template[language] || template.english;

        const compiledTemplate = Handlebars.compile(content.body);

        const htmlToSend = compiledTemplate({
          description: description,
        });

        await this.commonService.sendmail(
          data[i].email,
          content.subject || title,
          null,
          htmlToSend,
        );
        i++;
      }
    } catch (error) {
      throw error;
    }
  }

  async sent_push(data, title, description) {
    try {
      for (const customer of data) {
        if (customer.sessions && customer.sessions.length > 0) {
          const fcm_token = customer.sessions[0].fcm_token;
          let pushData = {
            title: title,
            message: description,
          };
          let data_push = {
            type: 'admin_push',
            title: title,
            body: description,
          };

          this.commonService.send_notification(pushData, fcm_token, data_push);
        } else {
          console.warn(
            `Skipping customer ${customer.email} due to empty or missing sessions.`,
          );
        }
      }
    } catch (error) {
      console.error('Error sending push notifications:', error);
    }
  }
  async dashboard_count() {
    try {
      const today = new Date();

      // ---------- precompute time ranges ----------
      const startOfDay = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate(),
      );
      startOfDay.setHours(0, 0, 0, 0);
      const startOfDayMillis = startOfDay.getTime();

      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      startOfMonth.setHours(0, 0, 0, 0);
      const startOfMonthmili = startOfMonth.getTime();

      const startOfYear = new Date(today.getFullYear(), 0, 1);
      startOfYear.setHours(0, 0, 0, 0);
      const startOfYearMili = startOfYear.getTime();

      const todayMili = today.getTime();

      const startOfWeek = new Date(
        new Date().setDate(today.getDate() - today.getDay()),
      );
      startOfWeek.setHours(0, 0, 0, 0);
      const startOfWeekMillis = startOfWeek.getTime();

      // ---------- fetch aggregation pipelines in parallel ----------
      const [
        bookingOverallPipe,
        bookingTodayPipe,
        bookingMonthPipe,
        bookingWeekPipe,

        customersOverallPipe,
        customerTodayPipe,
        customerWeekPipe,
        customerMonthPipe,

        driversOverallPipe,
        driverIdlePipe,
        driverOnRidePipe,
        driverOfflinePipe,

        driverReqOverallPipe,
        driverReqTodayPipe,
        driverReqWeekPipe,
        driverReqMonthPipe,

        docsUpdateOverallPipe,
        docsUpdateTodayPipe,
        docsUpdateWeekPipe,
        docsUpdateMonthPipe,

        earningsOverallPipe,
        earningsFaceSet,
        earningsTodayPipe,
        earningsWeekPipe,
        earningsMonthPipe,

        pendingComplaintPipe,
        repliedComplaintPipe,
      ] = await Promise.all([
        this.adminAggregation.bookingoverallmatchQuery(),
        this.adminAggregation.bookingTodaymatchQuery(),
        this.adminAggregation.bookingMonthmatchQuery(),
        this.adminAggregation.bookingWeekmatchQuery(),

        this.adminAggregation.CustomersoverallmatchQuery(),
        this.adminAggregation.CustomerTodaymatchQuery(),
        this.adminAggregation.CustomerWeekmatchQuery(),
        this.adminAggregation.CustomerMonthmatchQuery(),

        this.adminAggregation.DriversoverallmatchQuery(),
        this.adminAggregation.DriverIdleMatchQuery(),
        this.adminAggregation.DriverOnRideMatchQuery(),
        this.adminAggregation.DriverOfflineMatchQuery(),

        this.adminAggregation.DriverRequestsOverallMatchQuery(),
        this.adminAggregation.DriverRequestTodaymatchQuery(),
        this.adminAggregation.DriverRequestWeekmatchQuery(),
        this.adminAggregation.DriverRequestMonthMatchQuery(),

        this.adminAggregation.Docs_update_request_overallmatchQuery(),
        this.adminAggregation.Today_Docs_Updated_RequestTodaymatchQuery(),
        this.adminAggregation.Docs_update_RequestWeekmatchQuery(),
        this.adminAggregation.Monthly_Docs_Updated_RequestQuery(),

        this.adminAggregation.Earningsoverallmatch(),
        this.adminAggregation.face_set(),
        this.adminAggregation.TodayEarningMatch(),
        this.adminAggregation.weekEarningsoverallmatch(),
        this.adminAggregation.monthlyEarningsoverallmatch(),

        this.adminAggregation.PendingComplaintmatchQuery(),
        this.adminAggregation.RepliedComplaintmatchQuery(),
      ]);

      // ---------- run aggregates in parallel (use the pipelines retrieved) ----------
      const aggregatePromises = [
        this.model.booking.countDocuments(bookingOverallPipe),
        this.model.booking.countDocuments(bookingTodayPipe),
        this.model.booking.countDocuments(bookingMonthPipe),
        this.model.booking.countDocuments(bookingWeekPipe),

        this.model.customers.countDocuments(customersOverallPipe),
        this.model.customers.countDocuments(customerTodayPipe),
        this.model.customers.countDocuments(customerWeekPipe),
        this.model.customers.countDocuments(customerMonthPipe),

        this.model.drivers.countDocuments(driversOverallPipe),
        this.model.drivers.countDocuments(driverIdlePipe),
        this.model.drivers.countDocuments(driverOnRidePipe),
        this.model.drivers.countDocuments(driverOfflinePipe),

        this.model.drivers.countDocuments(driverReqOverallPipe),
        this.model.drivers.countDocuments(driverReqMonthPipe),
        this.model.drivers.countDocuments(driverReqWeekPipe),
        this.model.drivers.countDocuments(driverReqTodayPipe),

        this.model.drivers.countDocuments(docsUpdateOverallPipe),
        this.model.drivers.countDocuments(docsUpdateTodayPipe),
        this.model.drivers.countDocuments(docsUpdateWeekPipe),
        this.model.drivers.countDocuments(docsUpdateMonthPipe),

        // earnings pipelines combine face_set with each earning pipeline (preserve original composition)
        this.model.payments.aggregate([earningsOverallPipe, earningsFaceSet]),
        this.model.payments.aggregate([earningsTodayPipe, earningsFaceSet]),
        this.model.payments.aggregate([earningsWeekPipe, earningsFaceSet]),
        this.model.payments.aggregate([earningsMonthPipe, earningsFaceSet]),

        this.model.complaints.countDocuments(pendingComplaintPipe),
        this.model.complaints.countDocuments(repliedComplaintPipe),
      ];

      const [
        OverallBooking,
        TodayBooking,
        MonthlyBooking,
        WeeklyBooking,

        OverallCustomer,
        TodayCustomer,
        WeeklyCustomer,
        MOnthlyCustomer,

        Overalldriver,
        Idledriver,
        OnRidedriver,
        Offlinedriver,

        driverRequestOverall,
        driverRequestMontly,
        driverRequestWeekly,
        driverRequestToday,

        docsUpdateRequest,
        TodaydocsUpdateRequest,
        WeekdocsUpdateRequest,
        MontlydocsUpdateRequest,

        overallearning,
        todayearning,
        weeklyearning,
        monthlyearning,

        Pendingcomplaints,
        repliedcomplaints,
      ]: any[] = await Promise.all(aggregatePromises);

      // ---------- compute TAXES in DB (no full .find() scans) ----------
      const taxAgg = await this.model.booking.aggregate([
        {
          $group: {
            _id: null,
            overallTax: { $sum: { $ifNull: ['$gst', 0] } },
            monthlyTax: {
              $sum: {
                $cond: [
                  { $gte: ['$created_at', startOfMonthmili] },
                  { $ifNull: ['$gst', 0] },
                  0,
                ],
              },
            },
            yearlyTax: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $gte: ['$created_at', startOfYearMili] },
                      { $lte: ['$created_at', todayMili] },
                    ],
                  },
                  { $ifNull: ['$gst', 0] },
                  0,
                ],
              },
            },
          },
        },
      ]);

      const monthlyTax = taxAgg[0]?.monthlyTax || 0;
      const yearlyTax = taxAgg[0]?.yearlyTax || 0;
      const overallTax = taxAgg[0]?.overallTax || 0;

      // ---------- compute DueToApp sums in DB (join payments -> booking) ----------
      // Note: assumes payments.booking_id matches booking._id type. If types differ (string vs ObjectId) adapt accordingly.
      const dueAgg = await this.model.payments.aggregate([
        { $match: { payout_to_driver: 'pending' } },
        {
          $lookup: {
            from: this.model.booking.collection.name, // safe reference to bookings collection name
            localField: 'booking_id',
            foreignField: '_id',
            as: 'booking',
          },
        },
        { $unwind: { path: '$booking', preserveNullAndEmptyArrays: true } },
        {
          $group: {
            _id: null,
            DueToAppoverall: {
              $sum: {
                $add: [
                  { $ifNull: ['$commision_amount', 0] },
                  { $ifNull: ['$booking.gst', 0] },
                ],
              },
            },
            DueToAppYear: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $gte: ['$created_at', startOfYearMili] },
                      { $lte: ['$created_at', todayMili] },
                    ],
                  },
                  {
                    $add: [
                      { $ifNull: ['$commision_amount', 0] },
                      { $ifNull: ['$booking.gst', 0] },
                    ],
                  },
                  0,
                ],
              },
            },
            DueToAppmonth: {
              $sum: {
                $cond: [
                  { $gte: ['$created_at', startOfMonthmili] },
                  {
                    $add: [
                      { $ifNull: ['$commision_amount', 0] },
                      { $ifNull: ['$booking.gst', 0] },
                    ],
                  },
                  0,
                ],
              },
            },
            DueToAppweek: {
              $sum: {
                $cond: [
                  { $gte: ['$created_at', startOfWeekMillis] },
                  {
                    $add: [
                      { $ifNull: ['$commision_amount', 0] },
                      { $ifNull: ['$booking.gst', 0] },
                    ],
                  },
                  0,
                ],
              },
            },
          },
        },
      ]);

      const DueToAppoverall = dueAgg[0]?.DueToAppoverall || 0;
      const DueToAppYear = dueAgg[0]?.DueToAppYear || 0;
      const DueToAppmonth = dueAgg[0]?.DueToAppmonth || 0;
      const DueToAppweek = dueAgg[0]?.DueToAppweek || 0;

      // ---------- format response exactly as original ----------
      return {
        OverallBooking: OverallBooking,
        TodayBooking: TodayBooking,
        MonthlyBooking: MonthlyBooking,
        WeeklyBooking: WeeklyBooking,
        OverallCustomer: OverallCustomer,
        TodayCustomer: TodayCustomer,
        WeeklyCustomer: WeeklyCustomer,
        MonthlyCustomer: MOnthlyCustomer,
        Overalldriver: Overalldriver,
        Idledriver: Idledriver,
        OnRidedriver: OnRidedriver,
        Offlinedriver: Offlinedriver,
        driverRequestOverall: driverRequestOverall,
        driverRequestMontly: driverRequestMontly,
        driverRequestWeekly: driverRequestWeekly,
        docsUpdateRequest: docsUpdateRequest,
        TodaydocsUpdateRequest: TodaydocsUpdateRequest,
        WeekdocsUpdateRequest: WeekdocsUpdateRequest,
        MontlydocsUpdateRequest: MontlydocsUpdateRequest,
        driverRequestToday: driverRequestToday,

        overallEarning: parseFloat(
          overallearning[0]?.total_earning[0]?.total_earning.toFixed(2),
        ),
        todayEarning: parseFloat(
          todayearning[0]?.total_earning[0]?.total_earning.toFixed(2),
        ),
        weeklyEarning: parseFloat(
          weeklyearning[0]?.total_earning[0]?.total_earning.toFixed(2),
        ),
        monthlyEarning: parseFloat(
          monthlyearning[0]?.total_earning[0]?.total_earning.toFixed(2),
        ),

        Pendingcomplaints: Pendingcomplaints,
        repliedcomplaints: repliedcomplaints,
        due_to_app_month: parseFloat(DueToAppmonth.toFixed(2)),
        due_to_app_week: parseFloat(DueToAppweek.toFixed(2)),
        due_to_app_year: parseFloat(DueToAppYear.toFixed(2)),
        overall_payout_due: parseFloat(DueToAppoverall.toFixed(2)),
        montly_tax: parseFloat(monthlyTax.toFixed(2)),
        year_tax: parseFloat(yearlyTax.toFixed(2)),
        overall_tax: parseFloat(overallTax.toFixed(2)),
      };
    } catch (error) {
      throw error;
    }
  }

  async AdminChangePassword(body, id: string) {
    try {
      const data = await this.model.admin.findOne({ _id: id });
      const is_password_valid = await bcrypt.compare(
        body.current_password,
        data.password,
      );
      if (is_password_valid) {
        let password = await bcrypt.hash(body.new_password, 10);
        const update_password = await this.model.admin.updateOne(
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

  async AdminPayout(page, limit) {
    try {

      console.log("page: ", page)
      console.log("limit: ", limit)

      let overall_due_to_app = 0;
      let overall_due_to_driver = 0;
      let tax_to_be_paid = 0;
      let total_balance_in_stripe = 0;

      // ✅ Preload all payments & bookings (huge optimization)
      const allPayments = await this.model.payments.find().lean();
      const allBookings = await this.model.booking.find().lean();
      const allTaxes = await this.model.tax.find().lean();

      // ✅ Create fast lookup map
      const bookingMap = {};
      for (const b of allBookings as any[]) {
        bookingMap[b._id] = b;
      }

      // -----------------------------
      // ✅ 1. Pending cash payments (due to app)
      // -----------------------------
      const pendingCashPayments = allPayments.filter(
        (p) => p.payment_type === 'cash' && p.payout_to_driver === 'pending',
      );

      let totalDueToApp = 0;
      for (const p of pendingCashPayments) {
        const booking = bookingMap[p.booking_id];
        totalDueToApp += (p?.commision_amount || 0) + (booking?.gst || 0);
      }
      overall_due_to_app = parseFloat(totalDueToApp.toFixed(2));

      // -----------------------------
      // ✅ 2. Pending payout amount (sum)
      // -----------------------------
      const pendingPayoutPayments = allPayments.filter(
        (p) => p.payout_to_driver === 'pending',
      );
      let payout_amount = pendingPayoutPayments.reduce(
        (sum, p: any) => sum + parseFloat(p?.payout_amount || 0),
        0,
      );

      // -----------------------------
      // ✅ 3. Pending online/card/wallet payments (due to driver)
      // -----------------------------
      let dueToDriver = 0;

      const pendingOnline = allPayments.filter(
        (p) =>
          ['card', 'wallet', 'pass'].includes(p.payment_type) &&
          p.payout_to_driver === 'pending',
      );

      for (const p of pendingOnline) {
        const booking = bookingMap[p.booking_id];
        dueToDriver +=
          (p?.amount || 0) - (p?.commision_amount || 0) - (booking?.gst || 0);
      }
      overall_due_to_driver = parseFloat(dueToDriver.toFixed(2));

      // -----------------------------
      // ✅ 4. Tax calculation
      // -----------------------------
      let PayTax = 0;
      for (const t of allTaxes) PayTax += t?.amount || 0;

      let TotalCollectTax = 0;
      for (const b of allBookings) TotalCollectTax += b?.gst || 0;

      tax_to_be_paid = parseFloat((TotalCollectTax - PayTax).toFixed(2));

      // -----------------------------
      // ✅ 5. Stripe balance
      // -----------------------------
      total_balance_in_stripe = await this.paymentService.checkGatewayBalance();

      // -----------------------------
      // ✅ 6. Weekly calculation setup
      // -----------------------------
      const weeklyData = {};

      if (allPayments.length > 0) {
        // earliest payment → start week
        const firstDate = new Date(allPayments[0].created_at);
        const firstWeek = new Date(firstDate);
        firstWeek.setDate(firstDate.getDate() - firstDate.getDay());
        firstWeek.setHours(0, 0, 0, 0);

        const current = new Date();
        const lastWeek = new Date(current);
        lastWeek.setDate(current.getDate() + (6 - current.getDay()));
        lastWeek.setHours(23, 59, 59, 999);

        let start = firstWeek;
        let end = new Date(start);

        end.setDate(start.getDate() + 6);
        end.setHours(23, 59, 59, 999);

        while (start <= lastWeek) {
          const key = `${start.toISOString()} to ${end.toISOString()}`;

          weeklyData[key] = {
            total_ride_amount: 0,
            total_rides: 0,
            total_tax_amount: 0,
            online_paid_amount: 0,
            cash_paid_amount: 0,
            payment_due_to_driver: 0,
          };

          start = new Date(end);
          start.setDate(start.getDate() + 1);
          start.setHours(0, 0, 0, 0);

          end = new Date(start);
          end.setDate(start.getDate() + 6);
          end.setHours(23, 59, 59, 999);
        }
      }

      // -----------------------------
      // ✅ 7. Aggregate weekly data
      // -----------------------------
      for (const payment of allPayments) {
        const booking = bookingMap[payment.booking_id];
        if (!booking) continue;

        // Week calculation
        const createdAt = new Date(payment.created_at);
        const start = new Date(createdAt);
        start.setDate(createdAt.getDate() - createdAt.getDay());
        start.setHours(0, 0, 0, 0);

        const end = new Date(start);
        end.setDate(start.getDate() + 6);
        end.setHours(23, 59, 59, 999);

        const key = `${start.toISOString()} to ${end.toISOString()}`;

        // ✅ Ensure week bucket exists
        if (!weeklyData[key]) {
          weeklyData[key] = {
            total_ride_amount: 0,
            total_rides: 0,
            total_tax_amount: 0,
            online_paid_amount: 0,
            cash_paid_amount: 0,
            payment_due_to_driver: 0,
          };
        }

        // Online and offline payments for this booking
        const onlinePaid = allPayments.filter(
          (p) =>
            p.booking_id === payment.booking_id && p.payment_type !== 'cash',
        );
        const cashPaid = allPayments.filter(
          (p) =>
            p.booking_id === payment.booking_id && p.payment_type === 'cash',
        );
        const dueToDriverPayments = allPayments.filter(
          (p) =>
            p.booking_id === payment.booking_id &&
            p.payment_type !== 'cash' &&
            p.payout_to_driver === 'pending',
        );

        const total_due_to_driver = dueToDriverPayments.reduce(
          (sum, p) => sum + (p?.payout_amount || 0),
          0,
        );

        weeklyData[key].total_ride_amount += booking?.total_amount || 0;
        weeklyData[key].total_rides += 1;
        weeklyData[key].total_tax_amount += booking?.gst || 0;

        weeklyData[key].online_paid_amount += onlinePaid.reduce(
          (sum, p) => sum + (p?.amount || 0),
          0,
        );

        weeklyData[key].cash_paid_amount += cashPaid.reduce(
          (sum, p) => sum + (p?.amount || 0),
          0,
        );

        weeklyData[key].payment_due_to_driver += total_due_to_driver;
      }

      // -----------------------------
      // ✅ 8. Format final week response
      // -----------------------------
      const formattedData = [];

      for (const weekKey in weeklyData) {
        const [startStr, endStr] = weekKey.split(' to ');
        const startMs = new Date(startStr).getTime();
        const endMs = new Date(endStr).getTime();

        // Recalculate pending weekly due → stays same logic
        const weekStart = new Date(startStr).valueOf();
        const weekEnd = new Date(endStr).valueOf();

        const pendingOnline = allPayments.filter(
          (p) =>
            p.created_at >= weekStart &&
            p.created_at <= weekEnd &&
            ['card', 'wallet', 'pass'].includes(p.payment_type) &&
            p.payout_to_driver === 'pending',
        );

        let check_due_to_driver = 0;
        for (const p of pendingOnline) {
          const booking = bookingMap[p.booking_id];
          check_due_to_driver += p.amount - p.commision_amount - booking?.gst;
        }

        const offlineDue = allPayments.filter(
          (p) =>
            p.created_at >= weekStart &&
            p.created_at <= weekEnd &&
            p.payment_type === 'cash' &&
            p.pending_amount_status === 'due',
        );

        let total_cash_amount = 0;
        for (const p of offlineDue) {
          const booking = bookingMap[p.booking_id];
          total_cash_amount += (p?.commision_amount || 0) + (booking?.gst || 0);
        }

        formattedData.push({
          week_start: startMs,
          week_end: endMs,
          total_ride_amount: parseFloat(
            weeklyData[weekKey].total_ride_amount.toFixed(2),
          ),
          total_rides: weeklyData[weekKey].total_rides,
          total_tax_amount: parseFloat(
            weeklyData[weekKey].total_tax_amount.toFixed(2),
          ),
          online_paid: parseFloat(
            weeklyData[weekKey].online_paid_amount.toFixed(2),
          ),
          cash_paid: parseFloat(
            weeklyData[weekKey].cash_paid_amount.toFixed(2),
          ),
          payment_due_to_driver: parseFloat(check_due_to_driver.toFixed(2)),
          payment_due_to_app: parseFloat(total_cash_amount.toFixed(2)),
        });
      }

      formattedData.sort((a, b) => b.week_start - a.week_start);

      // Apply pagination if page and limit are provided
      let paginatedData = formattedData;
      let meta = {};
      const pageNum = parseInt(String(page)) || 1;
      const limitNum = parseInt(String(limit)) || 10;
      const startIndex = (pageNum - 1) * limitNum;
      const endIndex = startIndex + limitNum;
      paginatedData = formattedData.slice(startIndex, endIndex);

      meta = {
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(formattedData.length / limitNum),
        total: formattedData.length || 0,
      };

      return {
        total_due_to_app: overall_due_to_app,
        total_due_to_driver: overall_due_to_driver,
        total_tax_to_be_paid: tax_to_be_paid,
        total_balance_in_stripe: total_balance_in_stripe,
        week_data: paginatedData,
        meta: meta,
      };
    } catch (error) {
      throw error;
    }
  }

  async UpdateTax(body, admin_id, timeZone = 'Asia/Calcutta') {
    try {
      const admin = await this.model.admin.findOne({ _id: admin_id });
      const currentDate = momentTz.tz(timeZone).format('DD/MM/YYYY'); // Date in DD/MM/YYYY format
      const currentTime = momentTz.tz(timeZone).format('hh:mm A'); // Time in 12-hour format with AM/PM

      const currentTotalTaxPay = Number(admin.total_tax_pay);

      // Ensure that body.amount is a number
      const amountToAdd = Number(body.amount);

      // Calculate the new total amount
      const total_amount = currentTotalTaxPay + amountToAdd;
      await this.model.admin.updateOne(
        { _id: admin_id },
        { total_tax_pay: total_amount },
      );
      await this.model.tax.create({
        date: currentDate,
        time: currentTime,
        amount: body.amount,
        created_at: momentTz.tz(timeZone),
      });
      return { message: 'Tax update successfully' };
    } catch (error) {
      throw error;
    }
  }

  async TaxTransactionHistory(page, limit) {
    try {
      const skip = (page - 1) * limit;
      const data = await this.model.tax.find().skip(skip).limit(limit);
      const count = await this.model.tax.countDocuments();

      return {
        data: data,
        count: count,
      };
    } catch (error) {
      throw error;
    }
  }

  async ExportTaxTransactionHistory(body) {
    try {
      const start_date = parseInt(body.start_date);
      const end_date = parseInt(body.end_date);
      let data_to_aggregate;

      data_to_aggregate = [
        await this.adminAggregation.DateFilterMatch(start_date, end_date, {}),
        await this.adminAggregation.projectTax()
      ]

      const data = await this.model.tax.aggregate(data_to_aggregate);

      return {
        data: data,
      };
    } catch (error) {
      throw error;
    }
  }

  async total_tax_amount(admin_id) {
    try {
      let total_tax_collected = 0;
      let total_tax_paid = 0;
      let PayTax = 0;
      // Fetch all bookings and calculate total tax collected
      const bookings = await this.model.booking.find({
        booking_status: { $nin: [null, 'cancelled', 'failed'] },
      });
      for (const booking of bookings) {
        total_tax_collected += booking.gst;
      }

      // Fetch the admin details
      const pay_tax = await this.model.tax.find();

      for (const totaltax of pay_tax) {
        PayTax += parseFloat(totaltax.amount.toFixed(2));
      }

      // Calculate the total tax to be paid
      total_tax_paid = PayTax;
      const total_tax_to_be_paid = total_tax_collected - total_tax_paid;

      // Prepare the response
      return {
        total_tax_collected: total_tax_collected.toFixed(2),
        total_tax_paid: total_tax_paid.toFixed(2),
        total_tax_to_be_paid: total_tax_to_be_paid.toFixed(2),
      };
    } catch (error) {
      throw error;
    }
  }

  //   async PayToDriverList(){
  //     try {
  //       let data
  //       let amount
  //       let payment=await this.model.payments.find({payout_to_driver:"pending",payment_type:{$ne:"cash"}})
  //       for(const PaymentData of payment){
  //         let driver=await this.model.drivers.findOne({_id:PaymentData.driver_id})
  // amount =PaymentData.amount-PaymentData.commision_amount
  // data.push({
  //   driver_name:driver.name,
  //   amount:amount,
  //   total_booking:
  // })
  //       }
  //     } catch (error) {
  //       console.log("error",error);
  //       throw error;

  //     }
  //   }

  async PayToAppList(page, limit) {
    try {
      const data = [];

      const paymentData = await this.model.payments.find({
        payout_to_driver: 'pending',
        payment_type: 'cash',
      });

      const driverPayments = {};
      const bookingIds = [];
      const driverIds: any = new Set();

      // Grouping setup
      for (const payment of paymentData) {
        if (!payment.booking_id || !payment.driver_id) {
          continue; // skip broken records
        }
        bookingIds.push(payment.booking_id?.toString());
        driverIds.add(payment.driver_id?.toString());

        if (!driverPayments[payment.driver_id?.toString()]) {
          driverPayments[payment.driver_id?.toString()] = {
            totalAmount: 0,
            bookingCount: 0,
          };
        }
      }

      // Fetch all bookings
      const bookings: any = await this.model.booking.find({
        _id: { $in: bookingIds },
      });

      const bookingMap = {};
      for (const b of bookings) bookingMap[b._id.toString()] = b;

      // Calculate totals
      for (const payment of paymentData) {
        if (!payment.booking_id || !payment.driver_id) continue;
        const booking = bookingMap[payment.booking_id.toString()];

        const commission = payment?.commision_amount || 0;
        const gst = booking?.gst || 0;

        driverPayments[payment.driver_id?.toString()].totalAmount = parseFloat(
          (
            driverPayments[payment.driver_id?.toString()].totalAmount +
            commission +
            gst
          ).toFixed(2),
        );

        driverPayments[payment.driver_id?.toString()].bookingCount += 1;
      }

      // Fetch drivers
      const drivers: any = await this.model.drivers.find({
        _id: { $in: [...driverIds] },
      });

      const driverMap = {};
      for (const d of drivers) driverMap[d._id.toString()] = d;

      // Prepare full grouped result (no pagination yet)
      const fullResult = [];

      for (const driverId of driverIds) {
        const driver = driverMap[driverId.toString()];

        let status;
        if (driver?.is_active && driver?.is_approved && !driver?.is_block && !driver?.is_deleted) {
          status = 'Active';
        } else if (!driver?.is_active && !driver?.is_approved && !driver?.is_block && !driver?.is_deleted) {
          status = 'Inactive';
        } else if (driver?.is_block) {
          status = 'Blocked';
        } else if (driver?.is_deleted) {
          status = 'Deleted';
        }

        console.log("status----------", status)

        fullResult.push({
          driver_name: driver?.name,
          driver_email: driver?.email,
          driver_id: driver?._id,
          amount: driverPayments[driverId.toString()]?.totalAmount,
          total_booking: driverPayments[driverId.toString()]?.bookingCount,
          status,
        });
      }

      // Apply pagination on grouped results
      // const start = ((page || 1) - 1) * (limit || 8);
      const paginatedData = fullResult.slice(0);

      return { data: paginatedData };
    } catch (error) {
      throw error;
    }
  }

  async AdminPayoutExport(body) {
    try {
      let formattedData = [];

      // Fetch all payment records within the date range
      const payments = await this.model.payments.find({
        created_at: { $gte: body.start_date, $lte: body.end_date },
      });

      // Get unique driver IDs from the payment records
      const uniqueDriverIds = Array.from(
        new Set(payments.map((p) => p.driver_id)),
      );

      // Fetch driver details for each unique driver
      const drivers = await this.model.drivers.find({
        _id: { $in: uniqueDriverIds },
      });

      // Iterate over each driver and calculate their stats
      for (const driver of drivers) {
        let totalRides = 0;
        let check_due_to_driver = 0;
        let total_cash_amount = 0;
        let check_due_to_app = 0;

        // Filter payments for the current driver
        const driverPayments = payments.filter(
          (p) => p.driver_id.toString() === driver._id.toString(),
        );

        // Count total rides for the driver
        totalRides = driverPayments.length;

        // Calculate pending card payments due to the driver
        const pendingCardPayments = driverPayments.filter(
          (p) => p.payment_type === 'card' && p.payout_to_driver === 'pending',
        );

        for (const pending of pendingCardPayments) {
          const booking = await this.model.booking.findOne({
            _id: pending.booking_id,
          });
          check_due_to_driver += parseFloat(
            (
              pending.amount -
              pending.commision_amount -
              (booking?.gst || 0)
            ).toFixed(2),
          );
        }

        // Calculate pending cash payments (offline) due to the app
        const offlinePayments = driverPayments.filter(
          (p) => p.payment_type === 'cash' && p.payout_to_driver === 'pending',
        );

        for (const offline of offlinePayments) {
          const booking = await this.model.booking.findOne({
            _id: offline.booking_id,
          });
          total_cash_amount += offline.commision_amount + (booking?.gst || 0);
        }

        check_due_to_app = parseFloat(total_cash_amount.toFixed(2));

        // Add the driver's data to the formatted array
        formattedData.push({
          driver_name: driver.name,
          country_code: driver.country_code,
          phone: driver.phone,
          total_rides: totalRides,
          payment_due_to_driver: parseFloat(check_due_to_driver.toFixed(2)),
          payment_due_to_app: parseFloat(check_due_to_app.toFixed(2)),
        });
      }

      // Sort the data by total rides in descending order
      formattedData.sort((a, b) => b.total_rides - a.total_rides);

      return {
        week_data: formattedData,
      };
    } catch (error) {
      throw error;
    }
  }

  async forgotPassword(body: ForgotPasswordDto) {
    try {
      const fleet = await this.model.Fleet.findOne({ email: body.email });
      if (!fleet) {
        throw new Error('Email is not correct');
      }

      const hashedPassword = bcrypt.hashSync(body.newPassword, 10);
      const updatedFleet = await this.model.Fleet.findOneAndUpdate(
        { email: body.email },
        { password: hashedPassword },
        { new: true },
      );
      
      return {
        message: 'Password updated successfully',
      };
    } catch (error) {
      throw error;
    }
  }

}
