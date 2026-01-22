import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  AssignDriverDto,
  AssignFleetDto,
  CalculateVehiclePriceDto,
  CancelBookingDto,
  CreateBookingByDispatcherDto,
  CreateBookingDto,
  DispatcherBookingStatus,
  DispatcherGetBookingsDto,
  DriverIdDto,
  DriverListOnDispatcherForAssignDto,
  RequestedBy,
  RideCompletedDto,
  RideStatus,
  ScheduleBookingDto,
  Status,
  UpdateBookingDto,
} from './dto/booking.dto';
import axios from 'axios';
import { DbService } from 'src/db/db.service';
import { CommonService } from 'src/common/common.service';
import { v4 as uuidv4 } from 'uuid';
import { count, log, time } from 'console';
import * as mongosse from 'mongoose';
import e from 'express';
import { EventEmitter2 } from '@nestjs/event-emitter';
import mongoose from 'mongoose';
import * as moment from 'moment';
import * as momentTz from 'moment-timezone';
import { BookingAggregation } from './booking.aggregation';
import { Types } from 'mongoose';
import { app } from 'firebase-admin';
import { DriverService } from 'src/driver/driver.service';
import {
  Booking,
  BookingStatus,
  BookingType,
  CommissionType,
  RequestType,
} from './schema/booking.schema';
import { Gender, ride_status, status } from 'src/driver/schema/driver.schema';
import { CouponType } from 'src/coupon/schema/coupon.schema';
import { DriverGateway } from '../driver/driver.gateway';
import { BookingGateway } from './booking.gateway';
import { ActivityService } from 'src/activity/activity.service';
import { WalletType } from 'src/wallet/schema/wallet.schema';
import { EarningType } from 'src/earning/schema/driver-earnings.schema';
import { ServiceType } from 'src/vehicle/schema/vehicle.schema';
import { Response } from 'express';
import * as Handlebars from 'handlebars';
import * as puppeteer from 'puppeteer';
import * as path from 'path';
import * as fs from 'fs';
import * as turf from '@turf/turf';
import * as polyline from '@mapbox/polyline';
import { PaymentType } from 'src/payment/dto/payment.dto';
import { BookingActivites } from 'src/activity/activity-Schema';
import { filter } from 'rxjs';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';
import { LocationType } from 'src/service-location/schema/services-area.schema';
import {
  JobAssignmentAlgorithm,
  PayoutType,
  ServiceTypeForDrivers,
} from 'src/configuration/schema/app-configuration.schema';
import { CentralPointStatus } from 'src/service-area/schema/services-area.schema';
import { UsersType } from 'src/auth/role/user.role';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';

Handlebars.registerHelper('addOne', function (value) {
  return parseInt(value) + 1;
});

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
@Injectable()
export class BookingService {
  constructor(
    private readonly model: DbService,
    private readonly commonService: CommonService,
    private readonly eventEmitter: EventEmitter2,
    private readonly bookingAggregation: BookingAggregation,
    private readonly bookingGateway: BookingGateway,
    private readonly activityService: ActivityService,
    private readonly cashfreeService: CashfreeService,
  ) { }

  @WebSocketServer() server: Server;

  async dispatcherDashboard() {
    try {
      const startOfWeek = moment().startOf('week').valueOf();
      const endOfWeek = moment().endOf('week').valueOf();
      const startOfDay = moment().startOf('week').valueOf();
      const endOfDay = moment().endOf('week').valueOf();
      const startOfMonth = moment().startOf('month').valueOf();
      const endOfMonth = moment().endOf('month').valueOf();
      const request = {
        total: await this.model.booking.countDocuments({
          booking_status: {
            $in: [BookingStatus.Accept, BookingStatus.Request, null],
          },
        }),
        today: await this.model.booking.countDocuments({
          booking_status: {
            $in: [BookingStatus.Accept, BookingStatus.Request, null],
          },
          created_at: {
            $gte: startOfDay,
            $lte: endOfDay,
          },
        }),

        weekly: await this.model.booking.countDocuments({
          booking_status: {
            $in: [BookingStatus.Accept, BookingStatus.Request, null],
          },
          created_at: {
            $gte: startOfWeek,
            $lte: endOfWeek,
          },
        }),

        monthly: await this.model.booking.countDocuments({
          booking_status: {
            $in: [BookingStatus.Accept, BookingStatus.Request, null],
          },
          created_at: {
            $gte: startOfMonth,
            $lte: endOfMonth,
          },
        }),
      };
      const waiting_for_driver = {
        total: await this.model.booking.countDocuments({ driver_id: null }),
        today: await this.model.booking.countDocuments({
          driver_id: null,
          created_at: {
            $gte: startOfDay,
            $lte: endOfDay,
          },
        }),
        weekly: await this.model.booking.countDocuments({
          driver_id: null,
          created_at: {
            $gte: startOfWeek,
            $lte: endOfWeek,
          },
        }),
        monthly: await this.model.booking.countDocuments({
          driver_id: null,
          created_at: {
            $gte: startOfMonth,
            $lte: endOfMonth,
          },
        }),
      };
      const available_driver = {
        total: await this.model.drivers.countDocuments({
          status: status.Online,
        }),
        today: await this.model.drivers.countDocuments({
          status: status.Online,
          created_at: {
            $gte: startOfDay,
            $lte: endOfDay,
          },
        }),
        weekly: await this.model.drivers.countDocuments({
          status: status.Online,
          created_at: {
            $gte: startOfWeek,
            $lte: endOfWeek,
          },
        }),
        monthly: await this.model.drivers.countDocuments({
          status: status.Online,
          created_at: {
            $gte: startOfMonth,
            $lte: endOfMonth,
          },
        }),
      };
      const schedule_assign_to_driver = {
        total: await this.model.booking.countDocuments({
          schedule_date: { $ne: null },
          driver_id: { $ne: null },
        }),
        today: await this.model.booking.countDocuments({
          schedule_date: { $ne: null },
          driver_id: { $ne: null },
          created_at: {
            $gte: startOfDay,
            $lte: endOfDay,
          },
        }),
        weekly: await this.model.booking.countDocuments({
          schedule_date: { $ne: null },
          driver_id: { $ne: null },
          created_at: {
            $gte: startOfWeek,
            $lte: endOfWeek,
          },
        }),
        monthly: await this.model.booking.countDocuments({
          schedule_date: { $ne: null },
          driver_id: { $ne: null },
          created_at: {
            $gte: startOfMonth,
            $lte: endOfMonth,
          },
        }),
      };
      return {
        request,
        waiting_for_driver,
        available_driver,
        schedule_assign_to_driver,
      };
    } catch (error) {
      throw error;
    }
  }

  async socket_booking_accepted(booking_id: string) {
    const booking_details = await this.model.booking.findById(
      new Types.ObjectId(booking_id),
    );

    const drivers = await this.model.drivers.find(
      { currently_send_ride_request_id: new Types.ObjectId(booking_id) },
      { socket_id: 1 },
    );
    const socketIds = drivers.map((res) => res.socket_id);
    return { socketIds, booking_details };
  }

  async BookingLogs(id: string) {
    try {
      return await this.activityService.getAllBookingActivities(id);
      console.log('Cron job running...');
    } catch (error) {
      console.error('Error occurred:', error.message);
    }
  }

  // async getInvoice(res: Response, id: string, timezone: string) {
  //   let data_to_aggregate: any = [
  //     await this.bookingAggregation.match(id),
  //     await this.bookingAggregation.bookingReviewLookup(),
  //     await this.bookingAggregation.customerNameLookup(),
  //     await this.bookingAggregation.customer_unwind(),
  //     await this.bookingAggregation.dispatcherNameLookup(),
  //     await this.bookingAggregation.dispatcher_unwind(),
  //     await this.bookingAggregation.AssignedNameLookup(),
  //     await this.bookingAggregation.Assigned_unwind(),
  //     await this.bookingAggregation.driverNameLookup(),
  //     await this.bookingAggregation.driver_unwind(),
  //     await this.bookingAggregation.vehicleNameLookup(),
  //     await this.bookingAggregation.vehicle_unwind(),
  //     await this.bookingAggregation.vehicleTypeLookup(),
  //     await this.bookingAggregation.CouponDetailLookup(),
  //   ];
  //   let data: any = await this.model.booking.aggregate(data_to_aggregate);

  //   const config = await this.model.appConfiguration.findOne({});

  //   const currency_symbol = this.commonService.getPrefferedCurrencySymbol(config?.currency) || "$";

  //   data = data?.[0];

  //   if (!data) {
  //     throw new HttpException('Booking not found', HttpStatus.NOT_FOUND);
  //   }

  //   console.log("data", data);

  //   const templatePath = path.join(__dirname, '../invoice/booking-invoice.html');
  //   const templateHtml = fs.readFileSync(templatePath, 'utf8');

  //   const template = Handlebars.compile(templateHtml);

  //   const html = template({
  //     ...data,
  //     gst: data?.gst?.toFixed(2),
  //     currency_symbol: currency_symbol || '₹',
  //     requested_by: data?.requested_by ? data?.requested_by.charAt(0).toUpperCase() + data?.requested_by.slice(1) : 'Customer',
  //     created_at: moment(data.created_at).tz(timezone).format('DD MMM YYYY h:mm A'),
  //     payment_status: data.payment_confirmed ? 'Paid' : 'Pending',
  //     driver_name: data.driver_id?.name,
  //     vehicle_type: data.vehicle_id?.[0]?.vehicle_type,
  //     vehicle_number: data.vehicleDetail_id?.number,
  //     customer_name: data?.customer_id?.name || data?.guest_name,
  //     payment_method: data?.payment_method?.charAt(0)?.toUpperCase() + data?.payment_method?.slice(1),
  //     created_by: data?.requested_by
  //       ? data.requested_by.charAt(0).toUpperCase() + data.requested_by.slice(1)
  //       : 'Customer',
  //   });

  //   const browser = await puppeteer.launch({
  //     headless: true,
  //     executablePath: '/usr/bin/google-chrome',
  //     args: ['--no-sandbox', '--disable-setuid-sandbox'],
  //   });
  //   const page = await browser.newPage();

  //   await page.setContent(html, { waitUntil: 'networkidle0' });

  //   const pdfBuffer = await page.pdf({
  //     format: 'A4',
  //     printBackground: true,
  //     margin: { top: '0mm', bottom: '0mm' },
  //   });

  //   await browser.close();

  //   res.set({
  //     'Content-Type': 'application/pdf',
  //     'Content-Disposition': `attachment; filename="invoice-${data?.booking_id || "ride"}.pdf"`,
  //     'Content-Length': pdfBuffer.length,
  //   });

  //   return res.end(pdfBuffer);

  // }
  async getInvoice(res: Response, id: string, timezone: string) {
    let data_to_aggregate: any = [
      await this.bookingAggregation.match(id),
      await this.bookingAggregation.bookingReviewLookup(),
      await this.bookingAggregation.customerNameLookup(),
      await this.bookingAggregation.customer_unwind(),
      await this.bookingAggregation.dispatcherNameLookup(),
      await this.bookingAggregation.dispatcher_unwind(),
      await this.bookingAggregation.AssignedNameLookup(),
      await this.bookingAggregation.Assigned_unwind(),
      await this.bookingAggregation.driverNameLookup(),
      await this.bookingAggregation.driver_unwind(),
      await this.bookingAggregation.vehicleNameLookup(),
      await this.bookingAggregation.vehicle_unwind(),
      await this.bookingAggregation.vehicleTypeLookup(),
      await this.bookingAggregation.CouponDetailLookup(),
    ];

    let data: any = await this.model.booking.aggregate(data_to_aggregate);

    const config = await this.model.appConfiguration.findOne({});
    const currency_symbol =
      this.commonService.getPrefferedCurrencySymbol(config?.currency) || '$';

    data = data?.[0];

    if (!data) {
      throw new HttpException('Booking not found', HttpStatus.NOT_FOUND);
    }

    const template = await this.model.EmailTemplateModel.findOne({
      name: 'booking-invoice',
    });

    const language = this.commonService.getUserLanguage(
      null,
      data?.customer_id || null,
    );

    const content = template[language] || template.english;

    const compiledTemplate = Handlebars.compile(content.body);

    const html = compiledTemplate({
      ...data,
      gst: data?.gst?.toFixed(2),
      currency_symbol: currency_symbol || '₹',
      requested_by: data?.requested_by
        ? data.requested_by.charAt(0).toUpperCase() + data.requested_by.slice(1)
        : 'Customer',
      created_at: moment(data.created_at)
        .tz(timezone)
        .format('DD MMM YYYY h:mm A'),
      payment_status: data.payment_confirmed ? 'Paid' : 'Pending',
      driver_name: data.driver_id?.name,
      vehicle_type: data.vehicle_id?.[0]?.vehicle_type,
      vehicle_number: data.vehicleDetail_id?.number,
      customer_name: data?.customer_id?.name || data?.guest_name,
      payment_method:
        data?.payment_method?.charAt(0)?.toUpperCase() +
        data?.payment_method?.slice(1),
      created_by: data?.requested_by
        ? data.requested_by.charAt(0).toUpperCase() + data.requested_by.slice(1)
        : 'Customer',
    });

    const browser = await puppeteer.launch({
      headless: true,
      executablePath: '/usr/bin/google-chrome',
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '0mm', bottom: '0mm' },
    });

    await browser.close();

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="invoice-${data?.booking_id || 'ride'
        }.pdf"`,
      'Content-Length': pdfBuffer.length,
    });

    return res.end(pdfBuffer);
  }

  private async calculateBaseFee(
    body,
    distance,
    vehicle_pricing,
  ): Promise<{
    base_fee: number;
    return_trip_charges: number;
    insurance_fees: number;
    airport_drop_charges: number;
    airport_pickup_charges: number;
  }> {
    const insurance_fees = Number(vehicle_pricing?.insurance_fees) || 0;
    let airport_pickup_charges = 0,
      airport_drop_charges = 0;

    if (body?.is_airport_pickup) {
      airport_pickup_charges =
        Number(vehicle_pricing?.airport_pickup_charges) || 0;
    }

    if (body?.is_airport_drop) {
      airport_drop_charges = Number(vehicle_pricing?.airport_drop_charges) || 0;
    }

    if (body.request_type === 'hourly') {
      const hourly_rate = Number(vehicle_pricing.hourly_rate || 0);
      const total_hours = Number(body.total_hours || 1);
      const totalKms =
        Number(vehicle_pricing.hourly_max_km || 0) *
        Number(body?.total_hours || 1);

      return {
        base_fee:
          hourly_rate * total_hours +
          airport_pickup_charges +
          airport_drop_charges,
        return_trip_charges: 0,
        insurance_fees: insurance_fees * totalKms,
        airport_drop_charges,
        airport_pickup_charges,
      };
    }

    if (body.request_type === "parcel" || body.request_type === "ride") {
      // const total_km_price = Math.round(distance * vehicle_pricing.distance_price);
      // apply base fee for at least 3 kms
      let base_fee = Number(vehicle_pricing.base_fare);
      const baseKms = Number(vehicle_pricing.base_km || 0);
      if (distance > baseKms) {
        let extraDistance = distance - baseKms;
        base_fee += extraDistance * Number(vehicle_pricing.distance_price);
      }
      return {
        base_fee: base_fee + airport_pickup_charges + airport_drop_charges,
        return_trip_charges: 0,
        insurance_fees: insurance_fees * distance,
        airport_pickup_charges,
        airport_drop_charges,
      };
    }

    if (body.request_type === 'intercity') {
      let return_trip_charges = 0;
      const total_km_price = Math.round(
        distance * Number(vehicle_pricing.interncity_distance_price),
      );

      let base_fee =
        Number(vehicle_pricing.intercity_base_fare) + Number(total_km_price);

      if (body.return_trip) {
        base_fee += total_km_price;
        return_trip_charges = total_km_price;
      }

      if (body.night_stay) {
        base_fee += vehicle_pricing.night_charges;
      }

      return {
        base_fee: base_fee + airport_pickup_charges + airport_drop_charges,
        return_trip_charges,
        insurance_fees: insurance_fees * distance,
        airport_pickup_charges,
        airport_drop_charges,
      };
    }

    throw new HttpException('Invalid request_type', HttpStatus.BAD_REQUEST);
  }

  async create(body: CreateBookingDto, user_id: string) {
    try {
      let base_fee_discount;
      let coupon_price;

      let locationSurchargeMultiplier = 1;

      const configuration: any = await this.model.appConfiguration.find();

      if (!body?.vehicle_id && body?.requested_by === RequestedBy.Driver) {
        const driver = await this.model.drivers.findById(user_id);
        body.vehicle_id = driver?.vehicle_type_id;
      }

      if (!body?.request_type) {
        throw new HttpException(
          'request_type is required',
          HttpStatus.BAD_REQUEST,
        );
      }

      let distance_with_stops = 0;

      if (body?.request_type !== 'hourly') {
        distance_with_stops =
          await this.commonService.calculateDistanceWithStops(
            body.pick_up_lat,
            body.pick_up_long,
            body.drop_lat,
            body.drop_long,
            body.stops,
          );
      }

      let user: any = await this.model.customers.findById({
        _id: new Types.ObjectId(user_id),
      });

      if (body?.requested_by === RequestedBy.Driver) {
        user = await this.model.drivers.findById({
          _id: new Types.ObjectId(user_id),
        });
      }

      //<<<<<<< FIND VEHICLE PRICE >>>>>>>>>>
      let vehicle_pricing: any;
      if (!body?.vehicle_id && body?.vehicle_type_group) {
        // Resolve a representative vehicle for initial estimate
        const vt = await this.model.vehicleType.findOne({ vehicle_type_group: body.vehicle_type_group });
        vehicle_pricing = await this.getPricingToConsider(
          body.pick_up_lat,
          body.pick_up_long,
          vt?._id?.toString(),
          body.request_type,
        );
      } else {
        vehicle_pricing = await this.getPricingToConsider(
          body.pick_up_lat,
          body.pick_up_long,
          body.vehicle_id,
          body.request_type,
        );
      }

      let {
        base_fee,
        return_trip_charges,
        insurance_fees,
        airport_pickup_charges,
        airport_drop_charges,
      } = await this.calculateBaseFee(
        body,
        distance_with_stops,
        vehicle_pricing,
      );

      //<<<<<<<<<< CHECK SURCHARGE AMOUNT IF DATE EXIST  >>>>>>>>>>>>
      const surcharge_amount = await this.check_surcharge_date(
        body.vehicle_id,
        body.pick_up_lat,
        body.pick_up_long,
        user.timeZone,
      );

      //<<<<<<<<< IF COUPON USE THEN CALCULATE COUPON PRICE  >>>>>>>>>
      if (body.coupon_id) {
        coupon_price = await this.calculate_coupon_discount(
          body.coupon_id,
          base_fee,
          user_id,
          surcharge_amount,
        );
        base_fee_discount = base_fee - coupon_price;
      }

      const commission_percentage =
        body?.request_type === 'intercity'
          ? vehicle_pricing?.intercity_commision_percentage || 0
          : vehicle_pricing?.commission_percentage || 0;

      //<<<<<<<< CALCULATE TOTAL AMOUNT ND GST PERCENTAGE AMOUNT  >>>>>>>>>>
      const calculation_data = await this.calculate_booking_amount(
        base_fee,
        coupon_price ? coupon_price : 0,
        Number(surcharge_amount) || 1,
        Number(locationSurchargeMultiplier) || 1,
        Number(commission_percentage) || 0,
        vehicle_pricing,
        Number(insurance_fees) || 0,
      );

      let data;

      data = await this.create_booking(
        body,
        calculation_data,
        coupon_price ? coupon_price : 0,
        user_id,
        distance_with_stops,
        base_fee,
        base_fee_discount,
        vehicle_pricing,
        undefined,
        return_trip_charges,
        insurance_fees,
        airport_pickup_charges,
        airport_drop_charges,
        body?.vehicle_type_group,
      );

      const activity_data: any = {
        ...(body?.requested_by === RequestedBy.Driver
          ? { driverId: user_id }
          : { userId: user_id }),
        action: BookingActivites.Create,
        resource: 'Booking',
        description: 'Booking created',
        booking_id: data?._id,
        payload: {
          created_by:
            body.requested_by === RequestedBy.Driver ? 'driver' : 'customer',
        },
      };

      await this.activityService.logActivity(activity_data);

      if (body.requested_by === RequestedBy.Driver) {
        const isAvailablePass =
          await this.commonService.checkHaveActiveSubscription(user_id);

        if (
          body?.request_type === 'parcel' &&
          !vehicle_pricing.service_type?.includes(ServiceType.Parcel)
        ) {
          throw new HttpException(
            {
              error_code:
                'Your vehicle type is not eligible for parcel delivery. Please select another ride type.',
              error_description:
                'Your vehicle type is not eligible for parcel delivery. Please select another ride type.',
            },
            HttpStatus.BAD_REQUEST,
          );
        } else if (
          body?.request_type === 'ride' &&
          !vehicle_pricing.service_type?.includes(ServiceType.Ride)
        ) {
          throw new HttpException(
            {
              error_code:
                'Your vehicle type is not eligible for local rides. Please select another ride type.',
              error_description:
                'Your vehicle type is not eligible for local rides. Please select another ride type.',
            },
            HttpStatus.BAD_REQUEST,
          );
        } else if (
          body?.request_type === 'intercity' &&
          !vehicle_pricing.service_type?.includes(ServiceType.Intercity)
        ) {
          throw new HttpException(
            {
              error_code:
                'Your vehicle type is not eligible for intercity rides. Please select another ride type.',
              error_description:
                'Your vehicle type is not eligible for intercity rides. Please select another ride type.',
            },
            HttpStatus.BAD_REQUEST,
          );
        } else if (
          body?.request_type === 'hourly' &&
          !vehicle_pricing.service_type?.includes(ServiceType.Hourly)
        ) {
          throw new HttpException(
            {
              error_code:
                'Your vehicle type is not eligible for hourly rides. Please select another ride type.',
              error_description:
                'Your vehicle type is not eligible for hourly rides. Please select another ride type.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }

        const driver = await this.model.drivers.findOne({
          _id: user_id,
        });

        if (!isAvailablePass.isAvailable && driver?.payout_mode === PayoutType.SUBSCRIPTION) {
          throw new HttpException(
            {
              error_code:
                'You have no active pass. Please purchase a pass to book a ride.',
              error_description:
                'You have no active pass. Please purchase a pass to book a ride.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }

        const driver_vehicle_detail = await this.model.vehicle_detail.findOne({
          driver_id: user_id,
          status: 'active',
        });

        let update_data = {
          driver_id: user_id,
          booking_status: BookingStatus.Accept,
          vehicleDetail_id: driver_vehicle_detail._id,
          ride_status: 'reached_at_pickup',
          is_ride_started: true,
          guest_name: body?.guest_name,
          guest_phone: body?.guest_phone,
          guest_country_code: body?.guest_country_code,
          requested_by: RequestedBy?.Driver,
          arrived_pickup_loc_at: Date.now(),
        };

        let driver_update_data = {
          ride_status: ride_status.busy,
          current_booking: data?._id,
        };

        await this.update_booking_with_id(data?._id, update_data);

        await this.model.declined_bookings.create({
          booking_id: data?._id,
          driver_id: user_id,
          status: 'accepted',
        });

        await this.update_driver_status(user_id, driver_update_data);

        activity_data.payload.created_by = 'driver';
      } else {
        //<<<<<<<<<< CREATE BOOKING  >>>>>>>>>>>
        await this.model.customers.updateOne(
          { _id: data.customer_id },
          { current_booking: data._id },
        );

        //<<<<<<<< SEND PUSH TO NEAREST DRIVERS >>>>>>>>>>>
        this.send_ride_request_to_drivers(data, user_id)
          .then(() => {
            console.log('Push sent to nearest drivers');
          })
          .catch((error) => {
            console.log('Error sending push to nearest drivers', error);
          });
      }

      return {
        message: 'Booking successfully created',
        data: data,
      };
    } catch (error) {
      throw error;
    }
  }

  async createBookingByDispatcher(
    body: CreateBookingByDispatcherDto,
    user_id: string,
  ) {
    try {
      let customer = body.user_id;

      // ================= CREATE TEMP CUSTOMER =================
      if (!body.user_id) {
        const user = await this.model.customers.create({
          temp_email: body.email,
          name: body.name,
          temp_country_code: body.country_code,
          temp_phone: body.phone,
        });
        customer = String(user?._id);
      }

      // ================= CREATE SCHEDULED BOOKING =================
      const create = await this.schedule_booking(body, customer, user_id);

      // ================= NOTIFY CUSTOMER =================
      if (body.user_id) {
        const session = await this.model.sessions.findOne({
          user_id: body.user_id,
        });

        if (session?.fcm_token) {
          const customerData = await this.model.customers
            .findOne({ _id: body.user_id })
            .lean();

          const language = customerData?.preferred_language || 'english';

          const template = await this.model.NotificationTemplateModel.findOne({
            key: 'DISPATCHER_RIDE_SCHEDULED',
          }).lean();

          if (!template) {
            throw new Error('DISPATCHER_RIDE_SCHEDULED template not found');
          }

          const lang = template[language] ? language : 'english';

          const bookingScheduleString = moment(body.scheduled_date)
            .add(5, 'hours')
            .add(30, 'minutes')
            .format('DD MMM YYYY HH:mm');

          const title = template[lang].title;
          const bodyText = template[lang].body.replace(
            '{{scheduled_datetime}}',
            bookingScheduleString,
          );

          const push_data = {
            title: title,
            message: bodyText,
          };

          const data = {
            booking: create,
            type: 'dispatcher_request',
            title: title,
            body: bodyText,
          };

          await this.commonService.send_notification(
            push_data,
            session.fcm_token,
            data,
          );
        }
      }

      return create;
    } catch (error) {
      throw error;
    }
  }

  async schedule_booking(
    body: ScheduleBookingDto,
    customer_id: string,
    dispatcher_id?: string,
  ) {
    try {
      let base_fee_discount;
      let coupon_price;
      const currentTime = Date.now(); // Current time in milliseconds

      let locationSurchargeMultiplier = 1;

      if (!body?.request_type) {
        throw new HttpException(
          'request_type is required',
          HttpStatus.BAD_REQUEST,
        );
      }

      const configuration: any = await this.model.appConfiguration.find();

      // if ((body?.request_type === "parcel" || body?.request_type === "ride") && configuration?.[0]?.use_service_area) {

      //   const serviceLocationCheck = await this.commonService.checkPickupAndDropoff(
      //     Number(body.pick_up_long),
      //     Number(body.pick_up_lat),
      //     Number(body.drop_long),
      //     Number(body.drop_lat)
      //   )

      //   if (!serviceLocationCheck?.success) {
      //     throw new HttpException(
      //       serviceLocationCheck?.reason || "Service is not available at this location",
      //       HttpStatus.BAD_REQUEST
      //     )
      //   }

      //   locationSurchargeMultiplier = serviceLocationCheck?.serviceArea?.surcharge;

      // }

      // if (body?.request_type === "intercity" && configuration?.[0]?.use_service_area) {

      //   const serviceLocationCheck = await this.commonService.findNearestServiceArea(
      //     Number(body.pick_up_long),
      //     Number(body.pick_up_lat)
      //   );

      //   if (!serviceLocationCheck?.isInside) {
      //     throw new HttpException(
      //       "Our pickup service is not available at this location",
      //       HttpStatus.BAD_REQUEST
      //     )
      //   }

      // }

      const scheduleBooking = await this.model.booking.find({
        customer_id: customer_id,
        booking_type: 'schedule',
      });
      for (const booking of scheduleBooking) {
        const scheduleTime = booking.schedule_date;
        const oneHourBefore = scheduleTime - 60 * 60 * 1000; // One hour before the scheduled time
        const oneHourAfter = scheduleTime + 60 * 60 * 1000; // One hour after the scheduled time

        if (
          body.scheduled_date >= oneHourBefore &&
          body.scheduled_date <= oneHourAfter
        ) {
          throw new HttpException(
            {
              error_code: 'already_scheduled',
              error_description: 'already_scheduled',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      let distance_with_stops = 0;
      if (body?.request_type !== 'hourly') {
        distance_with_stops =
          await this.commonService.calculateDistanceWithStops(
            body.pick_up_lat,
            body.pick_up_long,
            body.drop_lat,
            body.drop_long,
            body.stops,
          );
      }
      //<<<<<<< FIND VEHICLE PRICES >>>>>>>>>>
      const vehicle_pricing: any = await this.getPricingToConsider(
        body.pick_up_lat,
        body.pick_up_long,
        body.vehicle_id,
        body.request_type,
      );

      const {
        base_fee,
        return_trip_charges,
        insurance_fees,
        airport_drop_charges,
        airport_pickup_charges,
      } = await this.calculateBaseFee(
        body,
        distance_with_stops,
        vehicle_pricing,
      );

      const user: any = await this.model.customers.findById({
        _id: new Types.ObjectId(customer_id),
      });

      //<<<<<<<<<< CHECK SURCHARGE AMOUNT IF DATE EXIST >>>>>>>>>>>>
      const surcharge_amount = await this.check_surcharge_date(
        body.vehicle_id,
        body.pick_up_lat,
        body.pick_up_long,
        user.timeZone,
        body.scheduled_date,
      );

      //<<<<<<<<< IF COUPON USE THEN CALCULATE COUPON PRICE  >>>>>>>>>
      if (body.coupon_id) {
        coupon_price = await this.calculate_coupon_discount(
          body.coupon_id,
          base_fee,
          customer_id,
          surcharge_amount,
        );
        base_fee_discount = base_fee - coupon_price;
      }

      const commission_percentage =
        body?.request_type === 'intercity'
          ? vehicle_pricing?.intercity_commision_percentage || 0
          : vehicle_pricing?.commission_percentage || 0;

      //<<<<<<<< CALCULATION TOTAL AMOUNT >>>>>>>>>
      const calculation_data = await this.calculate_booking_amount(
        base_fee,
        coupon_price ? coupon_price : 0,
        Number(surcharge_amount) || 1,
        Number(locationSurchargeMultiplier) || 1,
        Number(commission_percentage) || 0,
        vehicle_pricing,
        Number(insurance_fees) || 0,
      );

      if (body?.payment_method === PaymentType.Pass) {
        const havePass = await this.commonService.checkHaveActivePassForBooking(
          body?.vehicle_id,
          {
            vehicle_id: body?.vehicle_id,
            time: body?.scheduled_date,
          },
        );

        if (!havePass?.isAvailable) {
          throw new HttpException(
            {
              error_code: 'No active pass available for this booking.',
              error_description: 'No active pass available for this booking.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      //<<<<<<<<<<<< CREATE BOOKING >>>>>>>>>>>>>
      const data = await this.create_booking(
        body,
        calculation_data,
        coupon_price ? coupon_price : 0,
        customer_id,
        distance_with_stops,
        base_fee,
        base_fee_discount,
        vehicle_pricing,
        dispatcher_id,
        return_trip_charges,
        insurance_fees,
        airport_pickup_charges,
        airport_drop_charges,
      );

      const activity_data: any = {
        userId: customer_id,
        action: BookingActivites.Create,
        resource: 'Booking',
        description: 'Booking created',
        booking_id: data?._id,
        payload: {
          created_by: 'customer',
        },
      };

      await this.activityService.logActivity(activity_data);

      return data;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  // async update(body: UpdateBookingDto, booking_id) {
  //   try {
  //     //<<<<<<<<<<<< FETCH BOOKING DETAILS >>>>>>>>>>>>
  //     const booking: any = await this.find_booking_with_id(booking_id);

  //     //<<<<<<<<<< CALCULATE DISTANCE WITH STOP >>>>>>>>>>>>
  //     const distance_with_stops =
  //       await this.commonService.calculateDistanceWithStops(
  //         booking.pickup_lat,
  //         booking.pickup_long,
  //         booking.drop_lat,
  //         booking.drop_long,
  //         body.stops,
  //       );

  //     //<<<<<<< FIND VEHICLE PRICES >>>>>>>>>>
  //     const vehicle_pricing: any = await this.model.vehicle.findOne({
  //       vehicle_id: booking.vehicle_id,
  //     });
  //     const configuration: any = await this.model.appConfiguration.find();
  //     let coupon_price;
  //     //<<<<<<<<<< CALCULATE DISTANCE PRICE >>>>>>>>>>>
  //     const total_km_price = Math.round(
  //       distance_with_stops * vehicle_pricing.distance_price,
  //     );
  //     //<<<<<<<<<< CALCULAT BASE FEE WITH ADDING MIN BASE FARE AND DISTANCE PRICE >>>>>>>>>>>
  //     const base_fee =
  //       Number(vehicle_pricing.base_fare) + Number(total_km_price);
  //     const user: any = await this.model.customers.findById({
  //       _id: new Types.ObjectId(booking.customer_id),
  //     });

  //     //<<<<<<<<<< CHECK SURCHARGE AMOUNT IF DATE EXIST >>>>>>>>>>>>
  //     const surcharge_amount = await this.check_surcharge_date(
  //       booking.vehicle_id,
  //       booking.pickup_lat,
  //       booking.pickup_long,
  //       user.timeZone,
  //     );
  //     //<<<<<<<<< IF COUPON USE THEN CALCULATE COUPON PRICE  >>>>>>>>>
  //     if (booking.coupon_id) {
  //       coupon_price = await this.calculate_coupon_discount(
  //         booking.coupon_id,
  //         base_fee,
  //         booking.customer_id._id,
  //         surcharge_amount,
  //       );
  //     }

  //     const commission_percentage =
  //       booking?.request_type === 'intercity'
  //         ? vehicle_pricing?.intercity_commision_percentage || 0
  //         : vehicle_pricing?.commission_percentage || 0;

  //     //<<<<<<<< CALCULATION TOTAL AMOUNT >>>>>>>>>
  //     const calculation_data = await this.calculate_booking_amount(
  //       base_fee,
  //       coupon_price ? coupon_price : 0,
  //       Number(surcharge_amount) || 1,
  //       1,
  //       commission_percentage || 0,
  //       booking,
  //       0,
  //     );
  //     //<<<<<<< UPDATE BOOKING >>>>>>>>>>>
  //     await this.model.booking.updateOne(
  //       { _id: booking_id },
  //       {
  //         base_fee: base_fee,
  //         stops: body.stops,
  //         gst:
  //           calculation_data?.commission_gst_amount +
  //           calculation_data?.payout_gst_amount,
  //         commission_gst_amount: calculation_data?.commission_gst_amount,
  //         payout_gst_amount: calculation_data?.payout_gst_amount,
  //         coupon_discount: coupon_price ? coupon_price : 0,
  //         total_amount: calculation_data?.total_amount,
  //         distance_in_km: distance_with_stops,
  //         app_commission: calculation_data?.app_commission,
  //       },
  //     );
  //     // >>>>>>>> FETCH DRIVER FCM TOKEN AND SEND THE PUSH NOTIFICATION >>>>>>>>>>
  //     if (booking.driver_id) {
  //       let driver = await this.model.drivers.findOne({
  //         _id: booking.driver_id,
  //       });
  //       let driverFcm_token = await this.model.sessions.find({
  //         user_id: booking.driver_id,
  //         scope: 'driver',
  //       });

  //       const key = 'stop_update_title';
  //       const key_1 = 'stop_update_description';
  //       const stop_title = await this.commonService.localization(
  //         driver.preferred_language,
  //         key,
  //       );
  //       const stop_description = await this.commonService.localization(
  //         driver.preferred_language,
  //         key_1,
  //       );
  //       const booking_data: any = await this.find_booking_with_id(booking_id);

  //       for (const fcm_token of driverFcm_token) {
  //         let pushData = {
  //           title: stop_title[driver.preferred_language],
  //           message: stop_description[driver.preferred_language],
  //         };
  //         let data_push = {
  //           booking: booking_data,
  //           type: 'booking_update',
  //           title: stop_title[driver.preferred_language],
  //           body: stop_description[driver.preferred_language],
  //         };
  //         this.commonService.send_notification(
  //           pushData,
  //           fcm_token.fcm_token,
  //           data_push,
  //         );
  //       }
  //     }
  //     return { message: 'Booking update successfully' };
  //   } catch (error) {
  //     console.log('error', error);
  //     throw error;
  //   }
  // }

  async update(body: UpdateBookingDto, booking_id) {
    try {
      //<<<<<<<<<<<< FETCH BOOKING DETAILS >>>>>>>>>>>>
      const booking: any = await this.find_booking_with_id(booking_id);

      //<<<<<<<<<< CALCULATE DISTANCE WITH STOP >>>>>>>>>>>>
      const distance_with_stops =
        await this.commonService.calculateDistanceWithStops(
          booking.pickup_lat,
          booking.pickup_long,
          booking.drop_lat,
          booking.drop_long,
          body.stops,
        );

      //<<<<<<< FIND VEHICLE PRICES >>>>>>>>>>
      const vehicle_pricing: any = await this.model.vehicle.findOne({
        vehicle_id: booking.vehicle_id,
      });

      const configuration: any = await this.model.appConfiguration.find();
      let coupon_price;

      //<<<<<<<<<< CALCULATE DISTANCE PRICE >>>>>>>>>>>
      const total_km_price = Math.round(
        distance_with_stops * vehicle_pricing.distance_price,
      );

      //<<<<<<<<<< BASE FEE >>>>>>>>>>>
      const base_fee =
        Number(vehicle_pricing.base_fare) + Number(total_km_price);

      const user: any = await this.model.customers.findById({
        _id: new Types.ObjectId(booking.customer_id),
      });

      //<<<<<<<<<< SURCHARGE >>>>>>>>>>>>
      const surcharge_amount = await this.check_surcharge_date(
        booking.vehicle_id,
        booking.pickup_lat,
        booking.pickup_long,
        user.timeZone,
      );

      //<<<<<<<<<< COUPON >>>>>>>>>>>>
      if (booking.coupon_id) {
        coupon_price = await this.calculate_coupon_discount(
          booking.coupon_id,
          base_fee,
          booking.customer_id._id,
          surcharge_amount,
        );
      }

      const commission_percentage =
        booking?.request_type === 'intercity'
          ? vehicle_pricing?.intercity_commision_percentage || 0
          : vehicle_pricing?.commission_percentage || 0;

      //<<<<<<<<<< FINAL CALCULATION >>>>>>>>>>>>
      const calculation_data = await this.calculate_booking_amount(
        base_fee,
        coupon_price ? coupon_price : 0,
        Number(surcharge_amount) || 1,
        1,
        commission_percentage || 0,
        booking,
        0,
      );

      //<<<<<<<<<< UPDATE BOOKING >>>>>>>>>>>>
      await this.model.booking.updateOne(
        { _id: booking_id },
        {
          base_fee: base_fee,
          stops: body.stops,
          gst:
            calculation_data?.commission_gst_amount +
            calculation_data?.payout_gst_amount,
          commission_gst_amount: calculation_data?.commission_gst_amount,
          payout_gst_amount: calculation_data?.payout_gst_amount,
          coupon_discount: coupon_price ? coupon_price : 0,
          total_amount: calculation_data?.total_amount,
          distance_in_km: distance_with_stops,
          app_commission: calculation_data?.app_commission,
        },
      );

      // =====================================================
      // NOTIFY DRIVER (STOP UPDATED)  ✅ FIXED PART
      // =====================================================
      if (booking.driver_id) {
        const driver = await this.model.drivers.findOne({
          _id: booking.driver_id,
        });

        const driverSessions = await this.model.sessions.find({
          user_id: booking.driver_id,
          scope: 'driver',
        });

        const template = await this.model.NotificationTemplateModel.findOne({
          key: 'BOOKING_STOP_UPDATED',
        }).lean();

        if (template) {
          const language = driver?.preferred_language || 'english';
          const lang = template[language] ? language : 'english';

          const booking_data: any = await this.find_booking_with_id(booking_id);

          const bookingObj = {
            _id: booking_data._id,
            booking_for: booking_data.booking_for,
            customer_id: booking_data.customer_id,
            company_client_id: booking_data.company_client_id,
            company_id: booking_data.company_id,
            agent_id: booking_data.agent_id,
            agent_customer_id: booking_data.agent_customer_id,
            payment_method: booking_data.payment_method,

            pickup_address: booking_data.pickup_address,
            pickup_lat: booking_data.pickup_lat,
            pickup_long: booking_data.pickup_long,

            drop_address: booking_data.drop_address,
            drop_lat: booking_data.drop_lat,
            drop_long: booking_data.drop_long,

            request_type: booking_data.request_type,
            total_rental_hours: booking_data.total_rental_hours,
            schedule_date: booking_data.schedule_date,

            distance_in_km: booking_data.distance_in_km,
            night_charges: booking_data.night_stay_charges,
            return_trip_charges: booking_data.return_trip_charges,

            total_amount: booking_data.total_amount,
            base_fee_with_discount: booking_data.base_fee_with_discount,
            base_fee: booking_data.base_fee,

            is_ride_started: booking_data.is_ride_started,
            you_earn: booking_data.you_earn,
            booking_status: booking_data.booking_status,
            ride_status: booking_data.ride_status,
            arrived_at_stop_1: booking.arrived_at_stop_1,
            arrived_at_stop_2: booking.arrived_at_stop_2,
            arrived_pickup_loc_at: booking.arrived_pickup_loc_at,
          };

          for (const session of driverSessions) {
            await this.commonService.send_notification(
              {
                title: template[lang].title,
                message: template[lang].body,
              },
              session.fcm_token,
              {
                booking: bookingObj, //booking_data,
                type: 'booking_update',
                title: template[lang].title,
                body: template[lang].body,
              },
            );
          }
        }
      }

      return { message: 'Booking update successfully' };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async availableDriverforThisBooking(id: string, payload: DriverIdDto) {
    try {
      let query: any = {};

      const options = await this.commonService.set_options(
        payload?.pagination,
        payload?.limit,
      );

      const allVehicleType = await this.model.vehicleType.find().lean();

      const vehicleTypeMap = new Map();

      allVehicleType.forEach((vehicleType) => {
        vehicleTypeMap.set(vehicleType._id?.toString(), vehicleType);
      });

      if (payload.status === Status.AvailableNow) {
        const schedule_booking = await this.model.booking
          .find({
            booking_type: BookingType.Schedule,
            schedule_date: {
              $gte: moment().subtract(30, 'minutes').valueOf(),
              $lt: moment().add(30, 'minutes').valueOf(),
            },
          })
          .select('driver_id');

        const current_booking = await this.model.booking
          .find({
            booking_status: {
              $nin: [
                BookingStatus.Cancelled,
                BookingStatus.Completed,
                BookingStatus.Failed,
              ],
            },
            created_at: {
              $gte: moment().add(30, 'minutes').valueOf(), // More than 30 minutes ago
            },
          })
          .select('driver_id');

        const excludedDriverIds = [
          ...schedule_booking.map((driver) => driver.driver_id),
          ...current_booking.map((driver) => driver.driver_id),
        ];

        query = {
          status: 'online',
          is_active: true,
          is_deleted: false,
          is_block: false,
          is_approved: true,
          ...(payload?.search && {
            $or: [
              { name: { $regex: payload?.search, $options: 'i' } },
              { phone: { $regex: payload?.search, $options: 'i' } },
            ],
          }),
          _id: { $nin: excludedDriverIds },
        };
        let data = await this.model.drivers.find(query, {}, options).lean();
        data = data.map((driver) => {
          const vehicleType = vehicleTypeMap.get(
            driver.vehicle_type_id?.toString(),
          );
          return {
            ...driver,
            vehicleDetails: vehicleType || null,
          };
        });
        const count = await this.model.drivers.countDocuments(query);
        return { data, count: count };
      } else {
        const booking = await this.model.booking
          .findOne({ _id: new Types.ObjectId(id) })
          .populate('driver_id');
        if (booking) {
          const schedule_booking = await this.model.booking
            .find({
              booking_type: BookingType.Schedule,
              schedule_date: {
                $gte: moment(booking.schedule_date)
                  .subtract(30, 'minutes')
                  .valueOf(),
                $lt: moment(booking.schedule_date).add(30, 'minutes').valueOf(),
              },
            })
            .select('driver_id');

          const current_booking = await this.model.booking
            .find({
              booking_status: {
                $nin: [
                  BookingStatus.Cancelled,
                  BookingStatus.Completed,
                  BookingStatus.Failed,
                ],
              },
              created_at: {
                $gte: moment(booking.schedule_date)
                  .add(30, 'minutes')
                  .valueOf(), // More than 30 minutes ago
              },
            })
            .select('driver_id');

          const excludedDriverIds = [
            ...schedule_booking.map((driver) => driver.driver_id),
            ...current_booking.map((driver) => driver.driver_id),
          ];

          query = {
            status: 'online',
            vehicle_type_id: booking?.vehicle_id,
            is_deleted: false,
            is_block: false,
            is_active: true,
            is_approved: true,
            ...(payload?.search && {
              $or: [
                { name: { $regex: payload?.search, $options: 'i' } },
                { phone: { $regex: payload?.search, $options: 'i' } },
              ],
            }),
            _id: { $nin: excludedDriverIds },
          };
        }

        let driver: any = booking?.driver_id;

        if (!booking) {
          query = {
            status: status.Online,
            is_deleted: false,
            is_block: false,
            is_active: true,
            is_approved: true,
            ...(payload?.search && {
              $or: [
                { name: { $regex: payload?.search, $options: 'i' } },
                { phone: { $regex: payload?.search, $options: 'i' } },
              ],
            }),
          };
        }
        let data = await this.model.drivers.find(query, {}, options).lean();
        data = data.map((driver) => {
          const vehicleType = vehicleTypeMap.get(
            driver.vehicle_type_id?.toString(),
          );
          console.log(vehicleType, 'vehicleType');
          return {
            ...driver,
            vehicleDetails: vehicleType,
          };
        });
        const count = await this.model.drivers.countDocuments(query);
        if (driver) data.push(driver);
        return { data, count: driver ? data.length : count };
      }
    } catch (error) {
      console.log(error);
      throw error;
    }
  }

  async waitingForDriver(payload: DriverIdDto) {
    try {
      const query = {
        driver_id: { $exists: false, $eq: null },
        schedule_date: { $gt: moment().valueOf() },
      };
      const options = await this.commonService.set_options(
        payload?.pagination,
        payload?.limit,
      );
      const data = await this.model.booking.find(query, {}, options).populate([
        { path: 'customer_id', select: 'name' },
        { path: 'agent_id', select: 'name' },
        { path: 'agent_customer_id', select: 'name' },
        { path: 'driver_id', select: 'name' },
      ]);
      const count = await this.model.booking.countDocuments(query);
      return { data, count };
    } catch (error) {
      console.log(error);
      throw error;
    }
  }

  async get_booking(id, payload) {
    try {
      let user;
      if (payload.scope === 'driver') {
        user = await this.model.drivers.findOne({
          _id: payload.user_id,
        });
      } else if (payload.scope === 'customer') {
        user = await this.model.customers.findOne({
          _id: payload.user_id,
        });
      } else if (payload.scope === 'agent') {
        user = await this.model.agents.findOne({
          _id: payload.user_id,
        });
      }
      //<<<<<<<< FETCH BOOKING DETAIL >>>>>>>>>
      const booking: any = await this.model.booking
        .findOne({ _id: id })
        .populate([
          { path: 'customer_id' },
          { path: 'driver_id', select: '-alternate_vehicle_types' },
          { path: 'vehicle_id' },
          { path: 'vehicleDetail_id' },
          // { path: 'agent_id' },
          // { path: 'agent_customer_id' },
          // { path: 'company_id' },
          // { path: 'company_client_id' },
        ]).lean();
      const customer = await this.model.customers.findOne({ _id: booking.customer_id?._id });

      if (booking?.payment_method === "cash") {
        booking.gst = 0;
        booking.commission_gst_amount = 0;
        booking.payout_gst_amount = 0;
      }

      await this.model.booking.updateOne({ _id: id }, { $set: booking });

      console.log(booking, 'booking');
      //<<<<<<<< CONVERT THE PRICE DETAIL WITH USER PREFFERED CURRENCY >>>>>>>>>
      if (user.preferred_currency === 'USD') {
        return {
          data: {
            ...booking,
            pending_pay_amount: Number(customer?.pending_amount || 0) || 0
          }
        };
      } else {
        let convertcurrencydata = {
          base_fee: booking.base_fee,
          base_fee_with_discount: booking.base_fee_with_discount,
          coupon_discount: booking.coupon_discount,
          gst: booking.gst,
          total_amount: booking.total_amount,
          waiting_charge: booking.stop_charges,
          tip: booking.tip_driver,
          toll_charge: booking.toll_price,
          surcharge_amount: booking.surcharge_amount,
        };

        const response = await this.convert_currency_get_booking(
          user.preferred_currency,
          convertcurrencydata,
        );

        const bookingWithConvertedFees = {
          ...booking._doc,
          base_fee: response.convertedBaseFee,
          total_amount: response.convertedTotalAmount,
          gst: response.convertedGstAmount,
          coupon_discount: response.convertedCouponAmount,
          stop_charges: response.convertedStopCharges,
          base_fee_with_discount: response.convertedBaseFeeWithDiscount,
          toll_price: response.convertedTollCharge,
          tip_driver: response.convertedTipAmount,
          surcharge_amount: response.convertedSurchargeAmount,
          pending_pay_amount: Number(user?.pending_amount || 0) || 0
        }
        return { data: bookingWithConvertedFees };
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async available_rides(body: CalculateVehiclePriceDto, customer_id) {
    try {
      let surcharge_amount;
      let tax;
      let tax_with_conversion;
      let surcharge_amount_with_conversion;
      let base_fee;
      let vehicle_name_with_localization;
      let user = await this.model.customers.findOne({ _id: customer_id });
      let company = await this.model.CompanyModel.findOne({ _id: customer_id });

      if (!body?.request_type) {
        throw new HttpException(
          'request_type is required',
          HttpStatus.BAD_REQUEST,
        );
      }

      let config: any = await this.model.appConfiguration.findOne();

      let distance = 0;

      if (body?.request_type !== 'hourly') {
        distance = await this.commonService.calculateDistanceWithStops(
          body.pick_up_lat,
          body.pick_up_long,
          body.drop_lat,
          body.drop_long,
          body.stops,
        );
      }

      //Available vehicles under 7km radius
      const availableVehicleIds: any = await this.check_rides_under_5km_radius(
        body.pick_up_lat,
        body.pick_up_long,
        body.filter,
        body.gender_prefrence,
      );

      let vehicle_detail: any = await this.model.vehicle
        .find({ is_active: true })
        .populate({ path: 'vehicle_id' });

      let vehicle_pricings = await Promise.all(
        vehicle_detail.map((vehicle) => {
          return this.getPricingToConsider(
            body?.pick_up_lat,
            body?.pick_up_long,
            vehicle.vehicle_id,
            body?.request_type,
          );
        }),
      );

      const vehicleData: any[] = [];

      for (const vehicle of vehicle_pricings) {
        if (
          body?.request_type === 'parcel' &&
          !vehicle.service_type?.includes(ServiceType.Parcel)
        ) {
          continue;
        } else if (
          body?.request_type === 'ride' &&
          !vehicle.service_type?.includes(ServiceType.Ride)
        ) {
          continue;
        } else if (
          body?.request_type === 'intercity' &&
          !vehicle.service_type?.includes(ServiceType.Intercity)
        ) {
          continue;
        } else if (
          body?.request_type === 'hourly' &&
          !vehicle.service_type?.includes(ServiceType.Hourly)
        ) {
          continue;
        }

        let {
          base_fee: ride_base_fee,
          return_trip_charges,
          insurance_fees,
          airport_drop_charges,
          airport_pickup_charges,
        } = await this.calculateBaseFee(body, distance, vehicle);

        const surcharge_valid: any = await this.check_surcharge_date(
          vehicle.vehicle_id,
          body.pick_up_lat,
          body.pick_up_long,
          user && user.timeZone ? user.timeZone : company.timezone,
        );

        let app_commission = 0;
        let infrastructure_fees = Number(vehicle?.infrastructure_fees) || 0;
        let cityFee = 0;

        if (surcharge_valid > 1) {
          let surcharge = ride_base_fee * Number(vehicle?.surcharge_price);
          cityFee =
            this.commonService.calculateCityFeeCommission(surcharge, {
              app_commission_value: vehicle?.city_fees || 0,
              app_commission_unit: vehicle?.city_fees_unit || 'fixed',
            });
          surcharge_amount = surcharge - ride_base_fee;
          let commission = 0;
          if (body?.request_type === 'intercity') {
            commission =
              (surcharge *
                (Number(vehicle?.intercity_commision_percentage) || 0)) /
              100;
          } else {
            commission =
              (surcharge * (Number(vehicle?.commission_percentage) || 0)) / 100;
          }
          const payout = surcharge - commission;
          const gst_commission =
            parseFloat(
              (
                (commission * (config?.tax?.commission_tax_percentage || 0)) /
                100
              ).toFixed(2),
            ) || 0;
          const gst_payout =
            parseFloat(
              (
                (payout * (config?.tax?.payout_tax_percentage || 0)) /
                100
              ).toFixed(2),
            ) || 0;
          tax = gst_payout + gst_commission;
          app_commission = this.commonService.calculatePlatformCommission(
            surcharge,
            vehicle,
          );
        } else {
          let commission = 0;
          if (body?.request_type === 'intercity') {
            commission =
              (ride_base_fee *
                (Number(vehicle?.intercity_commision_percentage) || 0)) /
              100;
          } else {
            commission =
              (ride_base_fee * (Number(vehicle?.commission_percentage) || 0)) /
              100;
          }
          cityFee =
            this.commonService.calculateCityFeeCommission(ride_base_fee, {
              app_commission_value: vehicle?.city_fees || 0,
              app_commission_unit: vehicle?.city_fees_unit || 'fixed',
            });
          const payout = ride_base_fee - commission;
          const gst_commission =
            parseFloat(
              (
                (commission * (config?.tax?.commission_tax_percentage || 0)) /
                100
              ).toFixed(2),
            ) || 0;
          const gst_payout =
            parseFloat(
              (
                (payout * (config?.tax?.payout_tax_percentage || 0)) /
                100
              ).toFixed(2),
            ) || 0;
          tax = gst_payout + gst_commission;
          surcharge_amount = 0;
          app_commission = this.commonService.calculatePlatformCommission(
            ride_base_fee,
            vehicle,
          );
        }

        if (
          (user && user.preferred_currency === 'USD') ||
          company.preferred_currency === 'USD'
        ) {
          base_fee = ride_base_fee;
          surcharge_amount_with_conversion = surcharge_amount;
          tax_with_conversion = tax;
        } else {
          let data = {
            base_fee: ride_base_fee,
            gst: tax,
            coupon_discount: surcharge_amount,
          };
          let response = await this.convert_currency(
            user && user.preferred_currency
              ? user.preferred_currency
              : company.preferred_currency,
            data,
          );
          base_fee = response.convertedBaseFee;
          surcharge_amount_with_conversion = response.convertedCouponAmount;
          tax_with_conversion = response.convertedGstAmount;
        }
        let isAvailable = false;
        let duration_time = null;
        // Check if the vehicle ID exists in availableVehicleIds
        for (const availableVehicle of availableVehicleIds) {
          if (
            availableVehicle.vehicle_id.toString() ===
            vehicle.vehicle_id._id.toString()
          ) {
            isAvailable = true;
            duration_time = availableVehicle.duration_time;
          }
        }

        const preferred_language =
          user && user.preferred_language
            ? user.preferred_language
            : company.preferred_language;
        vehicle_name_with_localization = await this.commonService.localization(
          preferred_language,
          vehicle?.vehicle_id?.vehicle_type,
        );

        const vehicle_type = {
          _id: vehicle.vehicle_id._id,
          vehicle_type:
            vehicle_name_with_localization?.[preferred_language] ||
            vehicle?.vehicle_id?.vehicle_type,
          image: vehicle.vehicle_id.image,
          __v: 0,
        };

        const isPassAvailable =
          await this.commonService.checkHaveActivePassForBooking(customer_id, {
            vehicle_id: vehicle.vehicle_id._id,
          });

        const night_stay_charges = body?.night_stay
          ? vehicle?.night_charges
          : 0;

        const baseFare =
          Number(base_fee?.toFixed(2)) -
          Number(return_trip_charges || 0) -
          Number(night_stay_charges || 0) -
          Number(airport_pickup_charges || 0) -
          Number(airport_drop_charges || 0);

        const hourlyRate =
          body?.request_type === 'hourly' ? Number(vehicle?.hourly_rate) : 0;
        const totalKms =
          body?.request_type === 'hourly'
            ? Number(vehicle?.hourly_km_rate || 0) * Number(body?.total_hours)
            : 0;

        const app_config = await this.model.appConfiguration.findOne();

        vehicleData.push({
          vehicle_id: vehicle_type,
          vehicle_name: vehicle.vehicle_id.vehicle_type,
          base_fee: baseFare,
          available: isAvailable,
          duration_time: duration_time,
          surcharge_amount: Number(
            surcharge_amount_with_conversion?.toFixed(2),
          ),
          tax: tax_with_conversion,
          return_trip_charges: Number(return_trip_charges || 0),
          night_stay_charges: night_stay_charges,
          isPassAvailable: isPassAvailable?.isAvailable ? true : false,
          app_commission: app_commission,
          app_commission_unit: vehicle?.app_commission_unit,
          app_commission_value: vehicle?.app_commission_value,
          hourly_rate: hourlyRate,
          total_kms: totalKms,
          infrastructure_fees: infrastructure_fees,
          insurance_fees: insurance_fees,
          city_fees: cityFee || 0,
          airport_drop_charges,
          airport_pickup_charges,
          comfort_options: vehicle?.comfort_options,
          basic_trip_amount: baseFare + Number(surcharge_amount_with_conversion?.toFixed(2)) + Number(infrastructure_fees) + Number(app_commission),
          gst_for_driver: (Number(app_config.tax.payout_tax_percentage) * baseFare + Number(surcharge_amount_with_conversion?.toFixed(2))) / 100,
          gst_for_app: (Number(app_config.tax.commission_tax_percentage) * Number(app_commission) + Number(infrastructure_fees)) / 100,
          total_trip_price_to_be_paid_by_customer: baseFare + Number(surcharge_amount_with_conversion?.toFixed(2)) + Number(infrastructure_fees) + Number(app_commission) +
            insurance_fees +
            (cityFee || 0) +
            airport_pickup_charges +
            airport_drop_charges +
            tax
        });
      }
      return { data: vehicleData };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async getPricingToConsider(
    lat: string,
    lng: string,
    vehicle_id: string,
    request_type: string,
  ) {
    try {
      const config = await this.model.appConfiguration.findOne();
      const vehiclePricing: any = await this.model.vehicle
        .findOne({ vehicle_id: vehicle_id })
        .populate('vehicle_id')
        .lean();

      if (!config.use_service_area) {
        return vehiclePricing;
      }

      let service_area = await this.model.ServiceLocation.findOne({
        type: LocationType.POLYGON,
        status: CentralPointStatus.ACTIVE,
        location: {
          $geoIntersects: {
            $geometry: {
              type: 'Point',
              coordinates: [Number(lng), Number(lat)],
            },
          },
        },
      });

      if (service_area) {
        let serviceAreaPricing = await this.model.serviceAreaPricing
          .findOne({
            vehicle_id: vehiclePricing?.vehicle_id?._id,
            service_area_id: service_area?._id,
          })
          .populate('vehicle_id')
          .lean();

        if (!serviceAreaPricing) {
          return vehiclePricing;
        }

        return {
          ...vehiclePricing,
          ...serviceAreaPricing,
        };
      } else {
        return vehiclePricing;
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  // async getPricingToConsider(lat: string, lng: string, vehicle_id: string, request_type: string) {
  //   try {

  //     const config = await this.model.appConfiguration.findOne();
  //     const vehiclePricing = await this.model.vehicle.findOne({ vehicle_id: vehicle_id }).populate('vehicle_id').lean();

  //     console.log("config.use_service_area", config.use_service_area)

  //     if (!config.use_service_area) {
  //       return vehiclePricing;
  //     }

  //     let service_area = null;
  //     const location = await this.commonService.getLocationData(lat, lng);
  //     console.log("Location ------->", location);

  //     const country = await this.model.ServiceLocation.findOne({
  //       type: LocationType.COUNTRY,
  //       name: location.country
  //     }).lean();
  //     console.log("Country ------->", country);

  //     if (country) {
  //       service_area = country;
  //       const state = await this.model.ServiceLocation.findOne({
  //         type: LocationType.STATE,
  //         name: location.state
  //       }).lean();
  //       if (state) {
  //         service_area = state;
  //         const city = await this.model.ServiceLocation.findOne({
  //           type: LocationType.CITY,
  //           name: location.city
  //         }).lean();
  //         if (city) {
  //           service_area = city;
  //         }
  //       }
  //     }

  //     console.log("service_area", service_area)

  //     if (service_area) {

  //       let parent = service_area?.parent;

  //       let serviceAreaPricing = await this.model.serviceAreaPricing.findOne({
  //         vehicle_id: vehicle_id,
  //         service_area_id: service_area?._id
  //       }).populate('vehicle_id').lean();

  //       while (parent && !serviceAreaPricing) {
  //         service_area = await this.model.ServiceLocation.findOne({
  //           _id: parent
  //         }).lean();
  //         console.log("service_area", service_area)
  //         parent = service_area?.parent;
  //         serviceAreaPricing = await this.model.serviceAreaPricing.findOne({
  //           vehicle_id: vehicle_id,
  //           service_area_id: service_area?._id
  //         }).populate('vehicle_id').lean();
  //         console.log("serviceAreaPricing", serviceAreaPricing)
  //       }

  //       console.log("serviceAreaPricing", serviceAreaPricing)

  //       if (!serviceAreaPricing) {
  //         return vehiclePricing;
  //       }

  //       return {
  //         ...vehiclePricing,
  //         ...serviceAreaPricing
  //       };

  //     } else {
  //       return vehiclePricing;
  //     }
  //   } catch (error) {
  //     console.log('error', error);
  //     throw error;
  //   }
  // }

  async availableRides(body: CalculateVehiclePriceDto, user_id: string) {
    try {
      let user = await this.model.customers.findById({
        _id: new Types.ObjectId(user_id),
      });
      let distance = await this.commonService.calculateDistanceWithStops(
        body.pick_up_lat,
        body.pick_up_long,
        body.drop_lat,
        body.drop_long,
        body.stops,
      );
      const availableVehicleIds: any = await this.check_rides_under_5km_radius(
        body.pick_up_lat,
        body.pick_up_long,
        body.filter,
        body.gender_prefrence,
      );
      let vehicle_detail: any = await this.model.vehicle
        .find({ is_active: true })
        .populate({ path: 'vehicle_id' });
      const vehicleData: any[] = [];
      let surcharge_amount;
      let tax;
      let tax_with_conversion;
      let surcharge_amount_with_conversion;
      let config: any = await this.model.appConfiguration.findOne();
      let base_fee;
      let vehicle_name_with_localization;
      for (const vehicle of vehicle_detail) {
        const total_km_price = Math.round(distance * vehicle.distance_price);

        const ride_base_fee =
          Number(vehicle.base_fare) + Number(total_km_price);
        const surcharge_valid: any = await this.check_surcharge_date(
          vehicle.vehicle_id,
          body.pick_up_lat,
          body.pick_up_long,
          user.timeZone,
        );
        if (surcharge_valid > 1) {
          let surcharge = ride_base_fee * vehicle.surcharge_price;
          surcharge_amount = surcharge - ride_base_fee;
          tax = (surcharge * (config.tax.tax_percentage / 100)).toFixed(2);
        } else {
          tax = (ride_base_fee * (config?.tax?.tax_percentage / 100)).toFixed(
            2,
          );
          surcharge_amount = 0;
        }

        let data = {
          base_fee: ride_base_fee,
          gst: tax,
          coupon_discount: surcharge_amount,
        };
        let response = await this.convert_currency(
          'USD', // user.preferred_currency,
          data,
        );
        base_fee = response.convertedBaseFee;
        surcharge_amount_with_conversion = response.convertedCouponAmount;
        tax_with_conversion = response.convertedGstAmount;
        let isAvailable = false;
        let duration_time = null;
        // Check if the vehicle ID exists in availableVehicleIds
        for (const availableVehicle of availableVehicleIds) {
          if (
            availableVehicle?.vehicle_id.toString() ===
            vehicle?.vehicle_id?._id.toString()
          ) {
            isAvailable = true;
            duration_time = availableVehicle?.duration_time;
          }
        }

        vehicle_name_with_localization = await this.commonService.localization(
          'english',
          vehicle?.vehicle_id?.vehicle_type,
        );

        const vehicle_type = {
          _id: vehicle?.vehicle_id?._id,
          // vehicle_type: vehicle_name_with_localization["english"],
          image: vehicle.vehicle_id?.image,
          vehicle_type_group: vehicle.vehicle_id?.vehicle_type_group,
          __v: 0,
        };
        vehicleData.push({
          vehicle_id: vehicle_type,
          vehicle_name: vehicle?.vehicle_id?.vehicle_type,
          base_fee: base_fee,
          available: isAvailable,
          duration_time: duration_time,
          surcharge_amount: surcharge_amount_with_conversion,
          tax: tax_with_conversion,
        });
      }
      return vehicleData;
    } catch (error) {
      throw error;
    }
  }

  async available_coupons(body, user_id) {
    try {
      let amount;
      const customer = await this.model.customers.findOne({ _id: user_id });
      const today = new Date().getTime();
      if (customer?.preferred_currency === 'INR') {
        amount = await this.convert_payment_amount(
          customer.preferred_currency,
          body.amount,
        );
      } else {
        amount = body.amount;
      }

      // Find coupons where amount is less than the provided amount and expiry date is equal to or in the past of today's date
      const availableCoupons: any = await this.model.coupons.find({
        type: 'in-app',
        minimum_booking_amount: { $lte: amount },
        valid_upto: { $gte: today },
        status: 'active',
        total_limit: { $lt: 11 },
      });

      const convertedDataPromises = availableCoupons.map(async (entry) => {
        const response = await this.convert_coupon_amount(
          customer?.preferred_currency ?? 'USD',
          entry.maximum_discount_amount,
          entry.minimum_booking_amount,
        );

        return {
          ...entry._doc,
          maximum_discount_amount: response.convertedPaymentAmount,
          minimum_booking_amount: response.minimum_booking_amount,
        };
      });

      const convertedData = await Promise.all(convertedDataPromises);
      if (body.search) {
        // Create a case-insensitive regular expression for the search term
        const regex = new RegExp(body.search, 'i');
        return convertedData.filter((coupon) => regex.test(coupon.code));
      }

      return convertedData;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async ApplyPromoCode(promo_code, req, customer_id) {
    try {
      let language = req.headers['language'] || 'english';
      const key = 'Invalid_promo_code';
      const localization = await this.commonService.localization(language, key);
      const customer = await this.model.customers.findOne({ _id: customer_id });
      const find_this_promo_code: any = await this.model.coupons.findOne({
        code: promo_code,
        type: 'one-time',
        used_by: [],
        // used_by: { $nin: [customer_id] },
      });
      if (find_this_promo_code) {
        if (find_this_promo_code.status === 'active') {
          const response = await this.convert_wallet_amount(
            customer?.preferred_currency || 'USD',
            find_this_promo_code.maximum_discount_amount,
          );
          find_this_promo_code.maximum_discount_amount = response;
          return { data: find_this_promo_code };
        } else {
          throw new HttpException(
            {
              error_code: 'currently this coupon is deactivate by admin',
              error_description: 'currently this coupon is deactivate by admin',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      } else {
        throw new HttpException(
          {
            error_code: localization[language],
            error_description: localization[language],
          },
          HttpStatus.BAD_REQUEST,
        );
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async accept_booking(booking_id, driver_id) {
    try {
      // ================= FETCH & UPDATE BOOKING =================
      const booking_data: any = await this.model.booking.findByIdAndUpdate(
        new Types.ObjectId(booking_id),
        {
          $set: {
            booking_status: BookingStatus.Accept,
            driver_id: driver_id,
          },
        },
      );

      const driver_data = await this.model.drivers.findOne({ _id: driver_id });

      const driver_vehicle_detail = await this.model.vehicle_detail.findOne({
        driver_id: driver_id,
        status: 'active',
      });

      await this.model.drivers.updateOne(
        { _id: driver_id },
        {
          currently_send_ride_request: false,
          currently_send_ride_request_id: null,
          currently_send_ride_request_generate_at: null,
        },
      );

      let vehicle_detail_id = null;

      if (driver_data?.driver_service_type === 'salaried') {
        vehicle_detail_id =
          await this.commonService.getVehicleDetailsIdForSalariedDriver(
            booking_data?.vehicle_id,
            booking_data?.schedule_date || booking_data?.created_at,
            driver_id,
          );
      } else {
        vehicle_detail_id = driver_vehicle_detail?._id;
      }

      const bookingTime =
        booking_data?.schedule_date || moment()?.utc()?.valueOf();

      if (!vehicle_detail_id) {
        await this.model.booking.updateOne(
          { _id: booking_id },
          {
            $set: {
              booking_status: null,
              driver_id: null,
            },
          },
        );
        throw new HttpException(
          {
            error_code:
              'You have no active vehicle. Please set vehicle details.',
            error_description:
              'You have no active vehicle. Please set vehicle details.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      // if driver has pass mark the commission_type as pass
      const isDriverHaveActivePass =
        await this.commonService.checkHaveActiveSubscription(driver_id);

      let update_data: any = {
        driver_id: driver_id,
        booking_status: BookingStatus.Accept,
        vehicleDetail_id: vehicle_detail_id,
        is_ride_started:
          booking_data.booking_type === BookingType.Current ? true : false,
        accept_ride_at: moment().valueOf(),
      };

      // Recalculate price if it was a grouped booking
      if (!booking_data.vehicle_id && booking_data.vehicle_type_group) {
        const driverVehicleTypeId = driver_vehicle_detail.vehicle_id;
        const vehicle_pricing = await this.getPricingToConsider(
          booking_data.pickup_lat,
          booking_data.pickup_long,
          driverVehicleTypeId.toString(),
          booking_data.request_type,
        );

        const {
          base_fee,
          return_trip_charges,
          insurance_fees,
          airport_pickup_charges,
          airport_drop_charges,
        } = await this.calculateBaseFee(
          booking_data,
          booking_data.distance_in_km,
          vehicle_pricing,
        );

        const commission_percentage =
          booking_data?.request_type === 'intercity'
            ? vehicle_pricing?.intercity_commision_percentage || 0
            : vehicle_pricing?.commission_percentage || 0;

        const calculation_data = await this.calculate_booking_amount(
          base_fee,
          Number(booking_data.coupon_discount) || 0,
          Number(booking_data.surcharge_amount) || 0,
          1,
          Number(commission_percentage) || 0,
          vehicle_pricing,
          Number(insurance_fees) || 0,
        );

        const night_stay_charges = booking_data?.night_stay
          ? Number(vehicle_pricing?.night_charges) || 0
          : 0;

        update_data.vehicle_id = driverVehicleTypeId;
        update_data.total_amount = calculation_data?.total_amount?.toFixed(2);
        update_data.base_fee = Number(base_fee.toFixed(2));
        update_data.gst =
          parseFloat(calculation_data?.commission_gst_amount?.toFixed(2)) +
          parseFloat(calculation_data?.payout_gst_amount?.toFixed(2));
        update_data.commission_gst_amount =
          calculation_data?.commission_gst_amount?.toFixed(2);
        update_data.payout_gst_amount =
          calculation_data?.payout_gst_amount?.toFixed(2);
        update_data.app_commission = calculation_data?.app_commission;
        update_data.waiting_charge_per_min = vehicle_pricing.stop_charges;
        update_data.infrastructure_fees = vehicle_pricing.infrastructure_fees;
        update_data.night_stay_charges = night_stay_charges;
      }

      if (isDriverHaveActivePass?.isAvailable) {
        update_data.commission_type = CommissionType.Pass;
        update_data.pass_id = isDriverHaveActivePass?.subscription?._id;
        // TODO : update the pass usage for driver if have limited pass
        this.commonService.updatePassUsage(
          isDriverHaveActivePass?.subscription,
        );
      }

      if (
        booking_data.booking_status === BookingStatus.Cancelled ||
        booking_data.booking_status === BookingStatus.Accept ||
        booking_data.booking_status === BookingStatus.Failed
      ) {
        if (booking_data.booking_status === BookingStatus.Cancelled) {
          console.log('Cancelled condition met. Booking data:', booking_data);

          throw new HttpException(
            {
              error_code: 'Booking has been cancelled by customer.',
              error_description: 'Booking has been cancelled by customer.',
            },
            HttpStatus.BAD_REQUEST,
          );
        } else if (booking_data.booking_status === BookingStatus.Accept) {
          console.log('Accepted condition met. Booking data:', booking_data);
          throw new HttpException(
            {
              error_code:
                'Booking has been already accepted by another driver.',
              error_description:
                'Booking has been already accepted by another driver.',
            },
            HttpStatus.BAD_REQUEST,
          );
        } else if (booking_data.booking_status === BookingStatus.Failed) {
          console.log('Failed condition met. Booking data:', booking_data);
          throw new HttpException(
            {
              error_code: 'Booking has been expired.',
              error_description: 'Booking has been expired.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      let driver_update_data: any = {
        currently_send_ride_request: false,
        currently_send_ride_request_id: null,
        currently_send_ride_request_generate_at: null,
      };

      if (booking_data.booking_type === BookingType.Current && driver_data?.ride_status === ride_status.free) {
        await this.commonService.updateDriverLocationLogs(driver_id);
        driver_update_data.ride_status = ride_status.busy;
        driver_update_data.current_booking = booking_id;
      } else if (booking_data.booking_type === BookingType.Current && driver_data?.ride_status === ride_status.busy) {
        driver_update_data.upcoming_booking = booking_id;
      }

      await this.update_booking_with_id(booking_id, update_data);
      await this.update_driver_status(driver_id, driver_update_data);

      await this.model.declined_bookings.create({
        booking_id,
        driver_id,
        status: 'accepted',
      });

      let socket_data = await this.socket_booking_accepted(String(booking_id));

      const { socketIds, booking_details }: any = socket_data;
      socketIds.forEach((socketId) => {
        this.server
          .to(socketId)
          .emit('socket_booking_accepted', { booking: booking_details });
      });

      // ================= ACTIVITY LOG =================
      const activity_data: any = {
        driverId: driver_id,
        action: BookingActivites.Accept,
        resource: 'Booking',
        description: 'Booking accepted',
        booking_id: booking_id,
        payload: {
          accepted_by: "driver"
        }
      };

      await this.activityService.logActivity(activity_data);
      let customer: any;
      if (booking_data.requested_by === 'agent') {
        customer = await this.model.agents.findOne({
          _id: booking_data.agent_id,
        });
      } else if (booking_data.requested_by === 'customer') {
        customer = await this.model.customers.findOne({
          _id: booking_data.customer_id,
        });
      }

      let company: any = await this.model.CompanyModel.findOne({
        _id: booking_data.company_id,
      });

      const diff = moment(booking_data?.schedule_date).diff(+new Date(), "minutes");

      if (customer && !booking_data.schedule_date || diff <= 30) {
        customer.current_booking = booking_id;
        await customer.save();
      }

      if (company && (!booking_data.schedule_date || diff <= 30)) {
        company.current_booking = booking_id;
        company.save();
      }

      if (!customer) {
        customer = company;
      }

      const fcm_token = await this.fetch_fcm_token(booking_data.customer_id);
      let key_1;
      let key_2;
      if (booking_data.request_type === RequestType.Parcel) {
        key_1 = 'accept_booking_title_for_parcel';
        key_2 = 'accept_booking_description_for_parcel';
      } else {
        key_1 = 'accept_booking_title';
        key_2 = 'accept_booking_description';
      }
      const accept_title = await this.commonService.localization(
        customer.preferred_language,
        key_1,
      );
      const accept_description = await this.commonService.localization(
        customer.preferred_language,
        key_2,
      );

      const templateKey =
        booking_data.request_type === RequestType.Parcel
          ? 'BOOKING_ACCEPTED_PARCEL'
          : 'BOOKING_ACCEPTED_RIDE';

      const template = await this.model.NotificationTemplateModel.findOne({
        key: templateKey,
      }).lean();

      if (template) {
        const lang =
          customer?.preferred_language && template[customer.preferred_language]
            ? customer.preferred_language
            : 'english';

        const booking = await this.model.booking.findOne({
          _id: booking_data._id,
        });

        const bookingObj = {
          _id: booking._id,
          booking_for: booking.booking_for,
          customer_id: booking.customer_id,
          payment_method: booking.payment_method,

          pickup_address: booking.pickup_address,
          pickup_lat: booking.pickup_lat,
          pickup_long: booking.pickup_long,

          drop_address: booking.drop_address,
          drop_lat: booking.drop_lat,
          drop_long: booking.drop_long,

          request_type: booking.request_type,
          total_rental_hours: booking.total_rental_hours,
          schedule_date: booking.schedule_date,

          distance_in_km: booking.distance_in_km,
          night_charges: booking.night_stay_charges,
          return_trip_charges: booking.return_trip_charges,

          total_amount: booking.total_amount,
          base_fee_with_discount: booking.base_fee_with_discount,
          base_fee: booking.base_fee,

          is_ride_started: booking.is_ride_started,
          you_earn: booking.you_earn,

          booking_status: booking.booking_status,
          ride_status: booking.ride_status,
          arrived_at_stop_1: booking.arrived_at_stop_1,
          arrived_at_stop_2: booking.arrived_at_stop_2,
          arrived_pickup_loc_at: booking.arrived_pickup_loc_at,

        };

        for (const fcm of fcm_token) {
          await this.commonService.send_notification(
            {
              title: template[lang].title,
              message: template[lang].body,
            },
            fcm.fcm_token,
            {
              type: 'accept_request',
              booking: bookingObj,
              title: template[lang].title,
              body: template[lang].body,
            },
          );
        }
      }

      // ================= FINAL RESPONSE =================
      const data = await this.model.booking
        .findById(booking_id)
        .populate([{ path: 'driver_id' }, { path: 'vehicle_id' }]);

      return { data };
    } catch (error) {
      console.log('Error:', error);
      throw error;
    }
  }

  async decline_booking(booking_id, driver_id) {
    try {
      await this.model.declined_bookings.create({
        booking_id: booking_id,
        driver_id: driver_id,
        status: 'decline',
      });
      await this.model.drivers.findOneAndUpdate(
        { _id: driver_id },
        {
          currently_send_ride_request: false,
          currently_send_ride_request_id: null,
          currently_send_ride_request_generate_at: null,
        },
      );
      const activity_data = {
        driverId: driver_id,
        action: BookingActivites.Decline,
        booking_id: booking_id,
        resource: 'Booking',
        description: 'Booking declined',
      };
      await this.activityService.logActivity(activity_data);
      return { message: 'booking declined successfully' };
    } catch (error) {
      console.log('error', error);
    }
  }

  async RideStatus(body) {
    try {
      let data: any = {};

      let arrived_at_stop_1;
      let arrived_at_stop_2;
      let started_from_stop_1;
      let started_from_stop_2;
      let start_ride_at;
      let arrived_pickup_loc_at;
      let arrived_at_intercity_destination;
      let started_from_intercity_destination;

      const booking_data: any = await this.find_booking_with_id(
        body.booking_id,
      );

      if (!booking_data) {
        throw new HttpException(
          'Booking not found',
          HttpStatus.NOT_FOUND,
        );
      }

      await this.model.drivers.findOne({
        _id: booking_data.driver_id,
      });

      const activity_data: any = {
        driverId: booking_data?.driver_id?._id,
        booking_id: body.booking_id,
        resource: 'Booking',
      };

      const validStatuses = [
        'reached_at_stop_1',
        'reached_at_stop_2',
        'started_from_Stop_1',
        'started_from_Stop_2',
        'start_ride',
        'reached_at_pickup',
        'at_intercity_destination',
        'started_from_intercity_destination',
      ];

      if (validStatuses.includes(body.status)) {

        if (body.status === 'start_ride') {

          if (
            booking_data.request_type === RequestType.Parcel ||
            body.otp == booking_data.ride_otp ||
            booking_data?.requested_by === RequestedBy.Driver
          ) {
            if (
              booking_data.request_type === RequestType.Parcel &&
              !body?.parcel_img
            ) {
              throw new HttpException(
                {
                  error_code: 'parcel_img',
                  error_description: 'Parcel image is required at pickup.',
                },
                HttpStatus.BAD_REQUEST,
              );
            }

            data.parcel_img_at_pickup = body.parcel_img;
            start_ride_at = Date.now();

            activity_data.action = BookingActivites.Start;
            activity_data.description = 'Booking Started';
          } else {
            const key = 'wrong_booking_otp';

            const wrong_otp = await this.commonService.localization(
              booking_data.driver_id.preferred_language,
              key,
            );

            throw new HttpException(
              {
                error_code:
                  wrong_otp[booking_data.driver_id.preferred_language],
                error_description:
                  wrong_otp[booking_data.driver_id.preferred_language],
              },
              HttpStatus.BAD_REQUEST,
            );
          }

        } else if (body.status === 'reached_at_stop_1') {
          arrived_at_stop_1 = Date.now();
          activity_data.action = BookingActivites.ReachAtStop1;
          activity_data.description = 'Driver reached at stop 1';

        } else if (body.status === 'reached_at_stop_2') {
          arrived_at_stop_2 = Date.now();
          activity_data.action = BookingActivites.ReachAtStop2;
          activity_data.description = 'Driver reached at stop 2';

        } else if (body.status === 'reached_at_pickup') {
          arrived_pickup_loc_at = Date.now();
          activity_data.action = BookingActivites.ReachAtPick;
          activity_data.description = 'Driver reached at pickup location';
          await this.commonService.updateDriverLocationLogs(
            booking_data.driver_id,
          );
        } else if (body.status === 'started_from_Stop_1') {
          started_from_stop_1 = Date.now();
          activity_data.action = BookingActivites.StartFromStop1;
          activity_data.description = 'Ride started from stop 1';

        } else if (body.status === 'started_from_Stop_2') {
          started_from_stop_2 = Date.now();
          activity_data.action = BookingActivites.StartFromStop2;
          activity_data.description = 'Ride started from stop 2';

        } else if (body.status === 'at_intercity_destination') {
          arrived_at_intercity_destination = Date.now();
          activity_data.action =
            BookingActivites.ReachAtIntercityDestination;
          activity_data.description =
            'Driver reached at intercity destination';

        } else if (body.status === 'started_from_intercity_destination') {
          started_from_intercity_destination = Date.now();
          activity_data.action = BookingActivites.StartReturnTrip;
          activity_data.description =
            'Ride started from intercity destination';
        }

        data = {
          ...data,
          ride_status: body.status,
          arrived_at_stop_1,
          arrived_at_stop_2,
          started_from_stop_1,
          started_from_stop_2,
          start_ride_at,
          arrived_pickup_loc_at,
          arrived_at_intercity_destination,
          started_from_intercity_destination,
        };

      } else {
        data = { ride_status: body.status };
      }

      await this.update_booking_with_id(body.booking_id, data);
      await this.activityService.logActivity(activity_data);

      /* ─────────── NOTIFICATION FIX (customer → company fallback) ─────────── */

      if (booking_data?.requested_by !== RequestedBy.Driver) {

        const recipient =
          booking_data.customer_id ?? booking_data.company_id;

        if (!recipient) return { message: 'status updated successfully' };

        const preferred_language = recipient.preferred_language || 'english';

        const fcm_tokens = await this.fetch_fcm_token(recipient);

        const title_key = `${body.status}_title`;
        const description_key =
          booking_data.request_type === RequestType.Parcel
            ? `${body.status}_description_for_parcel`
            : `${body.status}_description`;

        const title = await this.commonService.localization(
          preferred_language,
          title_key,
        );

        const description = await this.commonService.localization(
          preferred_language,
          description_key,
        );

        const booking = await this.model.booking.findOne({
          _id: body.booking_id,
        });

        const bookingObj = {
          _id: booking._id,
          booking_for: booking.booking_for,
          customer_id: booking.customer_id,

          payment_method: booking.payment_method,

          pickup_address: booking.pickup_address,
          pickup_lat: booking.pickup_lat,
          pickup_long: booking.pickup_long,

          drop_address: booking.drop_address,
          drop_lat: booking.drop_lat,
          drop_long: booking.drop_long,

          request_type: booking.request_type,
          total_rental_hours: booking.total_rental_hours,
          schedule_date: booking.schedule_date,

          distance_in_km: booking.distance_in_km,
          night_charges: booking.night_stay_charges,
          return_trip_charges: booking.return_trip_charges,

          total_amount: booking.total_amount,
          base_fee_with_discount: booking.base_fee_with_discount,
          base_fee: booking.base_fee,

          is_ride_started: booking.is_ride_started,
          you_earn: booking.you_earn,

          booking_status: booking.booking_status,
          ride_status: booking.ride_status,
          arrived_at_stop_1: booking.arrived_at_stop_1,
          arrived_at_stop_2: booking.arrived_at_stop_2,
          arrived_pickup_loc_at: booking.arrived_pickup_loc_at,

        };

        for (const token of fcm_tokens) {
          await this.commonService.send_notification(
            {
              title: title[preferred_language],
              message: description[preferred_language],
            },
            token.fcm_token,
            {
              type: 'booking_update',
              booking: bookingObj,
              title: title[preferred_language],
              body: description[preferred_language],
            },
          );
        }
      }

      return { message: 'status updated successfully' };

    } catch (error) {
      console.error('Error in RideStatus:', error);
      throw error;
    }
  }

  // async assignADriver(id: string, payload: AssignDriverDto, dispatcher_id, fleet_id) {
  //   try {

  //     const booking_data = await this.model.booking.findOne({
  //       _id: new Types.ObjectId(id),
  //     }).populate([
  //       { path: "customer_id", select: "name email country_code phone image" },
  //       { path: "driver_id", select: "name email country_code phone image" },
  //       { path: "vehicle_id" },
  //       { path: "vehicleDetail_id" }
  //     ]);

  //     const driver = await this.model.drivers.findById(payload.driver_id)
  //     const alreadyBooked = await this.model.booking
  //       .find({
  //         _id: { $ne: new Types.ObjectId(id) },
  //         driver_id: driver?._id,
  //         booking_type: BookingType.Schedule,
  //         booking_status: { $in: [BookingStatus.Ongoing, BookingStatus.Accept] },
  //         schedule_date: {
  //           $gte: moment(booking_data.schedule_date)
  //             .subtract(30, "minutes")
  //             .valueOf(),
  //           $lt: moment(booking_data.schedule_date)
  //             .add(30, "minutes")
  //             .valueOf(),
  //         },
  //       })

  //     if (alreadyBooked.length) {
  //       throw new HttpException({
  //         error_description: 'This driver is not available on this ride time ',
  //         error_code: 'Busy'
  //       }, HttpStatus.BAD_REQUEST)
  //     }

  //     let serviceTypeOfDrivers: string = driver?.driver_service_type;

  //     if (serviceTypeOfDrivers === ServiceTypeForDrivers.FREELANCE) {

  //       this.sent_broadcast_request_single_driver(booking_data, driver?._id, driver, dispatcher_id, fleet_id)

  //     } else {

  //       await this.model.booking.findByIdAndUpdate(
  //         new Types.ObjectId(id),
  //         {
  //           $set: {
  //             booking_status: BookingStatus.Accept,
  //             driver_id: driver?._id,
  //           },
  //         }
  //       );

  //       let vehicle_detail_id = await this.commonService.getVehicleDetailsIdForSalariedDriver(
  //         booking_data?.vehicle_id,
  //         booking_data?.schedule_date || booking_data?.created_at,
  //         driver?._id?.toString()
  //       );

  //       if (!vehicle_detail_id) {
  //         await this.model.booking.findByIdAndUpdate(
  //           new Types.ObjectId(id),
  //           {
  //             $set: {
  //               booking_status: null,
  //               driver_id: null,
  //             },
  //           }
  //         );

  //         await this.model.booking.findByIdAndUpdate(
  //           new Types.ObjectId(id),
  //           {
  //             $set: {
  //               booking_status: BookingStatus.Cancelled,
  //               driver_id: null,
  //             },
  //           }
  //         );

  //         throw new HttpException(
  //           {
  //             error_code:
  //               'Driver has no active vehicle. Please set vehicle details.',
  //             error_description:
  //               'Driver has no active vehicle. Please set vehicle details.',
  //           },
  //           HttpStatus.BAD_REQUEST,
  //         );

  //       }

  //       let update_data = {
  //         driver_id: driver?._id,
  //         booking_status: BookingStatus.Accept,
  //         vehicleDetail_id: vehicle_detail_id,
  //         is_ride_started: (booking_data.booking_type === BookingType.Current) ? true : false,
  //         accept_ride_at: moment().valueOf()
  //       };

  //       let driver_update_data: any = {
  //         currently_send_ride_request: false,
  //         currently_send_ride_request_id: null,
  //         currently_send_ride_request_generate_at: null
  //       };

  //       // if (booking_data.booking_type === BookingType.Current) {
  //       //   await this.commonService.updateDriverLocationLogs(driver?._id?.toString());
  //       //   driver_update_data.ride_status = ride_status.busy;
  //       //   driver_update_data.current_booking = id;
  //       // }

  //       await this.update_booking_with_id(id, update_data);

  //       await this.model.declined_bookings.create({
  //         booking_id: id,
  //         driver_id: driver?._id,
  //         status: 'accepted'
  //       });

  //       await this.update_driver_status(driver?._id, driver_update_data);

  //       let socket_data = await this.socket_booking_accepted(String(id))

  //       await this.model.drivers.updateMany({
  //         currently_send_ride_request_id: new Types.ObjectId(id)
  //       }, {
  //         $set: {
  //           currently_send_ride_request: false,
  //           currently_send_ride_request_id: null,
  //           currently_send_ride_request_generate_at: null
  //         }
  //       });

  //       console.log(socket_data, '<----from socket_booking_accepted');

  //       const { socketIds, booking_details }: any = socket_data
  //       console.log("INSIDE --- accept_booking socketIds", socketIds)
  //       socketIds.forEach((socketId) => {
  //         this.server.to(socketId).emit("socket_booking_accepted", { booking: booking_details });
  //       });

  //       let dispatcher;

  //       if (fleet_id) {
  //         dispatcher = await this.model.Fleet.findById(dispatcher_id);
  //       } else {
  //         dispatcher = await this.model.admin.findById(dispatcher_id);
  //       }

  //       const activity_data: any = {
  //         driverId: driver?._id,
  //         action: "booking_assigned",
  //         resource: 'Booking',
  //         description: `Booking assigned to ${driver?.name} by dispatcher : ${dispatcher?.name}`,
  //         booking_id: id,
  //         payload: {
  //           accepted_by: "driver"
  //         }
  //       };

  //       await this.activityService.logActivity(activity_data);

  //       let customer: any = await this.model.customers.findOne({
  //         _id: booking_data.customer_id,
  //       });

  //       const diff = moment(booking_data?.schedule_date).diff(+new Date(), "minutes");

  //       if (!booking_data.schedule_date || diff <= 30) {
  //         customer.current_booking = id;
  //         customer.save();
  //       }

  //       const fcm_token_driver = await this.fetch_fcm_token(driver?._id);

  //       for (const fcmTokens of fcm_token_driver) {
  //         let pushData = {
  //           title: "New booking assigned.",
  //           message: `You have a new booking assigned by dispatcher for ${moment(booking_data?.schedule_date)?.tz(driver?.timeZone || "asia/kolkata")?.format('DD MMM YYYY HH:mm')}.`,
  //         };
  //         let data_push = {
  //           type: 'booking_assigned',
  //           title: "New booking assigned.",
  //           body: `You have a new booking assigned by dispatcher for ${moment(booking_data?.schedule_date)?.tz(driver?.timeZone || "asia/kolkata")?.format('DD MMM YYYY HH:mm')}.`,
  //         };
  //         await this.commonService.send_notification(
  //           pushData,
  //           fcmTokens.fcm_token,
  //           data_push,
  //         );
  //       }

  //       const fcm_token = await this.fetch_fcm_token(booking_data.customer_id);
  //       let key_1;
  //       let key_2;
  //       if (booking_data.request_type === RequestType.Parcel) {
  //         key_1 = 'accept_booking_title_for_parcel';
  //         key_2 = 'accept_booking_description_for_parcel';
  //       } else {
  //         key_1 = 'accept_booking_title';
  //         key_2 = 'accept_booking_description';
  //       }
  //       const accept_title = await this.commonService.localization(
  //         customer.preferred_language,
  //         key_1,
  //       );
  //       const accept_description = await this.commonService.localization(
  //         customer.preferred_language,
  //         key_2,
  //       );

  //       const booking = await this.model.booking.findOne({
  //         _id: booking_data._id,
  //       });

  //       for (const fcmTokens of fcm_token) {
  //         let pushData = {
  //           title: accept_title[customer.preferred_language],
  //           message: accept_description[customer.preferred_language],
  //         };
  //         let data_push = {
  //           type: 'accept_request',
  //           booking: booking,
  //           title: accept_title[customer.preferred_language],
  //           body: accept_description[customer.preferred_language],
  //         };
  //         await this.commonService.send_notification(
  //           pushData,
  //           fcmTokens.fcm_token,
  //           data_push,
  //         );
  //       }

  //     }

  //     if (booking_data.driver_id !== null) {
  //       await this.model.drivers.updateOne({
  //         current_booking: new Types.ObjectId(id)
  //       }, {
  //         $set: {
  //           current_booking: null,
  //         }
  //       })

  //       const lang = driver?.preferred_language ?? "english";

  //       const [titleMsg, descMsg] = await Promise.all([
  //         this.commonService.localization(lang, "cancel_request_title"),
  //         this.commonService.localization(lang, "cancel_request_description")
  //       ]);

  //       const sessions = await this.model.sessions.find({
  //         user_id: booking_data?.driver_id
  //       });

  //       const notifyPayload = {
  //         title: titleMsg[lang],
  //         message: descMsg[lang],
  //         type: "cancel_by_dispatcher",
  //         booking: booking_data
  //       };

  //       const dataPayload = {
  //         type: "cancel_by_dispatcher",
  //         booking: booking_data,
  //         body: descMsg[lang],
  //         title: titleMsg[lang]
  //       };

  //       for (const session of sessions) {
  //         try {
  //           await this.commonService.send_notification(
  //             notifyPayload,
  //             session.fcm_token,
  //             dataPayload
  //           );
  //         } catch (err) {
  //           console.error("Notification failed:", err);
  //         }
  //       }

  //     }

  //     booking_data.driver_id = null;
  //     booking_data.booking_status = BookingStatus.Request;

  //     booking_data.save();
  //     return { message: "driver assigned", booking_data };
  //   } catch (error) {
  //     console.log(error);
  //     throw error;
  //   }
  // }

  async assignADriver(
    id: string,
    payload: AssignDriverDto,
    dispatcher_id,
    fleet_id,
  ) {
    try {
      const booking = await this.model.booking
        .findById(new Types.ObjectId(id))
        .populate([
          { path: "customer_id", select: "name email country_code phone image" },
          { path: "driver_id", select: "name email country_code phone image" },
          { path: "company_client_id", select: "name image" },
          { path: "company_id", select: "name image" },
          { path: "vehicle_id" },
          { path: "vehicleDetail_id" },
          { path: "agent_customer_id" },
        ]);

      if (!booking) {
        throw new HttpException('Booking not found', HttpStatus.NOT_FOUND);
      }

      const driver = await this.model.drivers.findById(payload.driver_id);
      if (!driver) {
        throw new HttpException('Driver not found', HttpStatus.NOT_FOUND);
      }

      /* ----------------------------------------------------
       * 1️⃣ CHECK SCHEDULE CONFLICT
       * ---------------------------------------------------- */
      const alreadyBooked = await this.model.booking.find({
        _id: { $ne: booking._id },
        driver_id: driver._id,
        booking_type: BookingType.Schedule,
        booking_status: { $in: [BookingStatus.Ongoing, BookingStatus.Accept] },
        schedule_date: {
          $gte: moment(booking.schedule_date).subtract(30, 'minutes').valueOf(),
          $lte: moment(booking.schedule_date).add(30, 'minutes').valueOf(),
        },
      });

      if (alreadyBooked.length) {
        throw new HttpException(
          {
            error_code: 'Busy',
            error_description: 'This driver is not available on this ride time',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      /* ----------------------------------------------------
       * 2️⃣ BRANCH BY DRIVER SERVICE TYPE (ONLY)
       * ---------------------------------------------------- */
      if (driver.driver_service_type === 'freelance') {
        /** 🔹 Freelance → send request, DO NOT auto-accept */
        await this.sent_broadcast_request_single_driver(
          booking,
          driver._id,
          driver,
          dispatcher_id,
          fleet_id,
        );

        return {
          message: 'Ride request sent to freelance driver.',
        };
      }

      /* ----------------------------------------------------
       * 3️⃣ SALARIED DRIVER → AUTO ACCEPT
       * ---------------------------------------------------- */
      const vehicleDetailId =
        await this.commonService.getVehicleDetailsIdForSalariedDriver(
          booking.vehicle_id,
          booking.schedule_date || booking.created_at,
          driver._id.toString(),
        );

      if (!vehicleDetailId) {
        throw new HttpException(
          {
            error_code: 'NO_ACTIVE_VEHICLE',
            error_description: 'Driver has no active vehicle assigned',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      await this.update_booking_with_id(id, {
        driver_id: driver._id,
        booking_status: BookingStatus.Accept,
        vehicleDetail_id: vehicleDetailId,
        is_ride_started:
          booking.booking_type === BookingType.Current ? true : false,
        accept_ride_at: moment().valueOf(),
      });

      await this.model.declined_bookings.create({
        booking_id: id,
        driver_id: driver._id,
        status: 'accepted',
      });

      await this.update_driver_status(driver._id, {
        currently_send_ride_request: false,
        currently_send_ride_request_id: null,
        currently_send_ride_request_generate_at: null,
      });

      /* ----------------------------------------------------
       * 4️⃣ SOCKET + NOTIFICATIONS
       * ---------------------------------------------------- */
      const socketData = await this.socket_booking_accepted(String(id));

      socketData.socketIds.forEach((socketId) => {
        this.server.to(socketId).emit('socket_booking_accepted', {
          booking: socketData.booking_details,
        });
      });

      await this.activityService.logActivity({
        driverId: driver._id?.toString(),
        action: 'booking_assigned',
        resource: 'Booking',
        description: `Booking assigned to ${driver.name}`,
        booking_id: id,
        payload: { accepted_by: 'dispatcher' },
      });

      return {
        message: 'Driver assigned successfully',
        booking_id: id,
      };
    } catch (error) {
      console.error('assignADriver error:', error);
      throw error;
    }
  }

  async assignAFleet(id: string, payload: AssignFleetDto) {
    try {
      const booking_data = await this.model.booking.findOne({
        _id: new Types.ObjectId(id),
      });

      const fleet = await this.model.Fleet.findOne({
        type: UsersType.Fleet,
        _id: payload.fleet_id,
      });

      if (!fleet) {
        throw new HttpException(
          {
            error_description: 'Fleet not found',
            error_code: 'FleetNotFound',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      booking_data.requested_fleet_id = fleet?._id;
      booking_data.fleet_id = null;
      booking_data.booking_status = BookingStatus.Request;
      booking_data.driver_id = null;

      booking_data.save();

      const activity_data: any = {
        action: 'FLEET_ASSIGNMENT',
        resource: 'Booking',
        description: `Booking assingment request to fleet : ${fleet?.name}`,
        booking_id: booking_data?._id,
        payload: {
          fleet_id: fleet?._id,
          fleet_name: fleet?.name,
        },
      };

      await this.activityService.logActivity(activity_data);

      return { message: 'Fleet assigned', booking_data };
    } catch (error) {
      console.log(error);
      throw error;
    }
  }

  async sent_broadcast_request_single_driver(
    booking,
    driverId,
    driver,
    dispatcher_id,
    fleet_id,
  ) {
    try {
      console.log(driverId, '<------driverId to broadcast');

      // ================= LANGUAGE =================
      const language = driver?.preferred_language || 'english';

      // ================= TEMPLATE =================
      const template = await this.model.NotificationTemplateModel.findOne({
        key: 'SEND_BOOKING_REQUEST_BROADCAST',
      }).lean();

      if (!template) {
        throw new Error('SEND_BOOKING_REQUEST_BROADCAST template not found');
      }

      const lang = template[language] ? language : 'english';

      // if (!cancelled_driver_ids.some(id => id.equals(driverId))) {
      let fcm_token = await this.model.sessions.findOne({
        user_id: driverId,
        scope: 'driver',
      });

      if (!fcm_token?.fcm_token) return;

      const pushData = {
        title: template[lang].title,
        message: template[lang].body,
        type: 'booking_request',
        req_type: 'broadcast',
        booking: booking,
      };

      const data_push = {
        booking: booking,
        type: 'booking_request',
        req_type: 'broadcast',
        generated_at: Date.now(),
        title: template[lang].title,
        body: template[lang].body,
      };

      try {
        // ================= ACTIVITY LOG =================
        let dispatcherData;

        if (fleet_id) {
          dispatcherData = await this.model.Fleet.findOne({
            _id: new Types.ObjectId(dispatcher_id),
          });
        } else {
          dispatcherData = await this.model.admin.findOne({
            _id: new Types.ObjectId(dispatcher_id),
          });
        }

        await this.activityService.logActivity({
          booking_id: booking?._id.toString(),
          userId: booking?.company_id,
          action: 'BOOKING_ASSIGN_DIS',
          resource: 'booking',
          description:
            'Assignments sent by ' +
            dispatcherData?.name +
            ' dispatcher - booking assign - to driver - ' +
            driver?.name,
          payload: {
            booking_type: booking.booking_type,
            driver_id: driverId,
          },
        });

        // ================= SEND NOTIFICATION =================
        await this.commonService.send_notification(
          pushData,
          fcm_token.fcm_token,
          data_push,
          fcm_token.device_type,
        );
      } catch (error) {
        console.log('<--------brodcast notification failed --------->');
      }

      // ================= DRIVER FLAG UPDATE =================
      await this.model.drivers.updateOne(
        { _id: driverId },
        {
          currently_send_ride_request: true,
          currently_send_ride_request_id: booking?._id,
          currently_send_ride_request_generate_at: Date.now(),
        },
      );
    } catch (error) {
      throw error;
    }
  }

  async broadCastRequest(id, payload, fleet_id) {
    try {
      const booking: any = await this.model.booking
        .findOne({ _id: id })
        .populate([
          {
            path: 'customer_id',
            select:
              'connection_id socket_id current_booking name image phone email',
          },
          {
            path: 'driver_id',
            select:
              'vehicle_type_id socket_id connection_id currently_send_ride_request_generate_at ride_status status socket_id connection_id currently_send_ride_request longitude latitude email country_code phone name image',
          },
          {
            path: 'vehicle_id',
            select: 'vehicle_type image',
          },
          {
            path: 'vehicleDetail_id',
            select:
              'vehicle_photo driver_id vehicle_id name model number color',
          },
        ]);

      if (
        booking?.driver_id &&
        booking?.booking_status === BookingStatus.Accept
      ) {
        throw new HttpException(
          {
            error_description: 'The booking is already assigned.',
            error_code: 'The booking is already assigned.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      let dispatcherData = await this.model.admin.findOne({
        _id: new Types.ObjectId(payload?.user_id),
      });

      if (fleet_id) {
        dispatcherData = await this.model.Fleet.findOne({
          _id: new Types.ObjectId(payload?.user_id),
        });
      }

      this.activityService.logActivity({
        booking_id: booking?._id.toString(),
        userId: booking?._id,
        action: 'BOOKING_BROADCAST_START',
        resource: 'booking',
        description:
          'Manually broadcast by ' +
          dispatcherData?.name +
          ' dispatcher : Start',
        payload: payload,
      });

      await this.sent_broadcast_request(booking, 'Manual', fleet_id);

      return { message: 'Request successfully broadcasting' };
    } catch (error) {
      throw error;
    }
  }

  async sent_broadcast_request(
    booking: any,
    broadcast_type = 'Manual',
    fleet_id?: string,
  ) {
    try {
      const { pickup_lat, pickup_long, _id: bookingId } = booking;

      const vPriceId = booking.vehicle_id?._id || booking.vehicle_id;
      const vPrice: any = await this.model.vehicle.findOne({ vehicle_id: vPriceId }).lean();
      const vehicleRange = vPrice?.vehicle_range || 6;

      const bookingVehicleTypeId = booking.vehicle_id?._id
        ? new Types.ObjectId(booking.vehicle_id._id)
        : null;

      const bookingTime = moment.utc(
        booking.schedule_date ?? booking.created_at,
      );

      /* ---------------------------------------------------------
       * 1️⃣ REMOVE DRIVERS WITH CONFLICTING BOOKINGS
       * --------------------------------------------------------- */
      const fromTime = bookingTime.clone().subtract(30, 'minutes').valueOf();
      const toTime = bookingTime.clone().add(30, 'minutes').valueOf();

      const bookedDrivers = await this.model.booking
        .find({
          booking_status: { $nin: ['cancelled', 'failed', 'completed'] },
          schedule_date: { $gte: fromTime, $lte: toTime },
        })
        .select('driver_id');

      const bookedDriverIds = bookedDrivers
        .map((b) => b.driver_id?.toString())
        .filter(Boolean);

      /* ---------------------------------------------------------
       * 2️⃣ GET ELIGIBLE DRIVERS (FREELANCE + SALARIED)
       * --------------------------------------------------------- */
      let eligibleDriverIds =
        await this.commonService.getEligibleDriversByVehicleAndTime({
          vehicleTypeId: bookingVehicleTypeId,
          bookingTime,
          filter: booking?.filter,
          fleet_id,
        });

      eligibleDriverIds = eligibleDriverIds.filter(
        (id) => !bookedDriverIds.includes(id),
      );

      /* ---------------------------------------------------------
       * 3️⃣ DISTANCE + STATUS FILTER
       * --------------------------------------------------------- */
      const driversWithDistances: {
        driver: any;
        distance: number;
      }[] = [];

      for (const driverId of eligibleDriverIds) {
        const driver = await this.model.drivers.findOne({
          _id: driverId,
          status: 'online',
          ride_status: 'free',
          is_block: false,
          is_approved: true,
          ...(booking?.gender_prefrence === 'female' && {
            gender: Gender.Female,
          }),
          ...(fleet_id ? { fleet_id } : { fleet_id: null }),
        });

        if (!driver) continue;

        const distance = await this.commonService.calculate_radius_distance(
          pickup_lat,
          pickup_long,
          driver.latitude ?? 0,
          driver.longitude ?? 0,
        );

        if (distance <= vehicleRange || distance >= 30) {
          driversWithDistances.push({ driver, distance });
        }
      }

      driversWithDistances.sort((a, b) => a.distance - b.distance);
      const nearbyDrivers = driversWithDistances.map((d) => d.driver);

      /* ---------------------------------------------------------
       * 4️⃣ SEND BROADCAST
       * --------------------------------------------------------- */
      const titleLoc = await this.commonService.localization(
        'english',
        'send_booking_req_title',
      );

      await Promise.all(
        nearbyDrivers.map(async (driver) => {
          try {
            const fcmSession = await this.model.sessions.findOne({
              user_id: driver._id,
              scope: 'driver',
            });

            if (!fcmSession?.fcm_token) return;

            await this.commonService.send_notification(
              {
                title: titleLoc.english,
                req_type: 'broadcast',
                message: `Date/Time: ${momentTz(booking.schedule_date)
                  .tz(driver.timeZone)
                  .format('DD/MM/YYYY HH:mm')}
Pickup: ${booking?.pickup_address}
Drop-off: ${booking?.drop_address}
Trip price: $${booking?.total_amount}`,
              },
              fcmSession.fcm_token,
              {
                booking,
                type: 'booking_request',
                req_type: 'broadcast',
                generated_at: Date.now(),
              },
              fcmSession.device_type,
            );

            await this.model.drivers.updateOne(
              { _id: driver._id },
              {
                currently_send_ride_request: true,
                currently_send_ride_request_id: bookingId,
                currently_send_ride_request_generate_at: Date.now(),
              },
            );
          } catch (err) {
            console.error('Broadcast failed for driver:', driver._id);
          }
        }),
      );
    } catch (error) {
      this.activityService.logActivity({
        booking_id: booking?._id.toString(),
        userId: booking?.driver_id,
        action: 'BOOKING_BROADCAST_FAIL',
        resource: 'booking',
        description: 'Error in sent_broadcast_request',
        payload: { driver_id: booking?.driver_id },
      });
      throw error;
    }
  }

  private getDriverLevel(rides: number): string {
    if (rides >= 1 && rides <= 5) return 'Recruit';
    if (rides >= 6 && rides <= 15) return 'Lance';
    if (rides >= 16 && rides <= 30) return 'Corporal';
    if (rides >= 31 && rides <= 50) return 'Sergeant';
    if (rides >= 51) return 'Staff Sergeant';
    return 'Recruit';
  }

  async Ride_Completed_old(id, tollAmount: number, driver_id, parcel_img: string) {
    try {
      let toll_amount = 0;

      const booking_data: any = await this.find_booking_with_id(id);
      const driver: any = await this.model.drivers.findOne({ _id: driver_id });

      // ================= PARCEL VALIDATION =================
      if (booking_data.request_type === RequestType.Parcel && !parcel_img) {
        throw new Error(
          'Parcel image is required at the time of ride completion.',
        );
      }

      // ================= TOLL CALC =================
      if (tollAmount) {
        toll_amount =
          driver.preferred_currency === 'INR'
            ? await this.convert_payment_amount(
              driver.preferred_currency,
              tollAmount,
            )
            : tollAmount;
      }

      const updatedTotal =
        Number(booking_data.total_amount) + Number(toll_amount);

      const data: any = {
        ride_status: 'ride_completed',
        booking_status: BookingStatus.Completed,
        toll_price: toll_amount,
        total_amount: updatedTotal.toFixed(2),
        complete_delivery_at: Date.now(),
      };

      if (booking_data.request_type === RequestType.Parcel) {
        data.parcel_img_at_drop = parcel_img;
      } else if (booking_data.request_type === RequestType.Hourly) {
        const totalDistanceTravelled =
          await this.commonService.calculateDriverTravelledDistance(driver);

        const {
          baseFee,
          extraKmsTravelled,
          extraHoursTravelled,
          totalHoursTravelled,
          addOnKms,
          extraHoursAmount,
          extraKmsAmount
        } = this.commonService.calculateRentalUsage(
          booking_data,
          totalDistanceTravelled
        );



        const pricing = await this.commonService.calculateTotalBookingAmount(
          baseFee +
          Number(booking_data?.surcharge_amount || 0) +
          Number(booking_data?.waiting_charge || 0),
          booking_data,
          totalDistanceTravelled,
          addOnKms
        );

        const dropOffPlaceName = await this.commonService.getPlaceNameByCoords(
          driver.latitude,
          driver.longitude,
        );

        data.base_fee = Number(baseFee.toFixed(2));
        data.total_amount = pricing.total_amount;

        data.extra_kms = Number(extraKmsTravelled.toFixed(2));
        data.extra_hours = Number(extraHoursTravelled.toFixed(2));

        data.total_distance_covered = Number(totalDistanceTravelled.toFixed(2));
        data.total_hours = totalHoursTravelled;

        data.gst = pricing.payout_gst_amount + pricing.commission_gst_amount;

        data.commission_gst_amount = pricing.commission_gst_amount;
        data.payout_gst_amount = pricing.payout_gst_amount;
        data.app_commission = pricing.app_commission;

        data.toll_price = Number(toll_amount || 0);
        data.drop_address = dropOffPlaceName;
        data.drop_lat = driver.latitude;
        data.drop_long = driver.longitude;
      }

      // ================= HOURLY LOGIC (UNCHANGED) =================
      if (booking_data.request_type === RequestType.Hourly) {
        // ⚠️ Your existing hourly calculation block
        // (kept exactly same – skipped here for brevity)
      }

      // ================= ROUTE IMAGE =================
      const origin = driver?.way_points?.[0];
      const destination = driver?.way_points?.[driver?.way_points?.length - 1];

      const waypoints = driver?.way_points?.slice(
        1,
        driver?.way_points?.length,
      );

      const routeUrl = await this.commonService.generateStaticRouteImage(
        origin,
        destination,
        waypoints,
      );

      data.routeUrl = routeUrl?.staticMapUrl;

      // ================= UPDATE BOOKING =================
      await this.commonService.updateDriverLocationLogs(driver_id);
      await this.update_booking_with_id(id, data);

      // ================= WALLET / REFERRAL =================
      await this.addRefAmountForDriver(driver_id, booking_data);

      if (booking_data?.requested_by !== RequestedBy.Driver) {
        await this.addRefAmountForCustomer(
          booking_data.customer_id?._id,
          booking_data,
        );
      }

      // ================= DRIVER LEVEL UPDATE =================
      if (booking_data.is_volunteer) {
        driver.volunteer_ride_count = (driver.volunteer_ride_count || 0) + 1;
        driver.level = this.getDriverLevel(driver.volunteer_ride_count);
        await driver.save();
      }
      let key_1
      let key_2
      if (booking_data.request_type === RequestType.Parcel) {
        key_1 = "ride_completed_title_for_parcel";
        key_2 = 'ride_completed_description_for_parcel';
      } else {




        key_1 = 'ride_completed_title';


        key_2 = 'ride_completed_description';
      }

      // ================= ACTIVITY LOG =================
      await this.activityService.logActivity({
        driverId: driver_id,
        action: BookingActivites.Complete,
        booking_id: id,
        resource: 'Booking',
        description: 'Booking Completed',
      });

      const booking = await this.model.booking.findOne({ _id: id });

      // ======================================================
      // 🔔 CUSTOMER NOTIFICATION (TEMPLATE BASED)
      // ======================================================
      if (booking_data?.requested_by !== RequestedBy.Driver) {
        const customer = booking_data.customer_id;

        const customerTemplateKey =
          booking_data.request_type === RequestType.Parcel
            ? 'PARCEL_COMPLETED_CUSTOMER'
            : 'RIDE_COMPLETED_CUSTOMER';

        const customerTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: customerTemplateKey,
          }).lean();

        if (customerTemplate) {
          const lang = customerTemplate[customer.preferred_language]
            ? customer.preferred_language
            : 'english';

          const fcmTokens = await this.fetch_fcm_token(customer._id);

          const bookingObj = {
            _id: booking_data._id,
            booking_for: booking_data.booking_for,
            customer_id: booking_data.customer_id,
            company_client_id: booking_data.company_client_id,
            company_id: booking_data.company_id,
            agent_id: booking_data.agent_id,
            agent_customer_id: booking_data.agent_customer_id,
            payment_method: booking_data.payment_method,

            pickup_address: booking_data.pickup_address,
            pickup_lat: booking_data.pickup_lat,
            pickup_long: booking_data.pickup_long,

            drop_address: booking_data.drop_address,
            drop_lat: booking_data.drop_lat,
            drop_long: booking_data.drop_long,

            request_type: booking_data.request_type,
            total_rental_hours: booking_data.total_rental_hours,
            schedule_date: booking_data.schedule_date,

            distance_in_km: booking_data.distance_in_km,
            night_charges: booking_data.night_stay_charges,
            return_trip_charges: booking_data.return_trip_charges,

            total_amount: booking_data.total_amount,
            base_fee_with_discount: booking_data.base_fee_with_discount,
            base_fee: booking_data.base_fee,

            is_ride_started: booking_data.is_ride_started,
            you_earn: booking_data.you_earn,
            booking_status: booking_data.booking_status,
            ride_status: booking_data.ride_status,
            arrived_at_stop_1: booking.arrived_at_stop_1,
            arrived_at_stop_2: booking.arrived_at_stop_2,
            arrived_pickup_loc_at: booking.arrived_pickup_loc_at,
          };

          for (const fcm of fcmTokens) {
            await this.commonService.send_notification(
              {
                title: customerTemplate[lang].title,
                message: customerTemplate[lang].body,
              },
              fcm.fcm_token,
              {
                type: 'complete_ride',
                booking: bookingObj,
                title: customerTemplate[lang].title,
                body: customerTemplate[lang].body,
              },
            );
          }
        }
      }

      // ======================================================
      // 🔔 DRIVER NOTIFICATION (TEMPLATE BASED)
      // ======================================================
      const driverTemplateKey =
        booking_data.request_type === RequestType.Parcel
          ? 'PARCEL_COMPLETED_DRIVER'
          : 'RIDE_COMPLETED_DRIVER';

      const driverTemplate = await this.model.NotificationTemplateModel.findOne(
        {
          key: driverTemplateKey,
        },
      ).lean();

      if (driverTemplate) {
        const lang = driverTemplate[driver.preferred_language]
          ? driver.preferred_language
          : 'english';

        const fcmTokensDriver = await this.fetch_fcm_token(
          booking_data.driver_id,
        );

        for (const fcm of fcmTokensDriver) {
          await this.commonService.send_notification(
            {
              title: driverTemplate[lang].title,
              message: driverTemplate[lang].body,
            },
            fcm.fcm_token,
            {
              type: 'complete_ride_driver',
              booking,
              title: driverTemplate[lang].title,
              body: driverTemplate[lang].body,
            },
          );
        }
      }

      await this.bookingGateway.socket_data('track_shared_ride', booking);

      return { message: 'Ride completed successfully' };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async Ride_Completed(
    id: string,
    tollAmount: number,
    driver_id: string,
    parcel_img: string,
  ) {
    try {
      let toll_amount;

      const booking_data: any = await this.find_booking_with_id(id);
      if (!booking_data) {
        throw new HttpException('Booking not found', HttpStatus.NOT_FOUND);
      }

      const driver = await this.model.drivers.findOne({ _id: driver_id });
      if (!driver) {
        throw new HttpException('Driver not found', HttpStatus.NOT_FOUND);
      }

      /* ─────────── VALIDATION ─────────── */

      if (
        booking_data.request_type === RequestType.Parcel &&
        !parcel_img
      ) {
        throw new Error(
          'Parcel image is required at the time of ride completion.',
        );
      }

      /* ─────────── TOLL AMOUNT ─────────── */

      if (tollAmount) {
        if (driver.preferred_currency === 'INR') {
          toll_amount = await this.convert_payment_amount(
            driver.preferred_currency,
            tollAmount,
          );
        } else {
          toll_amount = tollAmount;
        }
      }

      const add_toll_amount =
        Number(booking_data.total_amount) + Number(toll_amount || 0);

      const update_total_amount = add_toll_amount.toFixed(2);

      let data: any = {
        ride_status: 'ride_completed',
        booking_status: BookingStatus.Completed,
        toll_price: Number(toll_amount || 0),
        total_amount: update_total_amount,
        complete_delivery_at: Date.now(),
      };

      /* ─────────── PARCEL / HOURLY LOGIC ─────────── */

      if (booking_data.request_type === RequestType.Parcel) {
        data.parcel_img_at_drop = parcel_img;
      }

      if (booking_data.request_type === RequestType.Hourly) {
        const totalDistanceTravelled =
          await this.commonService.calculateDriverTravelledDistance(driver);

        const {
          baseFee,
          extraKmsTravelled,
          extraHoursTravelled,
          totalHoursTravelled,
          addOnKms,
          extraHoursAmount,
          extraKmsAmount
        } = this.commonService.calculateRentalUsage(
          booking_data,
          totalDistanceTravelled,
        );

        const pricing =
          await this.commonService.calculateTotalBookingAmount(
            baseFee +
            Number(booking_data?.surcharge_amount || 0) +
            Number(booking_data?.waiting_charge || 0),
            booking_data,
            totalDistanceTravelled,
            addOnKms,
          );

        const dropOffPlaceName =
          await this.commonService.getPlaceNameByCoords(
            driver.latitude,
            driver.longitude,
          );

        Object.assign(data, {
          base_fee: Number(baseFee.toFixed(2)),
          total_amount: pricing.total_amount,
          extra_kms: Number(extraKmsTravelled.toFixed(2)),
          extra_hours: Number(extraHoursTravelled.toFixed(2)),
          total_distance_covered: Number(
            totalDistanceTravelled.toFixed(2),
          ),
          total_hours: totalHoursTravelled,
          gst:
            pricing.payout_gst_amount +
            pricing.commission_gst_amount,
          commission_gst_amount: pricing.commission_gst_amount,
          payout_gst_amount: pricing.payout_gst_amount,
          app_commission: pricing.app_commission,
          drop_address: dropOffPlaceName,
          drop_lat: driver.latitude,
          drop_long: driver.longitude,
          add_up_kms: Number(addOnKms?.toFixed(2)),
          extra_hours_amount: Number(extraHoursAmount?.toFixed(2)),
          extra_kms_amount: Number(extraKmsAmount?.toFixed(2)),
          basic_trip_amount: pricing.basic_trip_amount,
        });
      }

      /* ─────────── ROUTE IMAGE ─────────── */

      const origin = driver?.way_points?.[0];
      const destination =
        driver?.way_points?.[driver?.way_points?.length - 1];
      const waypoints =
        driver?.way_points?.slice(
          1,
          driver?.way_points?.length,
        );

      const routeUrl =
        await this.commonService.generateStaticRouteImage(
          origin,
          destination,
          waypoints,
        );

      data.routeUrl = routeUrl?.staticMapUrl;

      if (booking_data?.payment_method !== PaymentType.Cash) {
        data.payment_received = true;
      }

      /* ─────────── UPDATE BOOKING & DRIVER ─────────── */

      await this.commonService.updateDriverLocationLogs(driver_id);
      await this.update_booking_with_id(id, data);

      /* ─────────── WALLET UPDATE ─────────── */

      await this.addRefAmountForDriver(driver_id, booking_data);

      if (booking_data?.requested_by !== RequestedBy.Driver) {
        const recipient =
          booking_data.customer_id ?? booking_data.company_id;

        if (recipient?._id) {
          await this.addRefAmountForCustomer(
            recipient._id,
            booking_data,
          );
        }
      }

      /* ─────────── DRIVER LEVEL UPDATE ─────────── */

      if (booking_data.is_volunteer) {
        driver.volunteer_ride_count =
          (driver.volunteer_ride_count || 0) + 1;
        driver.level = this.getDriverLevel(
          driver.volunteer_ride_count,
        );
        await driver.save();
      }

      // const booking = await this.model.booking.findOne({ _id: id }).select('');
      const booking = await this.model.booking
        .findById(id)
        .select({
          _id: 1,
          booking_id: 1,
          request_type: 1,
          customer_id: 1,
          driver_id: 1,
          vehicle_id: 1,
          vehicleDetail_id: 1,
          is_ac: 1,
          insurance_fees: 1,
          infrastructure_fees: 1,
          airport_pickup_charges: 1,
          airport_drop_charges: 1,
          city_fees: 1,
          total_distance_covered: 1,
          distance_in_km: 1,
          total_rental_hours: 1,
          total_hours: 1,
          pickup_address: 1,
          drop_address: 1,
          pickup_lat: 1,
          pickup_long: 1,
          drop_lat: 1,
          drop_long: 1,
          total_amount: 1,
          payment_method: 1,
          booking_status: 1,
          ride_status: 1,
          created_at: 1,
          start_ride_at: 1,
          complete_delivery_at: 1
        })
        .populate('customer_id', 'name')
        .populate('vehicleDetail_id', 'vehicle_number')
        .lean();


      /* ─────────── ACTIVITY LOG ─────────── */

      await this.activityService.logActivity({
        driverId: driver_id,
        action: BookingActivites.Complete,
        booking_id: id,
        resource: 'Booking',
        description: 'Booking Completed',
      });

      /* ─────────── CUSTOMER / COMPANY NOTIFICATION ─────────── */

      if (booking_data?.requested_by !== RequestedBy.Driver) {
        const recipient =
          booking_data.customer_id ?? booking_data.company_id;

        if (recipient) {
          const lang = recipient.preferred_language || 'english';

          const titleKey =
            booking_data.request_type === RequestType.Parcel
              ? 'ride_completed_title_for_parcel'
              : 'ride_completed_title';

          const descKey =
            booking_data.request_type === RequestType.Parcel
              ? 'ride_completed_description_for_parcel'
              : 'ride_completed_description';

          const title =
            await this.commonService.localization(lang, titleKey);

          const description =
            await this.commonService.localization(lang, descKey);

          const fcmTokens = await this.fetch_fcm_token(recipient);

          for (const token of fcmTokens) {
            await this.commonService.send_notification(
              {
                title: title[lang],
                message: description[lang],
              },
              token.fcm_token,
              {
                type: 'complete_ride',
                booking,
                title: title[lang],
                body: description[lang],
              },
            );
          }
        }
      }

      /* ─────────── DRIVER NOTIFICATION ─────────── */

      const driverLang =
        booking_data.driver_id.preferred_language || 'english';

      const driverTitleKey =
        booking_data.request_type === RequestType.Parcel
          ? 'parcel_delivery_title'
          : 'complete_ride_title_driver';

      const driverDescKey =
        booking_data.request_type === RequestType.Parcel
          ? 'parcel_delivery_description'
          : 'complete_ride_description_driver';

      const driverTitle =
        await this.commonService.localization(
          driverLang,
          driverTitleKey,
        );

      const driverDescription =
        await this.commonService.localization(
          driverLang,
          driverDescKey,
        );

      const fcmTokensDriver = await this.fetch_fcm_token(
        booking_data.driver_id,
      );

      for (const token of fcmTokensDriver) {
        await this.commonService.send_notification(
          {
            title: driverTitle[driverLang],
            message: driverDescription[driverLang],
          },
          token.fcm_token,
          {
            type: 'complete_ride_driver',
            booking,
            title: driverTitle[driverLang],
            body:
              booking_data.payment_method === PaymentType.Pass
                ? 'You have successfully completed the ride.'
                : driverDescription[driverLang],
          },
        );
      }

      // if payment mode is not cash start the upcoming accepted ride
      if (booking_data.payment_method !== PaymentType.Cash) {
        this.startUpcomingAcceptedRide(driver_id);
      }


      await this.bookingGateway.socket_data(
        'track_shared_ride',
        booking,
      );

      return { message: 'The ride has been completed successfully' };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async startUpcomingAcceptedRide(driverId: string) {

    try {

      const driver = await this.model.drivers.findOne({ _id: driverId });

      if (!driver) return;

      const upcomingBooking = await this.model.booking.findOne({ driver_id: driverId, booking_status: BookingStatus.Accept });

      if (!upcomingBooking) return;

      await this.model.drivers.findOneAndUpdate({ _id: driverId }, { $set: { ride_status: ride_status.busy, current_booking: upcomingBooking._id as any, upcoming_booking: null } });

    } catch (error) {

      throw error;

    }

  }


  async getReciept(id: string, timezone?: string) {
    return this.commonService.getReciept(id, timezone);
  }

  async Add_refre_money_to_wallet(
    customer_type,
    customer_id,
    booking_id,
    config_customer_referral_amount,
    customerApplied_applied_referral_code,
    wallet_type,
    wallet_status,
    refer_amount_consumed = false,
  ) {
    try {
      let total_add_amount = 0;
      let total_deduct_amount = 0;

      if (customer_type == 'driver') {
        if (wallet_status == 'deduct') {
          await this.model.wallet.create({
            driver_id: customer_id,
            booking_id: booking_id,
            amount: Math.abs(config_customer_referral_amount),
            applied_refer_code: customerApplied_applied_referral_code,
            status: 'deduct',
            wallet_type: wallet_type,
            created_at: Date.now(),
            refer_amount_consumed: refer_amount_consumed,
          });
        } else {
          await this.model.wallet.create({
            driver_id: customer_id,
            booking_id: booking_id,
            amount: Math.abs(config_customer_referral_amount),
            applied_refer_code: customerApplied_applied_referral_code,
            status: 'add',
            wallet_type: wallet_type,
            created_at: Date.now(),
            refer_amount_consumed: refer_amount_consumed,
          });
        }

        const add_money = await this.model.wallet.find({
          driver_id: customer_id,
          status: 'add',
        });
        const deduct_money = await this.model.wallet.find({
          driver_id: customer_id,
          status: 'deduct',
        });
        for (const add of add_money) {
          total_add_amount += add.amount;
        }
        for (const deduct of deduct_money) {
          total_deduct_amount += deduct.amount;
        }
        const total_wallet_balance = (
          total_add_amount - total_deduct_amount
        ).toFixed(2);
        await this.model.drivers.updateOne(
          { _id: customer_id },
          { wallet_balance: total_wallet_balance },
        );

        this.activityService.logActivity({
          booking_id: booking_id.toString(),
          userId: customer_id,
          action: 'WALLET_ADD',
          resource: 'wallet',
          description:
            'Driver wallet add booking_id -' +
            booking_id +
            ' customer_type =' +
            customer_type +
            ' driver ' +
            config_customer_referral_amount +
            ', wallet_status=' +
            wallet_status +
            ' , total_wallet_balance = ' +
            total_wallet_balance,
          payload: {
            driver_id: customer_id,
            booking_id: booking_id,
            amount: config_customer_referral_amount,
            applied_refer_code: customerApplied_applied_referral_code,
            status: wallet_status,
            wallet_type: wallet_type,
            created_at: Date.now(),
            refer_amount_consumed: refer_amount_consumed,
          },
        });
      } else {
        Logger.log('Wallet status', wallet_status);
        if (wallet_status == 'deduct') {
          let deductAmount = await this.model.wallet.create({
            customer_id: customer_id,
            booking_id: booking_id,
            amount: Math.abs(config_customer_referral_amount),
            applied_refer_code: customerApplied_applied_referral_code,
            status: 'deduct',
            wallet_type: wallet_type,
            created_at: Date.now(),
          });
        } else {
          await this.model.wallet.create({
            customer_id: customer_id,
            booking_id: booking_id,
            amount: Math.abs(config_customer_referral_amount),
            applied_refer_code: customerApplied_applied_referral_code,
            status: 'add',
            wallet_type: wallet_type,
            created_at: Date.now(),
          });
        }

        const add_money = await this.model.wallet.find({
          customer_id: customer_id,
          status: 'add',
        });
        const deduct_money = await this.model.wallet.find({
          customer_id: customer_id,
          status: 'deduct',
        });
        for (const add of add_money) {
          total_add_amount += add.amount;
        }
        for (const deduct of deduct_money) {
          total_deduct_amount += deduct.amount;
        }
        const total_wallet_balance = (
          total_add_amount - total_deduct_amount
        ).toFixed(2);
        await this.model.customers.updateOne(
          { _id: customer_id },
          { wallet_balance: total_wallet_balance },
        );

        this.activityService.logActivity({
          booking_id: booking_id.toString(),
          userId: customer_id,
          action: 'WALLET_ADD',
          resource: 'wallet',
          description:
            'Customer wallet add booking_id -' +
            booking_id +
            ' customer_type =' +
            customer_type +
            ' Customer amount ' +
            config_customer_referral_amount +
            ' total_wallet_balance = ' +
            total_wallet_balance +
            ' customer_id=' +
            customer_id,
          payload: {
            customer_id: customer_id,
            booking_id: booking_id,
            amount: config_customer_referral_amount,
            applied_refer_code: customerApplied_applied_referral_code,
            status: wallet_status,
            wallet_type: wallet_type,
            created_at: Date.now(),
          },
        });
      }

      return { message: 'payment completed' };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  fetchDiffInDays = async (timestampMs) => {
    try {
      const today = moment().startOf('day'); // current date at midnight
      const targetDate = moment(timestampMs).startOf('day'); // provided date at midnight

      return targetDate.diff(today, 'days'); // can be positive or negative
    } catch (error) {
      throw error;
    }
  };

  addRefAmountForDriver = async (driver_id, booking_data) => {
    try {
      const driverCompletedBookingsCount =
        await this.model.booking.countDocuments({
          driver_id: new Types.ObjectId(driver_id),
          booking_status: BookingStatus?.Completed,
        });
      let driver = await this.model.drivers.findOne({
        _id: new Types.ObjectId(driver_id),
      });
      if (!driver?.applied_referral_code) return;

      // let driver = await this.model.drivers.findOne({ referral_code: driver?.applied_referral_code });
      let fetchRefral = await this.model.Refrals.findOne({
        _id: driver?.referral_id,
      });
      let totalDiffInDays = await this.fetchDiffInDays(driver?.created_at);
      let numberOfDays = fetchRefral?.no_of_days_for_driver;
      if (
        driverCompletedBookingsCount == fetchRefral?.driver_ref_cond_no &&
        totalDiffInDays <= numberOfDays &&
        !driver?.applied_referral_code_consumed
      ) {
        const driverOwner = await this.model.drivers
          .findOne({ referral_code: driver?.applied_referral_code })
          .populate('referral_id');
        // applied driver

        // this.Add_refre_money_to_wallet(
        //   'driver',
        //   driver._id,
        //   booking_data?._id,
        //   fetchRefral?.driver_ref_amount,
        //   driver?.applied_referral_code,
        //   WalletType.FromDriverRefer,
        //   'add',
        // );

        // // add in Earning Table for Payout

        // var driverEarningsConsume = await this.model.driverEarnings.create({
        //   customer_id: booking_data?.customer_id,
        //   driver_id: booking_data?.driver_id,
        //   booking_id: null, //booking_data._id,
        //   tax: booking_data?.gst,
        //   booking_amount: fetchRefral?.driver_ref_amount.toFixed(2),
        //   admin_comission_amount: 0,
        //   booking_status: 'completed',
        //   amount: fetchRefral?.driver_ref_amount?.toFixed(2),
        //   earning_type: EarningType?.EarningTypeRefer,
        //   created_at: Date.now(),
        // });

        // Activity log

        // this.model.activity.create({
        //   booking_id: null,
        //   userId: driverOwner?._id,
        //   action: 'REFER_DRIVER_APPLIED',
        //   resource: 'wallet',
        //   record_model: this.model.driverEarnings.modelName,
        //   record_id: driverEarningsConsume?._id
        //     ? driverEarningsConsume?._id
        //     : null,
        //   description:
        //     'Driver earnings after applied coupon ' +
        //     driver?.applied_referral_code +
        //     ' -Coupon Owner Name ' +
        //     driverOwner?.name +
        //     ' , Completed Bookings Count-' +
        //     driverCompletedBookingsCount +
        //     ', Admin added value -' +
        //     fetchRefral?.driver_ref_cond_no,
        //   payload: driverEarningsConsume,
        // });

        /// now only reffered driver got the full money

        await this.model.drivers.updateOne(
          { _id: driver?._id },
          { applied_referral_code_consumed: true },
        );

        // code owner driver
        this.Add_refre_money_to_wallet(
          'driver',
          driverOwner?._id,
          booking_data?._id,
          fetchRefral?.driver_ref_amount,
          null,
          WalletType?.ForOwnerRefer,
          'add',
        );

        // add in Earning Table for Payout

        var driverEarnings = await this.model.driverEarnings.create({
          customer_id: booking_data?.customer_id,
          driver_id: driverOwner?._id,
          booking_id: null,
          tax: booking_data?.gst,
          booking_amount: fetchRefral?.driver_ref_amount.toFixed(2),
          admin_comission_amount: 0,
          booking_status: 'completed',
          amount: fetchRefral?.driver_ref_amount.toFixed(2),
          earning_type: EarningType?.EarningTypeRefer,
          created_at: Date.now(),
        });

        // Activity log

        this.model.activity.create({
          booking_id: null,
          userId: driverOwner._id,
          action: 'REFER_DRIVER',
          resource: 'wallet',
          record_model: this.model.driverEarnings.modelName,
          record_id: driverEarnings?._id ? driverEarnings?._id : null,
          description: 'Owner Driver Earnings - from ' + driver?.name,
          payload: driverEarnings,
        });

        // End Activity Log
      } // End Driver
    } catch (error) {
      throw error;
    }
  };

  addRefAmountForCustomer = async (customer_id: string, booking_data) => {
    try {
      let customer: any = await this.model.customers.findOne({
        _id: new Types.ObjectId(customer_id),
      });
      if (!customer?.applied_referral_code) return;

      // const customer = await this.model.customers.findOne({ _id: });
      let fetchRefral = await this.model.Refrals.findOne({
        _id: customer?.referral_id,
      });

      let totalDiffInDays = await this.fetchDiffInDays(customer?.created_at);
      let numberOfDays = fetchRefral?.no_of_days_for_cus;
      const customerCompletedBookingsCount =
        await this.model.booking.countDocuments({
          customer_id: new Types.ObjectId(customer_id),
          booking_status: BookingStatus?.Completed,
        });
      if (
        customerCompletedBookingsCount == fetchRefral?.cus_ref_cond_no &&
        +totalDiffInDays <= +numberOfDays &&
        !customer?.applied_referral_code_consumed
      ) {
        // const customerApplied = await this.model.customers
        //   .findOne({ _id: booking_data?.customer_id?._id })
        //   .populate('referral_id');
        // this.Add_refre_money_to_wallet(
        //   'customer',
        //   customerApplied?._id,
        //   booking_data?._id,
        //   fetchRefral?.cus_ref_amount,
        //   customerApplied?.applied_referral_code,
        //   WalletType?.FromCustomerRefer,
        //   'add',
        // );

        await this.model.customers.updateOne(
          { _id: new Types.ObjectId(customer_id) },
          { applied_referral_code_consumed: true },
        );

        // Code owner customer

        const customerOwner = await this.model.customers
          .findOne({ referral_code: customer?.applied_referral_code })
          .populate('referral_id');

        this.Add_refre_money_to_wallet(
          'customer',
          customerOwner?._id,
          booking_data?._id,
          fetchRefral?.cus_ref_amount,
          null,
          WalletType?.ForOwnerRefer,
          'add',
        );
      }
    } catch (error) {
      throw error;
    }
  };

  async add_tip(booking_id, body, req, user_id) {
    try {
      let tip_amount;

      const customer = await this.model.customers.findOne({ _id: user_id });
      const booking_data: any = await this.find_booking_with_id(booking_id);

      // ================= TIP AMOUNT CONVERSION =================
      if (customer.preferred_currency === 'INR') {
        tip_amount = await this.convert_payment_amount(
          customer.preferred_currency,
          body.tip_amount,
        );
      } else {
        tip_amount = body.tip_amount;
      }

      // ================= TIP VALIDATION =================
      if (tip_amount > booking_data.total_amount) {
        // ❗ API ERROR → localization is OK here
        const language = req.headers['language'] || 'english';

        const tipExceedTemplate = await this.commonService.localization(
          language,
          'tip_exceed',
        );

        throw new HttpException(
          {
            error_code: tipExceedTemplate[language],
            error_description: tipExceedTemplate[language],
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      // ================= UPDATE BOOKING =================
      const updatedTotal =
        Number(booking_data.total_amount) + Number(tip_amount);

      await this.update_booking_with_id(booking_id, {
        tip_amount: tip_amount,
        total_amount: updatedTotal.toFixed(2),
      });

      const booking: any = await this.find_booking_with_id(booking_id);

      // ================= FETCH DRIVER + FCM =================
      const driver = booking_data.driver_id;
      const fcm_tokens = await this.fetch_fcm_token(driver._id);

      // ================= TEMPLATE BASED NOTIFICATION =================
      const template = await this.model.NotificationTemplateModel.findOne({
        key: 'TIP_UPDATED_BY_CUSTOMER',
      }).lean();

      if (template) {
        const lang = template[driver.preferred_language]
          ? driver.preferred_language
          : 'english';

        for (const fcm of fcm_tokens) {
          await this.commonService.send_notification(
            {
              title: template[lang].title,
              message: template[lang].body,
            },
            fcm.fcm_token,
            {
              type: 'update_tip',
              booking: booking,
              title: template[lang].title,
              body: template[lang].body,
            },
          );
        }
      }

      // ================= API RESPONSE =================
      return { message: 'Tip added successfully' };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async booking_listing(body, payload) {
    try {
      let user;
      let bookings: any = [];
      let count = 0;
      const skip = (body.page - 1) * body.limit;
      if (payload.scope === 'driver') {
        user = await this.model.drivers.findOne({ _id: payload.user_id });
      } else if (payload.scope === 'customer') {
        user = await this.model.customers.findOne({ _id: payload.user_id });
      } else if (payload.scope === 'agent') {
        user = await this.model.agents.findOne({ _id: payload.user_id });
      }
      if (body.status === 'current') {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (payload.scope === 'driver') {
          bookings = await this.model.booking
            .find({
              driver_id: new mongosse.Types.ObjectId(payload.user_id),
              booking_status: { $in: [BookingStatus.Accept, null] },
            })
            .sort({ created_at: -1 })
            .skip(skip)
            .limit(body.limit);

          count = await this.model.booking.countDocuments({
            driver_id: new mongosse.Types.ObjectId(payload.user_id),
            booking_status: { $in: [BookingStatus.Accept, null] },
          });
        } else if (payload.scope === 'agent') {
          bookings = await this.model.booking
            .find({
              agent_id: new mongosse.Types.ObjectId(payload.user_id),
              booking_status: { $in: [BookingStatus.Accept, null] },
            })
            .sort({ created_at: -1 })
            .skip(skip)
            .limit(body.limit);
          count = await this.model.booking.countDocuments({
            agent_id: new mongosse.Types.ObjectId(payload.user_id),
            booking_status: { $in: [BookingStatus.Accept, null] },
          });
        } else {
          bookings = await this.model.booking
            .find({
              customer_id: new mongosse.Types.ObjectId(payload.user_id),
              booking_status: { $in: [BookingStatus.Accept, null] },
            })
            .sort({ created_at: -1 })
            .skip(skip)
            .limit(body.limit);
          count = await this.model.booking.countDocuments({
            customer_id: new mongosse.Types.ObjectId(payload.user_id),
            booking_status: { $in: [BookingStatus.Accept, null] },
          });
        }
      } else if (body.status === 'past') {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (payload.scope === 'driver') {
          bookings = await this.model.booking
            .find({
              driver_id: new mongosse.Types.ObjectId(payload.user_id),
              booking_status: {
                $in: [
                  BookingStatus.Cancelled,
                  BookingStatus.Completed,
                  BookingStatus.Failed,
                ],
              },
            })
            .sort({ created_at: -1 })
            .skip(skip)
            .limit(body.limit);

          count = await this.model.booking.countDocuments({
            driver_id: new mongosse.Types.ObjectId(payload.user_id),
            booking_status: {
              $in: [
                BookingStatus.Cancelled,
                BookingStatus.Completed,
                BookingStatus.Failed,
              ],
            },
          });
        } else if (payload.scope === 'agent') {
          bookings = await this.model.booking
            .find({
              agent_id: new mongosse.Types.ObjectId(payload.user_id),
              booking_status: {
                $in: [
                  BookingStatus.Cancelled,
                  BookingStatus.Completed,
                  BookingStatus.Failed,
                ],
              },
            })
            .sort({ created_at: -1 })
            .skip(skip)
            .limit(body.limit);

          count = await this.model.booking.countDocuments({
            agent_id: new mongosse.Types.ObjectId(payload.user_id),
            booking_status: {
              $in: [
                BookingStatus.Cancelled,
                BookingStatus.Completed,
                BookingStatus.Failed,
              ],
            },
          });
        } else {
          bookings = await this.model.booking
            .find({
              customer_id: new mongosse.Types.ObjectId(payload.user_id),
              booking_status: {
                $in: [
                  BookingStatus.Cancelled,
                  BookingStatus.Completed,
                  BookingStatus.Failed,
                ],
              },
            })
            .sort({ created_at: -1 })
            .skip(skip)
            .limit(body.limit);

          count = await this.model.booking.countDocuments({
            customer_id: new mongosse.Types.ObjectId(payload.user_id),
            booking_status: {
              $in: [
                BookingStatus.Cancelled,
                BookingStatus.Completed,
                BookingStatus.Failed,
              ],
            },
          });
        }
      }
      const convertedBookings = await Promise.all(
        bookings.map(async (booking) => {
          let convertcurrencydata = {
            base_fee: booking.base_fee,
            coupon_discount: booking.coupon_discount,
            gst: booking.gst,
            total_amount: booking.total_amount,
            waiting_charge: booking.stop_charges,
          };
          const response = await this.convert_currency(
            user.preferred_currency,
            convertcurrencydata,
          );
          return {
            ...booking._doc,
            base_fee: response.convertedBaseFee,
            total_amount: response.convertedTotalAmount,
            gst: response.convertedGstAmount,
            coupon_discount: response.convertedCouponAmount,
            stop_charges: response.convertedStopCharges,
          };
        }),
      );
      return { count: count, data: convertedBookings };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async getOrderDetails(id: string) {
    try {
      const booking = await this.model.booking.findById(id);
      const orderId = booking?.cashfree_order_id;

      const status = await this.cashfreeService.fetchOrder(orderId);
      return status;
    } catch (error) {
      throw error;
    }
  }

  async booking_cancelled(
    booking_id: string,
    body: CancelBookingDto,
    payload,
    req,
  ) {
    try {

      let language = req.headers['language'] || 'english';
      let key_1 = 'cancelled_booking';

      const cancel_booking_msg = await this.commonService.localization(
        language,
        key_1,
      );

      const currentBookingData = await this.model.booking.findOne({ _id: booking_id });

      let cancelled_booking;
      if (payload?.scope === 'driver') {
        const booking = await this.model.booking.findOne({
          _id: booking_id,
        });
        const driver = await this.model.drivers.findOneAndUpdate(
          {
            _id: payload?.user_id,
          },
          {
            $inc: {
              cancellation_charges: booking?.cancellation_charges || 0,
            },
          },
          { new: true },
        );

        await this.model.payments.findOneAndUpdate(
          { booking_id: booking._id },
          {
            $set: {
              ...(booking?.company_id
                ? { company_id: booking?.company_id }
                : { customer_id: booking?.customer_id }),

              // if driver is Utrav's salaried don't store driver id as payment is being settled outside the app
              // ...(isSalaried
              //   ? {}
              //   : {
              //     [payoutTo === 'fleet' ? 'fleet_id' : 'driver_id']:
              //       payoutOwnerId,
              //   }),
              driver_id: booking?.driver_id,

              amount: booking?.total_amount,
              commision_amount: driver?.cancellation_charges.toFixed(2),
              // agent_commission: booking.agent_commission,
              payout_amount: 0,
              status: 'cancelled',
              payment_type: "cash",
              pending_amount_status: 'due',
              admin_gst_amount: 0,
              driver_gst_amount: 0,
              tip_amount: 0,
              created_at: Date.now(),
            },
            $setOnInsert: {
              booking_id: booking._id,
            },
          },
          { upsert: true },
        );

        await this.commonService.updateDriverLocationLogs(payload?.user_id);

        if (booking?.is_request_type_broadcast) {
          cancelled_booking = await this.model.booking.findOneAndUpdate(
            {
              _id: booking_id,
            },
            {
              cancelled_by: payload.scope,
              cancelled_reason: body.cancelled_reason,
              booking_status: null,
              ride_status: null,
              is_ride_started: false,
              booking_type: 'current',
              commission_type: CommissionType?.Commission,
            },
            { new: true },
          );
          await this.model.customers.updateOne(
            { _id: cancelled_booking.customer_id },
            { current_booking: cancelled_booking?._id },
          );
        } else {
          cancelled_booking = await this.model.booking.findOneAndUpdate(
            {
              _id: booking_id,
            },
            {
              cancelled_by: payload.scope,
              cancelled_reason: body.cancelled_reason,
              booking_status: BookingStatus.Cancelled,
              booking_type: 'cancelled',
            },
            { new: true },
          );
          await this.model.customers.updateOne(
            { _id: cancelled_booking.customer_id },
            { current_booking: null },
          );
        }

      } else {

        const booking = await this.model.booking.findOne({ _id: booking_id });
        await this.commonService.updateDriverLocationLogs(booking?.driver_id);
        const customer = await this.model.customers.findOne({ _id: booking?.customer_id });

        customer.current_booking = null;

        // let cancellationAmount = 0;

        // if booking is cancelled by customer (and is not on pass model) after driver reached the pickup point then apply cancellation charges on customer
        if (booking?.ride_status === "reached_at_pickup" && booking?.payment_method !== "pass") {
          customer.pending_amount = Number(customer?.pending_amount || 0) + Number(booking?.cancellation_charges);
          const cancellationAmount = Number(booking?.cancellation_charges || 0) * ((Number(booking?.commission_percentage || 0) / 100));
          console.log("cancellationAmount", cancellationAmount);
          const chargesToDriver = Number(booking?.cancellation_charges || 0) - cancellationAmount;
          const driver = await this.model.drivers.findByIdAndUpdate(
            { _id: booking?.driver_id },
            {
              $inc: {
                cancellation_charges: -Number(chargesToDriver),
              }
            },
            { new: true },
          );
          console.log("driver", driver);

          await this.model.payments.findOneAndUpdate(
            { booking_id: booking._id },
            {
              $set: {
                ...(booking?.company_id
                  ? { company_id: booking?.company_id }
                  : { customer_id: booking?.customer_id }),

                // if driver is Utrav's salaried don't store driver id as payment is being settled outside the app
                // ...(isSalaried
                //   ? {}
                //   : {
                //     [payoutTo === 'fleet' ? 'fleet_id' : 'driver_id']:
                //       payoutOwnerId,
                //   }),
                driver_id: booking?.driver_id,

                amount: booking?.total_amount,
                commision_amount: cancellationAmount.toFixed(2),
                // agent_commission: booking.agent_commission,
                payout_amount: chargesToDriver?.toFixed(2),
                status: 'cancelled',
                payment_type: "card",
                pending_amount_status: 'due',
                admin_gst_amount: 0,
                driver_gst_amount: 0,
                tip_amount: 0,
                created_at: Date.now(),
              },
              $setOnInsert: {
                booking_id: booking._id,
              },
            },
            { upsert: true },
          );

        }

        cancelled_booking = await this.model.booking.findOneAndUpdate(
          { _id: booking_id },
          {
            cancelled_by: payload.scope,
            cancelled_reason: body.cancelled_reason,
            booking_status: BookingStatus.Cancelled,
            booking_type: 'cancelled',
          },
          { new: true },
        );

        await customer.save();

      }

      const driver = await this.model.drivers.findOne({ _id: cancelled_booking.driver_id });

      if (driver?.current_booking?.toString() === booking_id) {

        await this.model.drivers.updateOne(
          { _id: cancelled_booking.driver_id },
          { current_booking: null, ride_status: ride_status.free },
        );

      } else if (driver?.upcoming_booking?.toString() === booking_id) {

        await this.model.drivers.updateOne(
          { _id: cancelled_booking.driver_id },
          { upcoming_booking: null }
        );

      }
      // }
      const booking = await this.model.booking.findOne({ _id: booking_id });

      const activity_data: any = {
        ...(payload?.scope === 'driver'
          ? { driverId: payload?.user_id }
          : { userId: payload?.user_id }),
        action: BookingActivites.Cancel,
        booking_id: booking_id,
        resource: 'Booking',
        description: 'Booking Cancelled',
        payload: {
          cancelled_by: payload?.scope,
          cancelled_reason: body?.cancelled_reason,
        },
      };

      await this.activityService.logActivity(activity_data);

      // if commission type is pass  ----  recredit the limit to passes
      if (currentBookingData?.commission_type === CommissionType.Pass) {

        // if booking have fleet_id this is fleet booking
        if (currentBookingData?.fleet_id) {

          this.commonService.updateFleetPassLimitForCancelCases(booking?.pass_id?.toString());

        }

        // if there is no fleet_id  this is normal driver booking
        else {

          this.commonService.updatePassLimitForCancelCases(booking?.pass_id?.toString());

        }

      }

      if (payload?.scope === 'driver' && cancelled_booking?.is_request_type_broadcast) {
        this.rebroadcastBooking(cancelled_booking, cancelled_booking?.customer_id);
      }

      const sendTo =
        req?.payload?.user_id == cancelled_booking.customer_id
          ? cancelled_booking?.driver_id
          : cancelled_booking?.customer_id;
      try {
        let user;
        let key_2;
        let key_1;
        if (payload.scope === 'driver') {
          user = await this.model.customers.findOne({
            _id: booking.customer_id,
          });

          key_2 = 'ride_cancelled_description_driver';
          key_1 = 'ride_cancelled_title_driver';
        } else {
          user = await this.model.drivers.findOne({ _id: booking.driver_id });
          key_2 = 'ride_cancelled_description_customer';
          key_1 = 'ride_cancelled_description_customer';
        }
        // let key_1 = 'ride_cancelled_title';

        const ride_cancel_title = await this.commonService.localization(
          user.preferred_language,
          key_1,
        );
        const ride_cancel_description = await this.commonService.localization(
          user.preferred_language,
          key_2,
        );
        const fcm_token = await this.model.sessions.find({ user_id: sendTo });
        for (const fcmTokens of fcm_token) {
          const notifyPayload = {
            title: ride_cancel_title[user.preferred_language],
            message: ride_cancel_description[user.preferred_language],
          };
          let data_push = {
            type: 'ride_cancelled',
            booking: booking,
            title: ride_cancel_title[user.preferred_language],
            body: ride_cancel_description[user.preferred_language],
          };

          await this.commonService.send_notification(
            notifyPayload,
            fcmTokens.fcm_token,
            data_push,
          );
        }
      } catch (error) {
        console.log(error, '<-----notification failed');
      }

      return { message: cancel_booking_msg[language] };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async check_rides_under_5km_radius(
    pickup_lat,
    pick_up_long,
    filter,
    gender_prefrence,
  ) {
    try {

      const allVehicleTypes = await this.model.vehicle.find();

      const vehicleRangeMap = new Map();
      allVehicleTypes.forEach((vehicle) => {
        vehicleRangeMap.set(vehicle.vehicle_id?.toString(), vehicle.vehicle_range);
      });

      const availableVehicleIds: any[] = [];

      /** --------------------------------------------------
       * 1️⃣ FIND VEHICLE TYPES MATCHING FILTER
       * -------------------------------------------------- */
      const vehicleTypeQuery: any = { status: 'active' };

      if (filter?.includes('wheel_chair'))
        vehicleTypeQuery.wheel_chair_availabilty = true;
      if (filter?.includes('child_seat'))
        vehicleTypeQuery.child_seat_availabilty = true;

      const vehicleTypes = await this.model.vehicle_detail.find(
        vehicleTypeQuery,
        {
          vehicle_id: 1,
        },
      );

      const uniqueVehicleTypeIds = [
        ...new Set(vehicleTypes.map((v) => v.vehicle_id.toString())),
      ];

      /** --------------------------------------------------
       * 2️⃣ GET ELIGIBLE DRIVERS (COMMON METHOD)
       * -------------------------------------------------- */
      let eligibleDriverIds: string[] = [];

      for (const vehicleTypeId of uniqueVehicleTypeIds) {
        const drivers =
          await this.commonService.getEligibleDriversByVehicleAndTime({
            vehicleTypeId: new Types.ObjectId(vehicleTypeId),
            bookingTime: moment(),
            filter,
          });
        eligibleDriverIds.push(...drivers);
      }

      eligibleDriverIds = [...new Set(eligibleDriverIds)];

      /** --------------------------------------------------
       * 3️⃣ FETCH DRIVER PROFILES
       * -------------------------------------------------- */
      const driverQuery: any = {
        _id: { $in: eligibleDriverIds },
        status: status.Online,
        ride_status: ride_status.free,
        is_approved: true,
        is_block: false,
        is_deleted: false,
      };

      if (gender_prefrence?.toLowerCase() === 'female') {
        driverQuery.gender = Gender.Female;
      }

      const drivers = await this.model.drivers.find(driverQuery);

      /** --------------------------------------------------
       * 4️⃣ RADIUS FILTER (≤ 7km)
       * -------------------------------------------------- */
      for (const driver of drivers) {
        const distance = await this.commonService.calculate_radius_distance(
          pickup_lat,
          pick_up_long,
          driver.latitude ?? 0,
          driver.longitude ?? 0,
        );

        if (distance > vehicleRangeMap.get(driver.vehicle_type_id?.toString())) continue;

        const duration_time = await this.commonService.getDuration(
          pickup_lat,
          pick_up_long,
          driver.latitude,
          driver.longitude,
        );


        const DriverActiveVehicle = await this.commonService.isDriverHaveActiveVehicle(driver._id?.toString())

        if (DriverActiveVehicle) {
          availableVehicleIds.push({
            vehicle_id: DriverActiveVehicle?.vehicle_id,
            duration_time
          });
        }
      }

      return availableVehicleIds;
    } catch (error) {
      console.error('check_rides_under_5km_radius error:', error);
      throw error;
    }
  }

  async find_drivers_for_request(
    pickup_lat,
    pick_up_long,
    vehicle_id: string,
    booking_id,
    filter,
    created_at,
    customer,
    gender_prefrence,
    algorithm: string = JobAssignmentAlgorithm.RoundRobin,
    request_type: string = RequestType.Ride
  ) {
    const TIME_LIMIT = 180;

    let vehicle_type_group = null;
    if (!vehicle_id) {
      const booking = await this.model.booking.findById(booking_id).lean();
      vehicle_type_group = booking?.vehicle_type_group;
    }

    const vehicleType: any = vehicle_id
      ? await this.model.vehicle.findOne({ vehicle_id: vehicle_id }).lean()
      : (vehicle_type_group
        ? await this.model.vehicle.findOne({ vehicle_id: await this.model.vehicleType.findOne({ vehicle_type_group }).then(vt => vt?._id) }).lean()
        : null);

    const vehicleRange = vehicleType?.vehicle_range || 6;

    while (true) {

      const booking_detail = await this.model.booking.findOne({
        _id: booking_id,
      });

      console.log('find_drivers_for_request ====>>>', booking_detail)

      if (booking_detail.booking_status === BookingStatus.Cancelled) {
        throw new HttpException(
          {
            error_code: 'booking cancelled by customer',
            error_description: 'booking_cancelled_by_customer',
          },
          HttpStatus.BAD_REQUEST,
        );
      } else if (booking_detail.booking_status === BookingStatus.Accept) {
        throw new HttpException(
          {
            error_code: 'booking accepted by driver',
            error_description: 'booking_accepted_by_driver',
          },
          HttpStatus.BAD_REQUEST,
        );
      } else {
        try {
          let current_time: any = new Date();
          let current_time_in_ms = current_time.getTime();
          let time_difference_ms = current_time_in_ms - created_at;
          let time_difference_sec = time_difference_ms / 1000; // Convert milliseconds to seconds
          let bookings_sec = Math.round(time_difference_sec);
          let driversWithDistances = [];
          let same_vehicle_driver: any[] = [];

          const upgradeVehicleSearch = this.isUpgradeVehicleSearch(algorithm, bookings_sec);

          let vehicleIdsForSearch = [];
          if (vehicle_id) {
            vehicleIdsForSearch = [new Types.ObjectId(vehicle_id)];
          } else if (booking_detail.vehicle_type_group) {
            const vehicleTypes = await this.model.vehicleType.find({
              vehicle_type_group: booking_detail.vehicle_type_group,
            }).lean();
            vehicleIdsForSearch = vehicleTypes.map((vt) => vt._id);
          }

          const eligibleDriverIds =
            await this.commonService.getEligibleDriversByVehicleAndTime({
              // vehicleTypeId: vehicleIdsForSearch,
              vehicleTypeId: new Types.ObjectId(vehicle_id),
              bookingTime: moment(created_at),
              filter,
              is_upgrade_vehicle_search: upgradeVehicleSearch
            });

          console.log('eligibleDriverIds', eligibleDriverIds);

          const driversIds = eligibleDriverIds.map((id) => ({ driver_id: id }));

          let dispatch_drivers_upcoming_in_45min: any =
            await this.dispatchBookingDrivers();
          const excludedDriverIds = dispatch_drivers_upcoming_in_45min.map(
            (driver) => driver.driver_id,
          );

          for (const check_driver_radius of driversIds) {
            const query: any = {
              _id: check_driver_radius.driver_id,
              fleet_id: null,
            };

            if (gender_prefrence?.toLowerCase() === 'female') {
              query.gender = Gender.Female;
            }

            let driver_location = await this.model.drivers.findOne(query);

            let distance_in_radius =
              await this.commonService.calculate_radius_distance(
                pickup_lat,
                pick_up_long,
                driver_location?.latitude ? driver_location.latitude : 0,
                driver_location?.longitude ? driver_location.longitude : 0,
              );

            if (distance_in_radius > vehicleRange) continue;

            switch (algorithm) {
              case JobAssignmentAlgorithm.RoundRobin: {
                let distance_to_find_driver = 7;
                if (bookings_sec >= 120) {
                  distance_to_find_driver = 10;
                }

                if (distance_in_radius <= distance_to_find_driver) {
                  driversWithDistances.push({
                    driver_id: check_driver_radius.driver_id,
                    distance: distance_in_radius.toFixed(2),
                  });
                }

                break;
              }

              case JobAssignmentAlgorithm.LeastServed: {
                let distance_to_find_driver = 5;
                if (bookings_sec >= 120) {
                  distance_to_find_driver = 8;
                }

                if (distance_in_radius <= distance_to_find_driver) {
                  const totalRidesCompletedToday =
                    await this.getTodayCompletedRides(
                      check_driver_radius.driver_id,
                    );
                  driversWithDistances.push({
                    driver_id: check_driver_radius.driver_id,
                    distance: distance_in_radius.toFixed(2),
                    totalRidesCompletedToday: totalRidesCompletedToday,
                  });
                }
                break;
              }

              case JobAssignmentAlgorithm.Rating: {
                let distance_to_find_driver = 5;
                if (bookings_sec >= 120) {
                  distance_to_find_driver = 8;
                }

                if (distance_in_radius <= distance_to_find_driver) {
                  const totalRating =
                    await this.getDriverRating(
                      check_driver_radius.driver_id,
                    );
                  driversWithDistances.push({
                    driver_id: check_driver_radius.driver_id,
                    distance: distance_in_radius.toFixed(2),
                    totalRating: totalRating
                  });
                }
                break;
              }

              case JobAssignmentAlgorithm.Broadcast: {
                let distance_to_find_driver = 7;
                if (distance_in_radius <= distance_to_find_driver) {
                  driversWithDistances.push({
                    driver_id: check_driver_radius.driver_id,
                    distance: distance_in_radius.toFixed(2),
                  });
                }
                break;
              }
            }
          }

          //sortings as per algorithm
          switch (algorithm) {

            case JobAssignmentAlgorithm.LeastServed: {
              driversWithDistances.sort((a, b) => {
                const aRides = Number(a?.totalRidesCompletedToday ?? 0);
                const bRides = Number(b?.totalRidesCompletedToday ?? 0);

                if (aRides === bRides) {
                  return Number(a?.distance ?? 0) - Number(b?.distance ?? 0);
                }
                return aRides - bRides;
              });
            }

            case JobAssignmentAlgorithm.Rating: {
              driversWithDistances.sort((a, b) => {
                const aRating = Number(a?.totalRating ?? 0);
                const bRating = Number(b?.totalRating ?? 0);

                if (aRating === bRating) {
                  return Number(a?.distance ?? 0) - Number(b?.distance ?? 0);
                }
                return aRating - bRating;
              });
            }

            default: {
              driversWithDistances.sort(
                (a, b) => Number(a.distance ?? 0) - Number(b.distance ?? 0),
              );
            }
          }

          // Extract and push driver IDs into the same_vehicle_driver array
          same_vehicle_driver = driversWithDistances.map(
            (driver) => driver.driver_id,
          );

          const already_noti_send: any =
            await this.model.booking_notifications.findOne({
              booking_id: new mongoose.Types.ObjectId(booking_id),
            });

          let customer_detail = await this.model.customers.findOne({
            _id: customer,
          });
          if (!customer_detail) {
            customer_detail = await this.model.agentCustomers.findOne({
              _id: customer,
            });
          }

          let company_detail = await this.model.CompanyModel.findOne({
            _id: booking_detail?.company_id,
          });

          console.log('company_detail', company_detail)

          const driversToBroadcast = [];

          for (const driverId of same_vehicle_driver) {
            // check for driver who are busy but just 5 mins far from destination
            const driver: any = await this.model.drivers.findOne({ _id: driverId }).populate('current_booking');

            if (!driver) continue;

            if (driver?.upcoming_booking) continue;

            if (driver.ride_status === ride_status.busy && driver?.current_booking) {

              const distanceFromDestination = await this.commonService.calculateEstimatedTimeInMinutes(
                driver?.latitude?.toString(),
                driver?.longitude?.toString(),
                driver?.current_booking?.drop_lat?.toString(),
                driver?.current_booking?.drop_long?.toString()
              );

              if (distanceFromDestination > 5) {
                continue;
              }

            }

            if (driver.go_to_enabled) {
              const isOnWay = await this.checkIfRideIsOnWay(driver, booking_detail);
              if (!isOnWay) continue;
            }

            const driverLocation = await this.model.drivers.findOne(
              {
                $and: [
                  { _id: driverId },
                  { _id: { $nin: already_noti_send?.driver_ids ?? null } },
                  { _id: { $nin: excludedDriverIds } },
                  { service_prefrence: request_type },
                  {
                    ...(customer_detail && customer_detail.phone && { phone: { $ne: customer_detail.phone } }),
                    ...(customer_detail && customer_detail.email && { email: { $ne: customer_detail.email } }),
                    // phone: { $ne: customer_detail.phone ? customer_detail.phone : company_detail.phone },
                    // email: { $ne: customer_detail.email ? customer_detail.email : company_detail.email },
                    status: status.Online,
                    fleet_id: null,
                    // ride_status: ride_status.free,
                    is_deleted: false,
                    is_approved: true,
                    currently_send_ride_request: false,
                    is_block: false,
                  },
                ],
              },
              {
                latitude: 1,
                longitude: 1,
                _id: 1,
                preferred_language: 1,
                preferred_currency: 1,
              },
            );

            if (driverLocation) {
              if (algorithm === JobAssignmentAlgorithm.Broadcast) {
                driversToBroadcast.push(driverLocation);
              } else {
                return driverLocation;
              }
            }
          }

          if (bookings_sec > TIME_LIMIT) {
            await this.model.booking.updateOne(
              { _id: booking_id },
              { booking_status: BookingStatus.Failed },
            );

            const activity_data: any = {
              action: BookingActivites.Fail,
              resource: 'Booking',
              description: 'Booking failed',
              booking_id: booking_id,
              payload: {
                failed_by: 'system',
              },
            };

            await this.activityService.logActivity(activity_data);

            const booking = await this.model.booking.findOne({
              _id: booking_id,
            });

            if (booking.requested_by === 'agent') {
              const refundAmount = this.commonService.calculateAgentPayableAmount(booking);
              console.log("refundAmount : ", refundAmount)

              await this.commonService.refund(booking, refundAmount);
            }

            if (booking.company_id && (booking.payment_method === PaymentType.Wallet || booking.payment_method === PaymentType.Credit)) {
              const company = await this.model.CompanyModel.findOne({ _id: booking.company_id });
              company.wallet_balance = Number(company.wallet_balance) + Number(booking.total_amount || 0);

              await this.model.wallet.create({
                company_id: company._id,
                booking_id: booking._id,
                amount: booking.total_amount,
                status: 'refund',
              });

              await company.save();
            }

            const fcm_token = await this.model.sessions.find({
              user_id: booking.customer_id,
            });
            {
              booking.requested_by === 'agent' ? (await this.model.agentCustomers.updateOne(
                { _id: booking.agent_customer_id },
                { current_booking: null },
              )) : (await this.model.customers.updateOne(
                { _id: booking.customer_id },
                { current_booking: null },
              ))
            }
            let pushData;
            for (let fcmToken of fcm_token) {
              if (customer_detail.preferred_language === 'english') {
                pushData = {
                  title: 'No Available Drivers Nearby',
                  message:
                    "We’re sorry, but we couldn't find a driver at this moment. Please try again in a few minutes.",
                };
              } else {
                pushData = {
                  title: 'आसपास कोई उपलब्ध ड्राइवर नहीं',
                  message:
                    'हमें खेद है, लेकिन इस समय कोई ड्राइवर नहीं मिल सका। कृपया कुछ मिनटों बाद पुनः प्रयास करें।',
                };
              }
              let data_push = {
                booking: booking,
                type: 'driver_not_available',
                title: 'No Available Drivers Nearby',
                body: "We’re sorry, but we couldn't find a driver at this moment. Please try again in a few minutes.",
              };
              await this.commonService.send_notification(
                pushData,
                fcmToken.fcm_token,
                data_push,
              );
            }

            let socket_data = await this.socket_booking_accepted(
              String(booking_id),
            );

            await this.model.drivers.updateMany(
              {
                currently_send_ride_request_id: new Types.ObjectId(booking_id),
              },
              {
                $set: {
                  currently_send_ride_request: false,
                  currently_send_ride_request_id: null,
                  currently_send_ride_request_generate_at: null,
                },
              },
            );

            console.log(socket_data, '<----from socket_booking_accepted');

            const { socketIds, booking_details }: any = socket_data;

            console.log('INSIDE --- accept_booking socketIds', socketIds);

            socketIds.forEach((socketId) => {
              this.server
                .to(socketId)
                .emit('socket_booking_accepted', { booking: booking_details });
            });

            throw new HttpException(
              {
                error_code: 'DRIVER_NOT_AVAILABLE',
                error_description: 'Driver not available',
              },
              HttpStatus.BAD_REQUEST,
            );
          }

          if (algorithm === JobAssignmentAlgorithm.Broadcast) {
            console.log(driversToBroadcast, 'driversToBroadcast');
            return driversToBroadcast;
          }
        } catch (error) {
          console.log('error', error);
          throw error;
        }
      }
    }
  }

  isUpgradeVehicleSearch(
    algorithm: string,
    bookings_sec: number
  ): boolean {

    switch (algorithm) {

      case JobAssignmentAlgorithm.RoundRobin:
      case JobAssignmentAlgorithm.LeastServed:
      case JobAssignmentAlgorithm.Rating: {
        return bookings_sec >= 120; // for last one mintue upgrade vehicle search
      }

      case JobAssignmentAlgorithm.Broadcast: {
        return true;
      }

      default: {
        return false;
      }

    }

  }

  // async find_drivers_for_request(
  //   pickup_lat,
  //   pick_up_long,
  //   vehicle_id: string,
  //   booking_id,
  //   filter,
  //   created_at,
  //   customer,
  //   gender_prefrence,
  //   algorithm: string = JobAssignmentAlgorithm.RoundRobin
  // ) {
  //   const TIME_LIMIT = 180;
  //   while (true) {
  //     const booking_detail = await this.model.booking.findOne({
  //       _id: booking_id,
  //     });
  //     if (booking_detail.booking_status === BookingStatus.Cancelled) {
  //       throw new HttpException(
  //         {
  //           error_code: 'booking cancelled by customer',
  //           error_description: 'booking_cancelled_by_customer',
  //         },
  //         HttpStatus.BAD_REQUEST,
  //       );
  //     } else if (booking_detail.booking_status === BookingStatus.Accept) {
  //       throw new HttpException(
  //         {
  //           error_code: 'booking accepted by driver',
  //           error_description: 'booking_accepted_by_driver',
  //         },
  //         HttpStatus.BAD_REQUEST,
  //       );
  //     } else {
  //       try {
  //         let current_time: any = new Date();
  //         let current_time_in_ms = current_time.getTime();
  //         let time_difference_ms = current_time_in_ms - created_at;
  //         let time_difference_sec = time_difference_ms / 1000; // Convert milliseconds to seconds
  //         let bookings_sec = Math.round(time_difference_sec);
  //         let driversWithDistances = [];
  //         let same_vehicle_driver: any[] = [];

  //         let queryFilter = { vehicle_id: vehicle_id, status: 'active' };

  //         if (filter?.includes('wheel_chair')) {
  //           queryFilter['wheel_chair_availabilty'] = true;
  //         }
  //         if (filter?.includes('child_seat')) {
  //           queryFilter['child_seat_availabilty'] = true;
  //         }

  //         const driversIds = await this.model.vehicle_detail.find(queryFilter, {
  //           driver_id: 1,
  //         });
  //         let dispatch_drivers_upcoming_in_45min: any =
  //           await this.dispatchBookingDrivers();
  //         const excludedDriverIds = dispatch_drivers_upcoming_in_45min.map(
  //           (driver) => driver.driver_id,
  //         );

  //         for (const check_driver_radius of driversIds) {

  //           const query: any = {
  //             _id: check_driver_radius.driver_id,
  //             fleet_id: null
  //           }

  //           if (gender_prefrence?.toLowerCase() === "female") {
  //             query.gender = Gender.Female
  //           }

  //           let driver_location = await this.model.drivers.findOne(query);

  //           console.log("Driver found :- ", driver_location)

  //           let distance_in_radius =
  //             await this.commonService.calculate_radius_distance(
  //               pickup_lat,
  //               pick_up_long,
  //               driver_location?.latitude ? driver_location.latitude : 0,
  //               driver_location?.longitude ? driver_location.longitude : 0,
  //             );

  //           // driver search according to algorithm defined by admin
  //           switch (algorithm) {

  //             case JobAssignmentAlgorithm.RoundRobin: {

  //               let distance_to_find_driver = 7;
  //               console.log("round robin distance", bookings_sec, distance_to_find_driver)

  //               if (bookings_sec >= 120) {
  //                 console.log("round robin distance increased", bookings_sec, distance_to_find_driver)
  //                 distance_to_find_driver = 10;
  //               }

  //               if (distance_in_radius <= distance_to_find_driver) {
  //                 console.log("round robin distance matched", bookings_sec, distance_to_find_driver)
  //                 driversWithDistances.push({
  //                   driver_id: check_driver_radius.driver_id,
  //                   distance: distance_in_radius.toFixed(2),
  //                 });
  //               }

  //               break;
  //             }

  //             case JobAssignmentAlgorithm.LeastServed: {

  //               let distance_to_find_driver = 5;
  //               console.log("least served distance", bookings_sec, distance_to_find_driver)

  //               if (bookings_sec >= 120) {
  //                 console.log("least served distance increased", bookings_sec, distance_to_find_driver)
  //                 distance_to_find_driver = 8;
  //               }

  //               if (distance_in_radius <= distance_to_find_driver) {
  //                 console.log("least served distance matched", bookings_sec, distance_to_find_driver)
  //                 const totalRidesCompletedToday = await this.getTodayCompletedRides(check_driver_radius.driver_id);
  //                 driversWithDistances.push({
  //                   driver_id: check_driver_radius.driver_id,
  //                   distance: distance_in_radius.toFixed(2),
  //                   totalRidesCompletedToday: totalRidesCompletedToday
  //                 });
  //               }

  //               break;
  //             }

  //             case JobAssignmentAlgorithm.Broadcast: {

  //               let distance_to_find_driver = 7;

  //               if (distance_in_radius <= distance_to_find_driver) {
  //                 console.log("broadcast distance matched", bookings_sec, distance_to_find_driver)
  //                 driversWithDistances.push({
  //                   driver_id: check_driver_radius.driver_id,
  //                   distance: distance_in_radius.toFixed(2),
  //                 });
  //               }

  //               break;
  //             }

  //           }
  //         }

  //         if (algorithm === JobAssignmentAlgorithm.LeastServed) {

  //           driversWithDistances.sort((a, b) => {

  //             const aRides = Number(a?.totalRidesCompletedToday ?? 0);
  //             const bRides = Number(b?.totalRidesCompletedToday ?? 0);

  //             if (aRides === bRides) {
  //               return Number(a?.distance ?? 0) - Number(b?.distance ?? 0);
  //             }

  //             return aRides - bRides;

  //           });

  //           console.log("sorted for least served", driversWithDistances)

  //         } else {

  //           driversWithDistances.sort((a, b) => Number(a.distance ?? 0) - Number(b.distance ?? 0));

  //           console.log("sorted for round robin", driversWithDistances)

  //         }

  //         console.log("driversWithDistances", driversWithDistances)

  //         // Extract and push driver IDs into the same_vehicle_driver array
  //         same_vehicle_driver = driversWithDistances.map(
  //           (driver) => driver.driver_id,
  //         );

  //         const already_noti_send: any =
  //           await this.model.booking_notifications.findOne({
  //             booking_id: new mongoose.Types.ObjectId(booking_id),
  //           });

  //         let customer_detail = await this.model.customers.findOne({
  //           _id: customer,
  //         });

  //         const driversToBroadcast = [];

  //         for (const driverId of same_vehicle_driver) {
  //           const driverLocation = await this.model.drivers.findOne(
  //             {
  //               $and: [
  //                 { _id: driverId },
  //                 { _id: { $nin: already_noti_send?.driver_ids ?? null } },
  //                 { _id: { $nin: excludedDriverIds } },
  //                 {
  //                   phone: { $ne: customer_detail.phone },
  //                   email: { $ne: customer_detail.email },
  //                   status: status.Online,
  //                   fleet_id: null,
  //                   ride_status: ride_status.free,
  //                   is_deleted: false,
  //                   is_approved: true,
  //                   currently_send_ride_request: false,
  //                   is_block: false
  //                 },
  //               ],
  //             },
  //             {
  //               latitude: 1,
  //               longitude: 1,
  //               _id: 1,
  //               preferred_language: 1,
  //               preferred_currency: 1,
  //             }, // Projection: Include latitude, longitude, and _id fields
  //           );

  //           if (driverLocation) {
  //             if (algorithm === JobAssignmentAlgorithm.Broadcast) {
  //               driversToBroadcast.push(driverLocation);
  //             } else {
  //               return driverLocation;
  //             }
  //           }

  //         }

  //         if (bookings_sec > TIME_LIMIT) {

  //           await this.model.booking.updateOne(
  //             { _id: booking_id },
  //             { booking_status: BookingStatus.Failed },
  //           );

  //           const activity_data: any = {
  //             action: BookingActivites.Fail,
  //             resource: 'Booking',
  //             description: 'Booking failed',
  //             booking_id: booking_id,
  //             payload: {
  //               failed_by: "system"
  //             }
  //           };

  //           await this.activityService.logActivity(activity_data);

  //           const booking = await this.model.booking.findOne({
  //             _id: booking_id,
  //           });
  //           const fcm_token = await this.model.sessions.find({
  //             user_id: booking.customer_id,
  //           });
  //           await this.model.customers.updateOne(
  //             { _id: booking.customer_id },
  //             { current_booking: null },
  //           );
  //           let pushData;
  //           for (let fcmToken of fcm_token) {
  //             if (customer_detail.preferred_language === 'english') {
  //               pushData = {
  //                 title: 'No Available Drivers Nearby',
  //                 message:
  //                   "We’re sorry, but we couldn't find a driver at this moment. Please try again in a few minutes.",
  //               };
  //             } else {
  //               pushData = {
  //                 title: 'आसपास कोई उपलब्ध ड्राइवर नहीं',
  //                 message:
  //                   'हमें खेद है, लेकिन इस समय कोई ड्राइवर नहीं मिल सका। कृपया कुछ मिनटों बाद पुनः प्रयास करें।',
  //               };
  //             }
  //             let data_push = {
  //               booking: booking,
  //               type: 'driver_not_available',
  //               title: 'No Available Drivers Nearby',
  //               body:
  //                 "We’re sorry, but we couldn't find a driver at this moment. Please try again in a few minutes.",
  //             };
  //             await this.commonService.send_notification(
  //               pushData,
  //               fcmToken.fcm_token,
  //               data_push,
  //             );
  //           }

  //           let socket_data = await this.socket_booking_accepted(String(booking_id))

  //           await this.model.drivers.updateMany({
  //             currently_send_ride_request_id: new Types.ObjectId(booking_id)
  //           }, {
  //             $set: {
  //               currently_send_ride_request: false,
  //               currently_send_ride_request_id: null,
  //               currently_send_ride_request_generate_at: null
  //             }
  //           });

  //           console.log(socket_data, '<----from socket_booking_accepted');

  //           const { socketIds, booking_details }: any = socket_data

  //           console.log("INSIDE --- accept_booking socketIds", socketIds)

  //           socketIds.forEach((socketId) => {
  //             this.server.to(socketId).emit("socket_booking_accepted", { booking: booking_details });
  //           });

  //           throw new HttpException(
  //             {
  //               error_code: 'DRIVER_NOT_AVAILABLE',
  //               error_description: 'Driver not available',
  //             },
  //             HttpStatus.BAD_REQUEST,
  //           );
  //         }

  //         if (algorithm === JobAssignmentAlgorithm.Broadcast) {
  //           console.log(driversToBroadcast, 'driversToBroadcast');
  //           return driversToBroadcast;
  //         }

  //       } catch (error) {
  //         console.log('error', error);
  //         throw error;
  //       }
  //     }
  //   }
  // }

  async find_drivers_for_rebroadcast(
    pickup_lat,
    pick_up_long,
    vehicle_id: string,
    booking_id,
    filter,
    created_at,
    customer,
    gender_prefrence,
    algorithm: string = JobAssignmentAlgorithm.RoundRobin,
    requested_by
  ) {
    try {
      let driversWithDistances = [];
      let same_vehicle_driver: any[] = [];

      let queryFilter = { vehicle_id: vehicle_id, status: 'active' };

      if (filter?.includes('wheel_chair')) {
        queryFilter['wheel_chair_availabilty'] = true;
      }
      if (filter?.includes('child_seat')) {
        queryFilter['child_seat_availabilty'] = true;
      }

      const driversIds = await this.model.vehicle_detail.find(queryFilter, {
        driver_id: 1,
      });

      let dispatch_drivers_upcoming_in_45min: any =
        await this.dispatchBookingDrivers();
      const excludedDriverIds = dispatch_drivers_upcoming_in_45min.map(
        (driver) => driver.driver_id,
      );

      for (const check_driver_radius of driversIds) {
        const query: any = {
          _id: check_driver_radius.driver_id,
        };

        if (gender_prefrence?.toLowerCase() === 'female') {
          query.gender = Gender.Female;
        }

        let driver_location = await this.model.drivers.findOne(query);

        let distance_in_radius =
          await this.commonService.calculate_radius_distance(
            pickup_lat,
            pick_up_long,
            driver_location?.latitude ? driver_location.latitude : 0,
            driver_location?.longitude ? driver_location.longitude : 0,
          );

        let distance_to_find_driver = 7;

        if (distance_in_radius <= distance_to_find_driver) {
          driversWithDistances.push({
            driver_id: check_driver_radius.driver_id,
            distance: distance_in_radius.toFixed(2),
          });
        }
      }
      driversWithDistances.sort(
        (a, b) => Number(a.distance ?? 0) - Number(b.distance ?? 0),
      );

      // Extract and push driver IDs into the same_vehicle_driver array
      same_vehicle_driver = driversWithDistances.map(
        (driver) => driver.driver_id,
      );

      const alreadyActionPerformedByDrivers =
        await this.model.declined_bookings.find({
          booking_id: new mongoose.Types.ObjectId(booking_id),
        });

      const already_noti_send = alreadyActionPerformedByDrivers?.map(
        (item) => item.driver_id,
      );

      let customer_detail
      if (requested_by === 'agent') {
        customer_detail = await this.model.agents.findOne({
          _id: customer,
        });
      } else {
        customer_detail = await this.model.customers.findOne({
          _id: customer,
        });
      }

      const driversToBroadcast = [];

      for (const driverId of same_vehicle_driver) {
        const driverLocation = await this.model.drivers.findOne(
          {
            $and: [
              { _id: driverId },
              { _id: { $nin: already_noti_send ?? null } },
              { _id: { $nin: excludedDriverIds } },
              {
                phone: { $ne: customer_detail.phone },
                email: { $ne: customer_detail.email },
                status: status.Online,
                ride_status: ride_status.free,
                is_deleted: false,
                is_approved: true,
                currently_send_ride_request: false,
                is_block: false,
              },
            ],
          },
          {
            latitude: 1,
            longitude: 1,
            _id: 1,
            preferred_language: 1,
            preferred_currency: 1,
          }, // Projection: Include latitude, longitude, and _id fields
        );

        if (driverLocation) {
          driversToBroadcast.push(driverLocation);
        }
      }
      return driversToBroadcast;
    } catch (error) {
      console.log('error', error);
    }
  }

  async find_drivers_for_round_robin(
    pickup_lat,
    pick_up_long,
    vehicle_id: string,
    booking_id,
    filter,
    created_at,
    customer,
    gender_prefrence,
  ) {
    const TIME_LIMIT = 180;
    while (true) {
      const booking_detail = await this.model.booking.findOne({
        _id: booking_id,
      });
      if (booking_detail.booking_status === BookingStatus.Cancelled) {
        throw new HttpException(
          {
            error_code: 'booking cancelled by customer',
            error_description: 'booking_cancelled_by_customer',
          },
          HttpStatus.BAD_REQUEST,
        );
      } else {
        try {
          let current_time: any = new Date();
          let current_time_in_ms = current_time.getTime();
          let time_difference_ms = current_time_in_ms - created_at;
          let time_difference_sec = time_difference_ms / 1000;
          let bookings_sec = Math.round(time_difference_sec);
          let driversWithDistances = [];
          let same_vehicle_driver: any[] = [];

          let queryFilter = { vehicle_id: vehicle_id, status: 'active' };

          if (filter?.includes('wheel_chair')) {
            queryFilter['wheel_chair_availabilty'] = true;
          }
          if (filter?.includes('child_seat')) {
            queryFilter['child_seat_availabilty'] = true;
          }

          const driversIds = await this.model.vehicle_detail.find(queryFilter, {
            driver_id: 1,
          });
          let dispatch_drivers_upcoming_in_45min: any =
            await this.dispatchBookingDrivers();

          const excludedDriverIds = dispatch_drivers_upcoming_in_45min.map(
            (driver) => driver.driver_id,
          );

          for (const check_driver_radius of driversIds) {
            const query: any = {
              _id: check_driver_radius.driver_id,
            };

            if (gender_prefrence?.toLowerCase() === 'female') {
              query.gender = Gender.Female;
            }

            let driver_location = await this.model.drivers.findOne(query);

            let distance_in_radius =
              await this.commonService.calculate_radius_distance(
                pickup_lat,
                pick_up_long,
                driver_location?.latitude ? driver_location.latitude : 0,
                driver_location?.longitude ? driver_location.longitude : 0,
              );

            let distance_to_find_driver = 7;

            if (bookings_sec >= 120) {
              distance_to_find_driver = 10;
            }

            if (distance_in_radius <= distance_to_find_driver) {
              driversWithDistances.push({
                driver_id: check_driver_radius.driver_id,
                distance: distance_in_radius.toFixed(2),
              });
            }
          }

          // Sort the drivers by distance in ascending order

          driversWithDistances.sort((a, b) => a.distance - b.distance);

          // Extract and push driver IDs into the same_vehicle_driver array
          same_vehicle_driver = driversWithDistances.map(
            (driver) => driver.driver_id,
          );

          const already_noti_send: any =
            await this.model.booking_notifications.findOne({
              booking_id: new mongoose.Types.ObjectId(booking_id),
            });

          let customer_detail = await this.model.customers.findOne({
            _id: customer,
          });

          for (const driverId of same_vehicle_driver) {
            const driverLocation = await this.model.drivers.findOne(
              {
                $and: [
                  { _id: driverId },
                  { _id: { $nin: already_noti_send?.driver_ids ?? null } },
                  { _id: { $nin: excludedDriverIds } },
                  {
                    phone: { $ne: customer_detail.phone },
                    email: { $ne: customer_detail.email },
                    status: status.Online,
                    ride_status: ride_status.free,
                    is_deleted: false,
                    is_approved: true,
                    currently_send_ride_request: false,
                    is_block: false,
                  },
                ],
              },
              {
                latitude: 1,
                longitude: 1,
                _id: 1,
                preferred_language: 1,
                preferred_currency: 1,
              }, // Projection: Include latitude, longitude, and _id fields
            );

            if (driverLocation) {
              return driverLocation;
            }
          }
          if (bookings_sec > TIME_LIMIT) {
            await this.model.booking.updateOne(
              { _id: booking_id },
              { booking_status: BookingStatus.Failed },
            );
            const activity_data: any = {
              action: BookingActivites.Fail,
              resource: 'Booking',
              description: 'Booking failed',
              booking_id: booking_id,
              payload: {
                failed_by: 'system',
              },
            };

            await this.activityService.logActivity(activity_data);

            const booking = await this.model.booking.findOne({
              _id: booking_id,
            });
            const fcm_token = await this.model.sessions.find({
              user_id: booking.customer_id,
            });
            await this.model.customers.updateOne(
              { _id: booking.customer_id },
              { current_booking: null },
            );
            let pushData;
            for (let fcmToken of fcm_token) {
              if (customer_detail.preferred_language === 'english') {
                pushData = {
                  title: 'No Available Drivers Nearby',
                  message:
                    "We’re sorry, but we couldn't find a driver at this moment. Please try again in a few minutes.",
                };
              } else {
                pushData = {
                  title: 'आसपास कोई उपलब्ध ड्राइवर नहीं',
                  message:
                    'हमें खेद है, लेकिन इस समय कोई ड्राइवर नहीं मिल सका। कृपया कुछ मिनटों बाद पुनः प्रयास करें।',
                };
              }
              let data_push = {
                booking: booking,
                type: 'driver_not_available',
                title: 'No Available Drivers Nearby',
                body: "We’re sorry, but we couldn't find a driver at this moment. Please try again in a few minutes.",
              };
              await this.commonService.send_notification(
                pushData,
                fcmToken.fcm_token,
                data_push,
              );
            }
            throw new HttpException(
              {
                error_code: 'DRIVER_NOT_AVAILABLE',
                error_description: 'Driver not available',
              },
              HttpStatus.BAD_REQUEST,
            );
          }
        } catch (error) {
          console.log('error', error);
          throw error;
        }
      }
    }
  }

  async find_drivers_for_least_served(
    pickup_lat,
    pick_up_long,
    vehicle_id: string,
    booking_id,
    filter,
    created_at,
    customer,
    gender_prefrence,
  ) {
    const TIME_LIMIT = 180;
    while (true) {
      const booking_detail = await this.model.booking.findOne({
        _id: booking_id,
      });
      if (booking_detail.booking_status === BookingStatus.Cancelled) {
        throw new HttpException(
          {
            error_code: 'booking cancelled by customer',
            error_description: 'booking_cancelled_by_customer',
          },
          HttpStatus.BAD_REQUEST,
        );
      } else {
        try {
          let current_time: any = new Date();
          let current_time_in_ms = current_time.getTime();
          let time_difference_ms = current_time_in_ms - created_at;
          let time_difference_sec = time_difference_ms / 1000; // Convert milliseconds to seconds
          let bookings_sec = Math.round(time_difference_sec);
          let driversWithDistances = [];
          let same_vehicle_driver: any[] = [];

          let queryFilter = { vehicle_id: vehicle_id, status: 'active' };

          if (filter?.includes('wheel_chair')) {
            queryFilter['wheel_chair_availabilty'] = true;
          }
          if (filter?.includes('child_seat')) {
            queryFilter['child_seat_availabilty'] = true;
          }

          const driversIds = await this.model.vehicle_detail.find(queryFilter, {
            driver_id: 1,
          });
          let dispatch_drivers_upcoming_in_45min: any =
            await this.dispatchBookingDrivers();

          const excludedDriverIds = dispatch_drivers_upcoming_in_45min.map(
            (driver) => driver.driver_id,
          );

          for (const check_driver_radius of driversIds) {
            const query: any = {
              _id: check_driver_radius.driver_id,
            };

            if (gender_prefrence?.toLowerCase() === 'female') {
              query.gender = Gender.Female;
            }

            let driver_location = await this.model.drivers.findOne(query);

            let distance_in_radius =
              await this.commonService.calculate_radius_distance(
                pickup_lat,
                pick_up_long,
                driver_location?.latitude ? driver_location.latitude : 0,
                driver_location?.longitude ? driver_location.longitude : 0,
              );

            let distance_to_find_driver = 5;

            if (bookings_sec >= 120) {
              distance_to_find_driver = 8;
            }

            if (distance_in_radius <= distance_to_find_driver) {
              const totalRidesCompletedToday =
                await this.getTodayCompletedRides(
                  check_driver_radius.driver_id,
                );
              driversWithDistances.push({
                driver_id: check_driver_radius.driver_id,
                distance: distance_in_radius.toFixed(2),
                totalRidesCompletedToday: totalRidesCompletedToday,
              });
            }
          }

          driversWithDistances.sort(
            (a, b) => a.totalRidesCompletedToday - b.totalRidesCompletedToday,
          );

          same_vehicle_driver = driversWithDistances.map(
            (driver) => driver.driver_id,
          );

          const already_noti_send: any =
            await this.model.booking_notifications.findOne({
              booking_id: new mongoose.Types.ObjectId(booking_id),
            });

          let customer_detail = await this.model.customers.findOne({
            _id: customer,
          });

          for (const driverId of same_vehicle_driver) {
            const driverLocation = await this.model.drivers.findOne(
              {
                $and: [
                  { _id: driverId },
                  { _id: { $nin: already_noti_send?.driver_ids ?? null } },
                  { _id: { $nin: excludedDriverIds } },
                  {
                    phone: { $ne: customer_detail.phone },
                    email: { $ne: customer_detail.email },
                    status: status.Online,
                    ride_status: ride_status.free,
                    is_deleted: false,
                    is_approved: true,
                    currently_send_ride_request: false,
                    is_block: false,
                  },
                ],
              },
              {
                latitude: 1,
                longitude: 1,
                _id: 1,
                preferred_language: 1,
                preferred_currency: 1,
              }, // Projection: Include latitude, longitude, and _id fields
            );

            if (driverLocation) {
              return driverLocation;
            }
          }
          if (bookings_sec > TIME_LIMIT) {
            await this.model.booking.updateOne(
              { _id: booking_id },
              { booking_status: BookingStatus.Failed },
            );
            const activity_data: any = {
              action: BookingActivites.Fail,
              resource: 'Booking',
              description: 'Booking failed',
              booking_id: booking_id,
              payload: {
                failed_by: 'system',
              },
            };

            await this.activityService.logActivity(activity_data);

            const booking = await this.model.booking.findOne({
              _id: booking_id,
            });
            const fcm_token = await this.model.sessions.find({
              user_id: booking.customer_id,
            });
            await this.model.customers.updateOne(
              { _id: booking.customer_id },
              { current_booking: null },
            );
            let pushData;
            for (let fcmToken of fcm_token) {
              if (customer_detail.preferred_language === 'english') {
                pushData = {
                  title: 'No Available Drivers Nearby',
                  message:
                    "We’re sorry, but we couldn't find a driver at this moment. Please try again in a few minutes.",
                };
              } else {
                pushData = {
                  title: 'आसपास कोई उपलब्ध ड्राइवर नहीं',
                  message:
                    'हमें खेद है, लेकिन इस समय कोई ड्राइवर नहीं मिल सका। कृपया कुछ मिनटों बाद पुनः प्रयास करें।',
                };
              }
              let data_push = {
                booking: booking,
                type: 'driver_not_available',
                title: 'No Available Drivers Nearby',
                body: "We’re sorry, but we couldn't find a driver at this moment. Please try again in a few minutes.",
              };
              await this.commonService.send_notification(
                pushData,
                fcmToken.fcm_token,
                data_push,
              );
            }
            throw new HttpException(
              {
                error_code: 'DRIVER_NOT_AVAILABLE',
                error_description: 'Driver not available',
              },
              HttpStatus.BAD_REQUEST,
            );
          }
        } catch (error) {
          console.log('error', error);
          throw error;
        }
      }
    }
  }

  async getTodayCompletedRides(driverId: string): Promise<number> {
    const driver = await this.model.drivers.findById(driverId, { timeZone: 1 });

    const timezone = driver?.timeZone || 'UTC';

    const startOfDay = moment().tz(timezone).startOf('day').valueOf();
    const endOfDay = moment().tz(timezone).endOf('day').valueOf();

    const totalRides = await this.model.booking.countDocuments({
      driver_id: driverId,
      complete_delivery_at: { $gte: startOfDay, $lte: endOfDay },
      booking_status: 'completed',
    });

    return totalRides;
  }

  async getDriverRating(driverId: string): Promise<number> {
    const driver = await this.model.drivers.findById(driverId, { ratings: 1 });

    return Number(driver?.ratings || 0);
  }

  async calculate_booking_amount(
    base_fee,
    coupon_amount,
    surcharge_amount = 1,
    locationSurchargeMultiplier = 1,
    commission_percentage = 0,
    pricing,
    insurance_fees,
  ) {
    try {
      let commission_gst_amount;
      let payout_gst_amount;
      let coupan_discount_amount;
      let total_amount;
      let payout_amount;
      let commission_amount;
      let total_amount_with_tax = 0;
      let total_surcharge_amount;
      let base_fee_with_surcharge;
      let platform_commission = 0;
      const config = await this.model.appConfiguration.findOne().lean();
      const commission_tax_percentage =
        Number(config?.tax?.commission_tax_percentage) || 0;
      const payout_tax_percentage =
        Number(config?.tax?.payout_tax_percentage) || 0;
      const cityFees = Number(pricing?.city_fees) || 0;
      const infrastructureFees = Number(pricing?.infrastructure_fees) || 0;
      if (surcharge_amount > 1 || locationSurchargeMultiplier > 1) {
        base_fee_with_surcharge =
          base_fee * (surcharge_amount || 1) * locationSurchargeMultiplier;
        coupan_discount_amount = base_fee_with_surcharge - coupon_amount;
        commission_amount =
          base_fee_with_surcharge * (commission_percentage / 100);
        payout_amount = base_fee_with_surcharge - commission_amount;
        commission_gst_amount =
          commission_amount * (commission_tax_percentage / 100);
        payout_gst_amount = payout_amount * (payout_tax_percentage / 100);
        platform_commission = this.commonService.calculatePlatformCommission(
          coupan_discount_amount,
          {
            app_commission_value: pricing?.app_commission_value || 0,
            app_commission_unit: pricing?.app_commission_unit || 'percentage',
          },
        );
        coupan_discount_amount = coupan_discount_amount + platform_commission;
        total_amount_with_tax =
          coupan_discount_amount +
          commission_gst_amount +
          payout_gst_amount +
          Number(cityFees) +
          Number(infrastructureFees) +
          Number(insurance_fees);
        total_surcharge_amount = (base_fee_with_surcharge - base_fee).toFixed(
          2,
        );
      } else {
        commission_amount = base_fee * (commission_percentage / 100);
        payout_amount = base_fee - commission_amount;
        commission_gst_amount =
          commission_amount * (commission_tax_percentage / 100);
        payout_gst_amount = payout_amount * (payout_tax_percentage / 100);
        coupan_discount_amount = base_fee - coupon_amount;
        platform_commission = this.commonService.calculatePlatformCommission(
          coupan_discount_amount,
          {
            app_commission_value: pricing?.app_commission_value || 0,
            app_commission_unit: pricing?.app_commission_unit || 'percentage',
          },
        );
        coupan_discount_amount = coupan_discount_amount + platform_commission;
        total_amount = coupan_discount_amount;
        total_amount_with_tax =
          total_amount +
          commission_gst_amount +
          payout_gst_amount +
          Number(cityFees) +
          Number(infrastructureFees) +
          Number(insurance_fees);
      }

      let data = {
        commission_gst_amount: commission_gst_amount,
        payout_gst_amount: payout_gst_amount,
        coupan_discount_amount: coupan_discount_amount,
        total_amount: total_amount_with_tax,
        surcharge_amount: total_surcharge_amount,
        app_commission: platform_commission,
        app_commission_value: pricing?.app_commission_value || 0,
        app_commission_unit: pricing?.app_commission_unit || 'percentage',
      };
      return data;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async calculate_coupon_discount(
    coupon_id,
    base_fee,
    user_id,
    surcharge_amount,
    locationSurchargeMultiplier = 1,
  ) {
    try {
      let base_fee_with_surcharge;
      if (surcharge_amount > 1) {
        base_fee_with_surcharge = base_fee * surcharge_amount;
      } else {
        base_fee_with_surcharge = base_fee;
      }
      if (locationSurchargeMultiplier > 1) {
        base_fee_with_surcharge =
          base_fee_with_surcharge * locationSurchargeMultiplier;
      }
      const data: any = await this.model.coupons.findOne({ _id: coupon_id });
      if (data.type === CouponType.OneTime) {
        await this.model.coupons.updateOne(
          { _id: data._id },
          { $push: { used_by: user_id }, date_of_use: Date.now() },
        );
      }
      const percent_amount =
        (data.discount_percentage / 100) * base_fee_with_surcharge;
      if (percent_amount > data.maximum_discount_amount) {
        return data.maximum_discount_amount;
      } else {
        return percent_amount;
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async create_booking(
    body,
    calculation_data,
    coupon_amount,
    user_id,
    distance,
    base_fee,
    base_fee_discount,
    vehicle_pricing,
    dispatcher_id?,
    return_trip_charges = 0,
    insurance_fees = 0,
    airport_pickup_charges = 0,
    airport_drop_charges = 0,
    vehicle_type_group?: string,
  ) {
    try {
      let booking_id = await this.createBookingId();
      let stops = body.stops || [];
      let otp = await this.generateOtp();
      const night_stay_charges = body?.night_stay
        ? Number(vehicle_pricing?.night_charges) || 0
        : 0;
      const base_fare =
        Number(base_fee) -
        Number(return_trip_charges) -
        night_stay_charges -
        Number(airport_pickup_charges) -
        Number(airport_drop_charges);
      const config = await this.model.appConfiguration.findOne().lean();
      const isBroadcast =
        config?.job_asign_algorithm === JobAssignmentAlgorithm.Broadcast;
      let create_data: any = {
        request_type: body.request_type,
        sender_name: body.sender_name,
        sender_country_code: body.sender_country_code,
        sender_number: body.sender_number,
        receiver_name: body.receiver_name,
        receiver_country_code: body.receiver_country_code,
        receiver_number: body.receiver_number,
        parcel_details: body.parcel_details,
        booking_id: booking_id,
        pickup_address: body.pickup_address,
        pickup_lat: body.pick_up_lat,
        pickup_long: body.pick_up_long,
        drop_address: body.drop_address,
        drop_lat: body.drop_lat,
        drop_long: body.drop_long,
        stops: stops,
        vehicle_id: body.vehicle_id ? body.vehicle_id : null,
        vehicle_type_group: vehicle_type_group ? vehicle_type_group : null,
        vehicle_name: body.vehicle_name,
        payment_method: body.payment_method,
        coupon_id: body.coupon_id,
        base_fee: Number(base_fare.toFixed(2)),
        commission_gst_amount:
          calculation_data?.commission_gst_amount?.toFixed(2),
        payout_gst_amount: calculation_data?.payout_gst_amount?.toFixed(2),
        gst:
          parseFloat(calculation_data?.commission_gst_amount?.toFixed(2)) +
          parseFloat(calculation_data?.payout_gst_amount?.toFixed(2)),
        coupon_discount: coupon_amount?.toFixed(2),
        total_amount: calculation_data?.total_amount?.toFixed(2),
        distance_in_km: distance,
        schedule_date: body.scheduled_date,
        booking_type: body.booking_type,
        filter: body.filter,
        base_fee_with_discount: base_fee_discount,
        surcharge_amount: calculation_data?.surcharge_amount
          ? Number(calculation_data?.surcharge_amount)
          : 0,
        waiting_charge_per_min: vehicle_pricing.stop_charges,
        hourly_rate: vehicle_pricing.hourly_rate,
        hourly_km_rate: vehicle_pricing?.hourly_km_rate,
        hourly_max_km: vehicle_pricing?.hourly_max_km,
        kms_limit:
          body?.request_type === 'hourly'
            ? Number(vehicle_pricing?.hourly_max_km) * Number(body?.total_hours)
            : 0,
        ride_otp: otp,
        created_at: Date.now(),
        dispatcher_id,
        payment_method_id: body.payment_method_id,
        return_trip: body?.return_trip ? body?.return_trip : false,
        night_stay: body?.night_stay ? body?.night_stay : false,
        night_stay_charges: Number(night_stay_charges),
        return_trip_charges: Number(return_trip_charges),
        gender_prefrence: body?.gender_prefrence,
        total_rental_hours:
          body?.request_type === 'hourly' ? body?.total_hours : 0,
        total_hours: 0,
        app_commission: calculation_data?.app_commission,
        app_commission_value: calculation_data?.app_commission_value,
        app_commission_unit: calculation_data?.app_commission_unit,
        infrastructure_fees: vehicle_pricing?.infrastructure_fees || 0,
        insurance_fees: insurance_fees || 0,
        insurance_fees_multiplier: vehicle_pricing?.insurance_fees || 0,
        city_fees: vehicle_pricing?.city_fees || 0,
        intercity_commision_percentage:
          vehicle_pricing?.intercity_commision_percentage || 0,
        commission_percentage: vehicle_pricing?.commission_percentage || 0,
        airport_pickup_charges,




        airport_drop_charges,
        is_request_type_broadcast: isBroadcast,
        // new fields to be added here
        // basic_trip_amount: Number(base_fare.toFixed(2)) + Number(calculation_data?.surcharge_amount ? Number(calculation_data?.surcharge_amount) : 0?.toFixed(2)) + Number(vehicle_pricing?.infrastructure_fees) + Number(calculation_data?.app_commission),
        // gst_for_driver: (Number(config.tax.payout_tax_percentage) * Number(base_fare.toFixed(2)) + Number(calculation_data?.surcharge_amount ? Number(calculation_data?.surcharge_amount) : 0?.toFixed(2))) / 100,
        // gst_for_app: (Number(config.tax.commission_tax_percentage) * Number(calculation_data?.app_commission) + Number(vehicle_pricing?.infrastructure_fees)) / 100,
        // total_trip_price_to_be_paid_by_customer: Number(base_fare.toFixed(2)) + Number(calculation_data?.surcharge_amount ? Number(calculation_data?.surcharge_amount) : 0?.toFixed(2)) + Number(vehicle_pricing?.infrastructure_fees) + Number(calculation_data?.app_commission) +
        //   insurance_fees +
        //   Number(vehicle_pricing?.city_fees || 0) || 0 +
        //   airport_pickup_charges +
        //   (Number(config.tax.payout_tax_percentage) * Number(base_fare.toFixed(2)) + Number(calculation_data?.surcharge_amount ? Number(calculation_data?.surcharge_amount) : 0?.toFixed(2))) / 100 +
        //   (Number(config.tax.commission_tax_percentage) * Number(calculation_data?.app_commission) + Number(vehicle_pricing?.infrastructure_fees)) / 100
      };
      if (body.requested_by !== RequestedBy.Driver) {
        create_data.customer_id = user_id;
      }
      const data = await this.model.booking.create(create_data);

      return data;
    } catch (error) {
      throw error;
    }
  }

  async generateOtp() {
    try {
      return Math.floor(1000 + Math.random() * 9000);
    } catch (error) {
      throw error;
    }
  }

  createBookingId(): string {
    // Generate a unique UUID
    const uniqueId = uuidv4();

    // Extract the numeric part from the UUID and limit it to 7 digits
    const numericPart = parseInt(uniqueId.replace(/\D/g, ''), 10);
    const sevenDigitNumber = ('0000000' + (numericPart % 10000000)).slice(-7);

    // Concatenate the prefix "ct" with the unique UUID
    const customUniqueId = `CB${sevenDigitNumber}`;

    return customUniqueId;
  }

  async send_ride_request_to_drivers(data, customer) {
    return new Promise(async (resolve, reject) => {
      try {
        const config = await this.model.appConfiguration.findOne({});
        const algorithm = config?.job_asign_algorithm;
        if (algorithm === JobAssignmentAlgorithm.Broadcast) {
          const activity_data: any = {
            action: 'broadcast',
            booking_id: data._id,
            resource: 'Booking',
            description: 'Booking broadcast started to available drivers.',
          };

          await this.activityService.logActivity(activity_data);
        }
        while (true) {
          let booking;
          const driverId: any = await this.find_drivers_for_request(
            data.pickup_lat,
            data.pickup_long,
            data.vehicle_id,
            data._id,
            data.filter,
            data.created_at,
            customer,
            data?.gender_prefrence,
            algorithm,
            data?.request_type
          );

          Logger.log('Sent push to driverId------->', driverId);

          booking = await this.find_booking_with_id(data._id);

          const bookingObj = {
            _id: booking._id,
            booking_for: booking.booking_for,
            customer_id: booking.customer_id,
            company_client_id: booking.company_client_id,
            company_id: booking.company_id,
            agent_id: booking.agent_id,
            agent_customer_id: booking.agent_customer_id,
            payment_method: booking.payment_method,

            pickup_address: booking.pickup_address,
            pickup_lat: booking.pickup_lat,
            pickup_long: booking.pickup_long,

            drop_address: booking.drop_address,
            drop_lat: booking.drop_lat,
            drop_long: booking.drop_long,

            request_type: booking.request_type,
            total_rental_hours: booking.total_rental_hours,
            schedule_date: booking.schedule_date,

            distance_in_km: booking.distance_in_km,
            night_charges: booking.night_stay_charges,
            return_trip_charges: booking.return_trip_charges,

            total_amount: booking.total_amount,
            base_fee_with_discount: booking.base_fee_with_discount,
            base_fee: booking.base_fee,

            is_ride_started: booking.is_ride_started,
            you_earn: booking.you_earn,
            is_ac_non_ac: booking.is_ac,
          };

          let key_1 = 'send_booking_req_title';
          let key_2 = 'send_booking_req_description';

          const send_booking_req_title = await this.commonService.localization(
            driverId?.preferred_language ?? 'english',
            key_1,
          );
          const send_booking_req_description =
            await this.commonService.localization(
              driverId.preferred_language,
              key_2,
            );

          if (
            algorithm === JobAssignmentAlgorithm.LeastServed ||
            algorithm === JobAssignmentAlgorithm.RoundRobin
          ) {
            const find_driver_fcm_token = await this.model.sessions.findOne(
              { user_id: driverId._id, scope: 'driver' },
              { fcm_token: 1, device_type: 1 },
            );

            if (find_driver_fcm_token) {
              let pushData = {
                title: send_booking_req_title[driverId.preferred_language],
                message:
                  send_booking_req_description[driverId.preferred_language],
              };
              let data_push = {
                booking: bookingObj,
                type: 'booking_request',
                generated_at: Date.now(),
                title: send_booking_req_title[driverId.preferred_language],
                body: send_booking_req_description[driverId.preferred_language],
              };
              await this.commonService.send_notification(
                pushData,
                find_driver_fcm_token.fcm_token,
                data_push,
                find_driver_fcm_token?.device_type,
              );
              await this.model.drivers.updateOne(
                { _id: driverId._id },
                {
                  currently_send_ride_request: true,
                  currently_send_ride_request_id: booking._id,
                  currently_send_ride_request_generate_at: Date.now(),
                },
              );

              let existingNotification =
                await this.model.booking_notifications.findOne({
                  booking_id: data._id,
                });
              if (existingNotification) {
                existingNotification.driver_ids.push(driverId._id);
                await existingNotification.save(); // Save the updated document
              } else {
                const newNotification =
                  await this.model.booking_notifications.create({
                    booking_id: data._id,
                    driver_ids: [driverId._id],
                  });
              }
              const activity_data: any = {
                driverId: driverId._id,
                action: BookingActivites.RequestSent,
                booking_id: data._id,
                resource: 'Booking',
                description: 'Booking Request Sent',
              };
              await this.activityService.logActivity(activity_data);
              let driverAcceptedOrDeclined = false;
              for (let i = 0; i <= 29; i++) {
                // Check the driver's response
                await new Promise((resolve) => setTimeout(resolve, 1000));

                const response = await this.model.declined_bookings.findOne({
                  driver_id: driverId._id,
                  booking_id: data._id,
                });

                const booking = await this.model.booking.findOne({
                  _id: data._id,
                });
                if (booking.booking_status === BookingStatus.Cancelled) {
                  resolve('accepted');
                  return { message: 'You cancel the request' };
                }
                if (response) {
                  if (response.status === 'accepted') {
                    await this.model.drivers.updateOne(
                      { _id: driverId._id },
                      {
                        currently_send_ride_request: false,
                        currently_send_ride_request_id: null,
                        currently_send_ride_request_generate_at: null,
                      },
                    );
                    resolve('accepted');
                    return { message: 'Your request is accepted ' };
                  } else if (response.status === 'decline') {
                    await this.model.drivers.updateOne(
                      { _id: driverId._id },
                      {
                        currently_send_ride_request: false,
                        currently_send_ride_request_id: null,
                        currently_send_ride_request_generate_at: null,
                      },
                    );
                    driverAcceptedOrDeclined = true;
                    break;
                  }
                }
              }
              if (!driverAcceptedOrDeclined) {
                await this.model.drivers.updateOne(
                  { _id: driverId._id },
                  {
                    currently_send_ride_request: false,
                    currently_send_ride_request_id: null,
                    currently_send_ride_request_generate_at: null,
                  },
                );
              }
            } else {
              let existingNotification =
                await this.model.booking_notifications.findOne({
                  booking_id: data._id,
                });
              if (existingNotification) {
                existingNotification.driver_ids.push(driverId._id);
                await existingNotification.save(); // Save the updated document
              } else {
                const newNotification =
                  await this.model.booking_notifications.create({
                    booking_id: data._id,
                    driver_ids: [driverId._id],
                  });
              }
            }
          } else {
            const driverIds = driverId;
            for (const driverId of driverIds) {
              const find_driver_fcm_token = await this.model.sessions.findOne(
                { user_id: driverId._id, scope: 'driver' },
                { fcm_token: 1, device_type: 1 },
              );

              if (find_driver_fcm_token) {
                let pushData = {
                  title: send_booking_req_title[driverId.preferred_language],
                  message:
                    send_booking_req_description[driverId.preferred_language],
                  type: 'booking_request',
                  req_type: 'broadcast',
                };
                let data_push = {
                  booking: bookingObj,
                  type: 'booking_request',
                  req_type: 'broadcast',
                  generated_at: Date.now(),
                  title: send_booking_req_title[driverId.preferred_language],
                  body: send_booking_req_description[
                    driverId.preferred_language
                  ],
                };
                await this.commonService.send_notification(
                  pushData,
                  find_driver_fcm_token.fcm_token,
                  data_push,
                  find_driver_fcm_token?.device_type,
                );

                await this.model.drivers.updateOne(
                  { _id: driverId._id },
                  {
                    currently_send_ride_request: true,
                    currently_send_ride_request_id: booking._id,
                    currently_send_ride_request_generate_at: Date.now(),
                  },
                );

                let existingNotification =
                  await this.model.booking_notifications.findOne({
                    booking_id: data._id,
                  });

                if (existingNotification) {
                  existingNotification.driver_ids.push(driverId._id);
                  await existingNotification.save(); // Save the updated document
                } else {
                  const newNotification =
                    await this.model.booking_notifications.create({
                      booking_id: data._id,
                      driver_ids: [driverId._id],
                    });
                }

                const activity_data: any = {
                  driverId: driverId._id,
                  action: BookingActivites.RequestSent,
                  booking_id: data._id,
                  resource: 'Booking',
                  description: 'Booking Request Sent',
                };

                await this.activityService.logActivity(activity_data);
              } else {
                let existingNotification =
                  await this.model.booking_notifications.findOne({
                    booking_id: data._id,
                  });
                if (existingNotification) {
                  existingNotification.driver_ids.push(driverId._id);
                  await existingNotification.save(); // Save the updated document
                } else {
                  const newNotification =
                    await this.model.booking_notifications.create({
                      booking_id: data._id,
                      driver_ids: [driverId._id],
                    });
                }
              }
            }
          }
        }
      } catch (error) {
        console.log('error', error);
        reject(error);
      }
    });
  }

  async rebroadcastBooking(data, customer) {
    try {
      let booking;

      const activity_data: any = {
        action: 'broadcast',
        booking_id: data._id,
        resource: 'Booking',
        description: 'Booking rebroadcast started to available drivers.',
      };

      await this.activityService.logActivity(activity_data);

      const driverId: any = await this.find_drivers_for_rebroadcast(
        data.pickup_lat,
        data.pickup_long,
        data.vehicle_id,
        data._id,
        data.filter,
        data.created_at,
        customer,
        data?.gender_prefrence,
        JobAssignmentAlgorithm.Broadcast,
        data.requested_by
      );

      Logger.log('Sent push to driverId------->', driverId);

      booking = await this.find_booking_with_id(data._id);

      const bookingObj = {
        _id: booking._id,
        customer_id: booking.customer_id,
        agent_customer_id: booking.agent_customer_id,
        agent_id: booking.agent_id,

        agent_commission: booking.agent_commission,
        payment_method: booking.payment_method,

        pickup_address: booking.pickup_address,
        pickup_lat: booking.pickup_lat,
        pickup_long: booking.pickup_long,

        drop_address: booking.drop_address,
        drop_lat: booking.drop_lat,
        drop_long: booking.drop_long,

        request_type: booking.request_type,
        total_rental_hours: booking.total_rental_hours,
        schedule_date: booking.schedule_date,

        distance_in_km: booking.distance_in_km,
        night_charges: booking.night_stay_charges,
        return_trip_charges: booking.return_trip_charges,

        total_amount: booking.total_amount,
        base_fee_with_discount: booking.base_fee_with_discount,
        base_fee: booking.base_fee,

        is_ride_started: booking.is_ride_started,
      };

      let key_1 = 'send_booking_req_title';
      let key_2 = 'send_booking_req_description';

      const send_booking_req_title = await this.commonService.localization(
        driverId?.preferred_language ?? 'english',
        key_1,
      );
      const send_booking_req_description =
        await this.commonService.localization(
          driverId.preferred_language,
          key_2,
        );
      const driverIds = driverId;
      for (const driverId of driverIds) {
        const find_driver_fcm_token = await this.model.sessions.findOne(
          { user_id: driverId._id, scope: 'driver' },
          { fcm_token: 1, device_type: 1 },
        );

        if (find_driver_fcm_token) {
          let pushData = {
            title: send_booking_req_title[driverId.preferred_language],
            message: send_booking_req_description[driverId.preferred_language],
            type: 'booking_request',
            req_type: 'broadcast',
          };
          let data_push = {
            booking: bookingObj,
            type: 'booking_request',
            req_type: 'broadcast',
            generated_at: Date.now(),
            title: send_booking_req_title[driverId.preferred_language],
            body: send_booking_req_description[driverId.preferred_language],
          };
          await this.commonService.send_notification(
            pushData,
            find_driver_fcm_token.fcm_token,
            data_push,
            find_driver_fcm_token?.device_type,
          );

          await this.model.drivers.updateOne(
            { _id: driverId._id },
            {
              currently_send_ride_request: true,
              currently_send_ride_request_id: booking._id,
              currently_send_ride_request_generate_at: Date.now(),
            },
          );

          let existingNotification =
            await this.model.booking_notifications.findOne({
              booking_id: data._id,
            });

          if (existingNotification) {
            existingNotification.driver_ids.push(driverId._id);
            await existingNotification.save();
          } else {
            const newNotification =
              await this.model.booking_notifications.create({
                booking_id: data._id,
                driver_ids: [driverId._id],
              });
          }

          const activity_data: any = {
            driverId: driverId._id,
            action: BookingActivites.RequestSent,
            booking_id: data._id,
            resource: 'Booking',
            description: 'Booking Request Sent',
          };

          await this.activityService.logActivity(activity_data);
        } else {
          let existingNotification =
            await this.model.booking_notifications.findOne({
              booking_id: data._id,
            });
          if (existingNotification) {
            existingNotification.driver_ids.push(driverId._id);
            await existingNotification.save();
          } else {
            const newNotification =
              await this.model.booking_notifications.create({
                booking_id: data._id,
                driver_ids: [driverId._id],
              });
          }
        }
      }
    } catch (error) {
      console.log('error', error);
    }
  }

  async roundRobin(data, customer) {
    try {
      return new Promise(async (resolve, reject) => {
        try {
          while (true) {
            let booking;
            const driverId: any = await this.find_drivers_for_round_robin(
              data.pickup_lat,
              data.pickup_long,
              data.vehicle_id,
              data._id,
              data.filter,
              data.created_at,
              customer,
              data?.gender_prefrence,
            );

            Logger.log('Sent push to driverId------->', driverId);

            if (driverId.preferred_currency === 'USD') {
              booking = await this.find_booking_with_id(data._id);
            } else {
              let booking_data = await this.find_booking_with_id(data._id);
              let convertcurrencydata = {
                base_fee: booking_data.base_fee,
                coupon_discount: booking_data.coupon_discount,
                gst: booking_data.gst,
                total_amount: booking_data.total_amount,
                waiting_charge: booking_data.stop_charges,
              };

              const response = await this.convert_currency(
                driverId.preferred_currency,
                convertcurrencydata,
              );

              booking = {
                ...booking_data._doc,
                base_fee: response.convertedBaseFee,
                total_amount: response.convertedTotalAmount,
                gst: response.convertedGstAmount,
                coupon_discount: response.convertedCouponAmount,
                stop_charges: response.convertedStopCharges,
              };
            }
            let key_1 = 'send_booking_req_title';
            let key_2 = 'send_booking_req_description';

            const send_booking_req_title =
              await this.commonService.localization(
                driverId?.preferred_language ?? 'english',
                key_1,
              );
            const send_booking_req_description =
              await this.commonService.localization(
                driverId.preferred_language,
                key_2,
              );

            const find_driver_fcm_token = await this.model.sessions.findOne(
              { user_id: driverId._id, scope: 'driver' },
              { fcm_token: 1, device_type: 1 },
            );

            if (find_driver_fcm_token) {
              let pushData = {
                title: send_booking_req_title[driverId.preferred_language],
                message:
                  send_booking_req_description[driverId.preferred_language],
              };
              let data_push = {
                booking: booking,
                type: 'booking_request',
                generated_at: Date.now(),
                title: send_booking_req_title[driverId.preferred_language],
                body: send_booking_req_description[driverId.preferred_language],
              };
              await this.commonService.send_notification(
                pushData,
                find_driver_fcm_token.fcm_token,
                data_push,
                find_driver_fcm_token?.device_type,
              );
              await this.model.drivers.updateOne(
                { _id: driverId._id },
                {
                  currently_send_ride_request: true,
                  currently_send_ride_request_id: booking._id,
                  currently_send_ride_request_generate_at: Date.now(),
                },
              );

              let existingNotification =
                await this.model.booking_notifications.findOne({
                  booking_id: data._id,
                });
              if (existingNotification) {
                existingNotification.driver_ids.push(driverId._id);
                await existingNotification.save(); // Save the updated document
              } else {
                const newNotification =
                  await this.model.booking_notifications.create({
                    booking_id: data._id,
                    driver_ids: [driverId._id],
                  });
              }
              const activity_data: any = {
                driverId: driverId._id,
                action: BookingActivites.RequestSent,
                booking_id: data._id,
                resource: 'Booking',
                description: 'Booking Request Sent',
              };
              await this.activityService.logActivity(activity_data);
              let driverAcceptedOrDeclined = false;
              for (let i = 0; i <= 29; i++) {
                // Check the driver's response
                await new Promise((resolve) => setTimeout(resolve, 1000));

                const response = await this.model.declined_bookings.findOne({
                  driver_id: driverId._id,
                  booking_id: data._id,
                });

                const booking = await this.model.booking.findOne({
                  _id: data._id,
                });
                if (booking.booking_status === BookingStatus.Cancelled) {
                  resolve('accepted');
                  return { message: 'You cancel the request' };
                }
                if (response) {
                  if (response.status === 'accepted') {
                    await this.model.drivers.updateOne(
                      { _id: driverId._id },
                      {
                        currently_send_ride_request: false,
                        currently_send_ride_request_id: null,
                        currently_send_ride_request_generate_at: null,
                      },
                    );
                    resolve('accepted');
                    return { message: 'Your request is accepted ' };
                  } else if (response.status === 'decline') {
                    await this.model.drivers.updateOne(
                      { _id: driverId._id },
                      {
                        currently_send_ride_request: false,
                        currently_send_ride_request_id: null,
                        currently_send_ride_request_generate_at: null,
                      },
                    );
                    driverAcceptedOrDeclined = true;
                    break;
                  }
                }
              }
              if (!driverAcceptedOrDeclined) {
                // const activity_data: any = {
                //   userId: driverId._id,
                //   action: BookingActivites.Decline,
                //   booking_id: data._id,
                //   resource: 'Booking',
                //   description: 'Booking Declined'
                // };
                // await this.activityService.logActivity(activity_data);
                await this.model.drivers.updateOne(
                  { _id: driverId._id },
                  {
                    currently_send_ride_request: false,
                    currently_send_ride_request_id: null,
                    currently_send_ride_request_generate_at: null,
                  },
                );
              }
            } else {
              let existingNotification =
                await this.model.booking_notifications.findOne({
                  booking_id: data._id,
                });
              if (existingNotification) {
                existingNotification.driver_ids.push(driverId._id);
                await existingNotification.save(); // Save the updated document
              } else {
                const newNotification =
                  await this.model.booking_notifications.create({
                    booking_id: data._id,
                    driver_ids: [driverId._id],
                  });
              }
            }
          }
        } catch (error) {
          console.log('error', error);
          reject(error);
        }
      });
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async leastServed(data, customer) {
    try {
      return new Promise(async (resolve, reject) => {
        try {
          while (true) {
            let booking;
            const driverId: any = await this.find_drivers_for_least_served(
              data.pickup_lat,
              data.pickup_long,
              data.vehicle_id,
              data._id,
              data.filter,
              data.created_at,
              customer,
              data?.gender_prefrence,
            );

            Logger.log('Sent push to driverId------->', driverId);

            if (driverId.preferred_currency === 'USD') {
              booking = await this.find_booking_with_id(data._id);
            } else {
              let booking_data = await this.find_booking_with_id(data._id);
              let convertcurrencydata = {
                base_fee: booking_data.base_fee,
                coupon_discount: booking_data.coupon_discount,
                gst: booking_data.gst,
                total_amount: booking_data.total_amount,
                waiting_charge: booking_data.stop_charges,
              };

              const response = await this.convert_currency(
                driverId.preferred_currency,
                convertcurrencydata,
              );

              booking = {
                ...booking_data._doc,
                base_fee: response.convertedBaseFee,
                total_amount: response.convertedTotalAmount,
                gst: response.convertedGstAmount,
                coupon_discount: response.convertedCouponAmount,
                stop_charges: response.convertedStopCharges,
              };
            }
            let key_1 = 'send_booking_req_title';
            let key_2 = 'send_booking_req_description';

            const send_booking_req_title =
              await this.commonService.localization(
                driverId?.preferred_language ?? 'english',
                key_1,
              );
            const send_booking_req_description =
              await this.commonService.localization(
                driverId.preferred_language,
                key_2,
              );

            const find_driver_fcm_token = await this.model.sessions.findOne(
              { user_id: driverId._id, scope: 'driver' },
              { fcm_token: 1, device_type: 1 },
            );

            if (find_driver_fcm_token) {
              let pushData = {
                title: send_booking_req_title[driverId.preferred_language],
                message:
                  send_booking_req_description[driverId.preferred_language],
              };
              let data_push = {
                booking: booking,
                type: 'booking_request',
                generated_at: Date.now(),
                title: send_booking_req_title[driverId.preferred_language],
                body: send_booking_req_description[driverId.preferred_language],
              };
              await this.commonService.send_notification(
                pushData,
                find_driver_fcm_token.fcm_token,
                data_push,
                find_driver_fcm_token?.device_type,
              );
              await this.model.drivers.updateOne(
                { _id: driverId._id },
                {
                  currently_send_ride_request: true,
                  currently_send_ride_request_id: booking._id,
                  currently_send_ride_request_generate_at: Date.now(),
                },
              );

              let existingNotification =
                await this.model.booking_notifications.findOne({
                  booking_id: data._id,
                });
              if (existingNotification) {
                existingNotification.driver_ids.push(driverId._id);
                await existingNotification.save(); // Save the updated document
              } else {
                const newNotification =
                  await this.model.booking_notifications.create({
                    booking_id: data._id,
                    driver_ids: [driverId._id],
                  });
              }
              const activity_data: any = {
                driverId: driverId._id,
                action: BookingActivites.RequestSent,
                booking_id: data._id,
                resource: 'Booking',
                description: 'Booking Request Sent',
              };
              await this.activityService.logActivity(activity_data);
              let driverAcceptedOrDeclined = false;
              for (let i = 0; i <= 29; i++) {
                // Check the driver's response
                await new Promise((resolve) => setTimeout(resolve, 1000));

                const response = await this.model.declined_bookings.findOne({
                  driver_id: driverId._id,
                  booking_id: data._id,
                });

                const booking = await this.model.booking.findOne({
                  _id: data._id,
                });
                if (booking.booking_status === BookingStatus.Cancelled) {
                  resolve('accepted');
                  return { message: 'You cancel the request' };
                }
                if (response) {
                  if (response.status === 'accepted') {
                    await this.model.drivers.updateOne(
                      { _id: driverId._id },
                      {
                        currently_send_ride_request: false,
                        currently_send_ride_request_id: null,
                        currently_send_ride_request_generate_at: null,
                      },
                    );
                    resolve('accepted');
                    return { message: 'Your request is accepted ' };
                  } else if (response.status === 'decline') {
                    await this.model.drivers.updateOne(
                      { _id: driverId._id },
                      {
                        currently_send_ride_request: false,
                        currently_send_ride_request_id: null,
                        currently_send_ride_request_generate_at: null,
                      },
                    );
                    driverAcceptedOrDeclined = true;
                    break;
                  }
                }
              }
              if (!driverAcceptedOrDeclined) {
                // const activity_data: any = {
                //   userId: driverId._id,
                //   action: BookingActivites.Decline,
                //   booking_id: data._id,
                //   resource: 'Booking',
                //   description: 'Booking Declined'
                // };
                // await this.activityService.logActivity(activity_data);
                await this.model.drivers.updateOne(
                  { _id: driverId._id },
                  {
                    currently_send_ride_request: false,
                    currently_send_ride_request_id: null,
                    currently_send_ride_request_generate_at: null,
                  },
                );
              }
            } else {
              let existingNotification =
                await this.model.booking_notifications.findOne({
                  booking_id: data._id,
                });
              if (existingNotification) {
                existingNotification.driver_ids.push(driverId._id);
                await existingNotification.save(); // Save the updated document
              } else {
                const newNotification =
                  await this.model.booking_notifications.create({
                    booking_id: data._id,
                    driver_ids: [driverId._id],
                  });
              }
            }
          }
        } catch (error) {
          console.log('error', error);
          reject(error);
        }
      });
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async find_booking_with_id(id) {
    try {
      const booking: any = await this.model.booking
        .findOne({ _id: id })
        .populate([
          { path: 'customer_id' },
          { path: 'driver_id' },
          { path: 'vehicle_id' },
          { path: 'vehicleDetail_id' },
          { path: 'agent_id' },
          { path: 'agent_customer_id' },
          { path: 'company_id' },
          { path: 'company_client_id' },
          { path: 'agent_customer_id' },
        ]);

      return booking;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async findBookingWithSocket(id, payload) {
    try {
      let user;
      let booking;
      if (payload.scope === 'customer') {
        user = await this.model.customers.findOne({ _id: payload.user_id });
      } else {
        user = await this.model.drivers.findOne({ _id: payload.user_id });
      }

      if (user.preferred_currency === 'USD') {
        booking = await this.model.booking
          .findOne({ _id: id })
          .populate([
            { path: 'customer_id' },
            { path: 'driver_id' },
            { path: 'vehicle_id' },
            { path: 'vehicleDetail_id' },
          ]);
      } else {
        let booking_data: any = await this.model.booking
          .findOne({ _id: id })
          .populate([
            { path: 'customer_id' },
            { path: 'driver_id' },
            { path: 'vehicle_id' },
            { path: 'vehicleDetail_id' },
          ]);

        let convertcurrencydata = {
          base_fee: booking_data.base_fee,
          base_fee_with_discount: booking_data.base_fee_with_discount || 0,
          toll_charge: booking_data.toll_price,

          coupon_discount: booking_data.coupon_discount,
          gst: booking_data.gst,
          total_amount: booking_data.total_amount,
          waiting_charge: booking_data.stop_charges,
          tip: booking_data.tip_driver,
        };

        const response = await this.convert_currency_get_booking(
          user.preferred_currency,
          convertcurrencydata,
        );

        booking = {
          ...booking_data._doc,
          base_fee: response.convertedBaseFee,
          total_amount: response.convertedTotalAmount,
          gst: response.convertedGstAmount,
          coupon_discount: response.convertedCouponAmount,
          stop_charges: response.convertedStopCharges,
          base_fee_with_discount: response.convertedBaseFeeWithDiscount,
          toll_price: response.convertedTollCharge,
          tip_driver: response.convertedTipAmount,
        };
      }
      return booking;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async findBookingWithSocketForDriver(id) {
    try {
      let booking;

      let booking_data: any = await this.model.booking
        .findOne({ _id: id })
        .populate([
          { path: 'customer_id' },
          { path: 'driver_id' },
          { path: 'vehicle_id' },
          { path: 'vehicleDetail_id' },
        ]);

      let user = await this.model.drivers.findOne({
        _id: booking_data.driver_id._id,
      });
      if (user.preferred_currency === 'USD') {
        booking = await this.model.booking
          .findOne({ _id: id })
          .populate([
            { path: 'customer_id' },
            { path: 'driver_id' },
            { path: 'vehicle_id' },
            { path: 'vehicleDetail_id' },
          ]);
      } else {
        let convertcurrencydata = {
          base_fee: booking_data.base_fee,
          base_fee_with_discount: booking_data.base_fee_with_discount,
          toll_charge: booking_data.toll_price,

          coupon_discount: booking_data.coupon_discount,
          gst: booking_data.gst,
          total_amount: booking_data.total_amount,
          waiting_charge: booking_data.stop_charges,
          tip: booking_data.tip_driver,
        };

        const response = await this.convert_currency_get_booking(
          user.preferred_currency,
          convertcurrencydata,
        );

        booking = {
          ...booking_data._doc,
          base_fee: response.convertedBaseFee,
          total_amount: response.convertedTotalAmount,
          gst: response.convertedGstAmount,
          coupon_discount: response.convertedCouponAmount,
          stop_charges: response.convertedStopCharges,
          base_fee_with_discount: response.convertedBaseFeeWithDiscount,
          toll_price: response.convertedTollCharge,
          tip_driver: response.convertedTipAmount,
        };
      }

      return booking;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async update_booking_with_id(id, data) {
    try {
      await this.model.booking.updateOne({ _id: id }, data);
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async update_driver_status(id, data) {
    try {
      await this.model.drivers.updateOne(
        { _id: new mongoose.Types.ObjectId(id) },
        data,
      );
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async fetch_fcm_token(customer_id) {
    try {
      const data = await this.model.sessions.find(
        { user_id: new mongoose.Types.ObjectId(customer_id) },
        { fcm_token: 1 },
      );
      return data;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  // async scheduled_Booking_noti() {
  //   try {
  //     const scheduled_bookings = await this.model.booking.find({
  //       booking_status: null,
  //       schedule_date: { $ne: null },
  //       booking_type: BookingType.Schedule,
  //     });

  //     const dispatcher_bookings = await this.model.booking.find({
  //       booking_status: BookingStatus.Accept,
  //       schedule_date: { $ne: null },
  //       // dispatcher_id: { $ne: null },
  //       booking_type: BookingType.Schedule,
  //     });

  //     const currentTime: any = new Date();
  //     for (const booking of scheduled_bookings) {
  //       const timeDifference: any = (
  //         (booking.schedule_date - currentTime) /
  //         1000 /
  //         60
  //       ).toFixed(2); // difference in minutes

  //       if (timeDifference <= 10) {
  //         this.send_push_to_nearest_drivers(booking, booking.customer_id);
  //         let data = {
  //           booking_type: BookingType.Current,
  //         };
  //         await this.update_booking_with_id(booking._id, data);
  //         await this.model.customers.updateOne(
  //           { _id: booking.customer_id },
  //           { current_booking: booking._id },
  //         );
  //       }
  //     }

  //     for (const dispatchBookings of dispatcher_bookings) {
  //       const timeDifference: any = (
  //         (dispatchBookings.schedule_date - currentTime) /
  //         1000 /
  //         60
  //       ).toFixed(2); // difference in minutes
  //       if (
  //         timeDifference <= 15 &&
  //         dispatchBookings.sent_dispatch_noti === false
  //       ) {
  //         await this.model.booking.updateOne(
  //           { _id: dispatchBookings._id },
  //           { sent_dispatch_noti: true },
  //         );
  //         let driver = await this.model.drivers.findOne({
  //           _id: dispatchBookings.driver_id,
  //         });
  //         let fcm_token = await this.model.sessions.find({
  //           user_id: dispatchBookings.driver_id,
  //         });
  //         let cust_fcm_token = await this.model.sessions.find({
  //           user_id: dispatchBookings.customer_id,
  //         });

  //         if (driver.ride_status === ride_status.free) {
  //           await this.model.drivers.updateOne(
  //             { _id: dispatchBookings.driver_id },
  //             {
  //               current_booking: dispatchBookings._id,
  //               ride_status: ride_status.busy,
  //             },
  //           );
  //           await this.model.customers.updateOne(
  //             { _id: dispatchBookings.customer_id },
  //             { current_booking: dispatchBookings._id },
  //           );
  //           for (const fcmToken of cust_fcm_token) {
  //             let pushDataForCust = {
  //               title: 'Time to Start Your Ride!',
  //               message:
  //                 'Your ride is scheduled to start in 15 minutes. Please prepare to begin the trip.',
  //             };
  //             let data_pushForCust = {
  //               type: 'dispatcher_request',
  //               booking: dispatchBookings,
  //               title: 'Time to Start Your Ride!',
  //               body:
  //                 'Your ride is scheduled to start in 15 minutes. Please prepare to begin the trip.',
  //             };
  //             await this.commonService.send_notification(
  //               pushDataForCust,
  //               fcmToken.fcm_token,
  //               data_pushForCust,
  //             );
  //           }
  //           for (const fcmToken of fcm_token) {
  //             let pushData = {
  //               title: 'Your Ride is Starting Soon!',
  //               message:
  //                 'Your driver will begin the trip in 15 minutes. Please be ready at the pickup location.',
  //             };
  //             let data_push = {
  //               type: 'dispatcher_request',
  //               booking: dispatchBookings,
  //               title: 'Your Ride is Starting Soon!',
  //               body:
  //                 'Your driver will begin the trip in 15 minutes. Please be ready at the pickup location.',
  //             };
  //             await this.commonService.send_notification(
  //               pushData,
  //               fcmToken.fcm_token,
  //               data_push,
  //             );
  //           }
  //           await this.model.booking.updateOne(
  //             { _id: dispatchBookings._id },
  //             { is_ride_started: true, booking_type: BookingType.Current },
  //           );
  //         } else {
  //           for (const fcmToken of fcm_token) {
  //             let pushData = {
  //               title: 'Time to Start Your Ride!',
  //               message:
  //                 'Your ride is scheduled to start in 15 minutes. Please prepare to begin the trip.',
  //             };

  //             let data_push = {
  //               type: 'assign_booking',
  //               title: 'Time to Start Your Ride!',
  //               body:
  //                 'Your ride is scheduled to start in 15 minutes. Please prepare to begin the trip.',
  //             };
  //             await this.commonService.send_notification(
  //               pushData,
  //               fcmToken.fcm_token,
  //               data_push,
  //             );
  //           }
  //         }
  //       }
  //     }
  //   } catch (error) {
  //     console.log('error', error);
  //     throw error;
  //   }
  // }

  async scheduled_Booking_noti() {
    try {
      console.log('Cron ran for scheduled_Booking_noti');

      const query: any = {
        booking_status: {
          $nin: [
            BookingStatus.Completed,
            BookingStatus.Ongoing,
            BookingStatus.Failed,
            BookingStatus.Cancelled,
            BookingStatus.Accept,
          ],
        },
        schedule_date: { $ne: null },
        driver_id: null,
        booking_type: 'schedule',
        $or: [
          // Agent bookings → payment must be confirmed
          {
            requested_by: RequestedBy.Agent,
            payment_confirmed: true,
          },

          // Customer bookings → payment condition not required
          {
            requested_by: { $ne: RequestedBy.Agent },
          },
        ],
      }

      const scheduled_bookings = await this.model.booking.find(query);

      // current time
      const currentTime: any = moment().valueOf();
      const now = moment();

      // get range: from 5 minutes ago to 15 minutes from now
      const fiveMinutesAgo = now.clone().subtract(5, 'minutes').valueOf();
      const fifteenMinutesFromNow = now.clone().add(15, 'minutes').valueOf();

      const dispatcher_bookings = await this.model.booking.find({
        booking_status: BookingStatus.Accept,
        schedule_date: {
          $gte: fiveMinutesAgo,
          $lte: fifteenMinutesFromNow,
        },
      });

      for (const dispatchBookings of dispatcher_bookings) {
        const timeDifference =
          (dispatchBookings.schedule_date - currentTime) / 1000 / 60;

        if (
          timeDifference >= -5 &&
          timeDifference <= 15 &&
          !dispatchBookings.sent_dispatch_noti
        ) {
          let driver = await this.model.drivers.findOne({
            _id: dispatchBookings.driver_id,
          });
          let fcm_token = await this.model.sessions.find({
            user_id: dispatchBookings.driver_id,
          });
          let cust_fcm_token = await this.model.sessions.find({
            user_id: dispatchBookings.customer_id,
          });
          if (driver.ride_status === ride_status.free) {
            const booking = await this.model.booking.findByIdAndUpdate(
              dispatchBookings._id,
              {
                $set: {
                  sent_dispatch_noti: true,
                  is_ride_started: true,
                },
              },
              {
                new: true,
              },
            );

            await this.model.drivers.updateOne(
              { _id: dispatchBookings.driver_id },
              {
                current_booking: dispatchBookings._id,
                ride_status: ride_status.busy,
              },
            );
            await this.model.customers.updateOne(
              { _id: dispatchBookings.customer_id },
              { current_booking: dispatchBookings._id },
            );

            const scheduleTime = moment(dispatchBookings?.schedule_date).diff(
              currentTime,
              'minute',
            );

            const bookingObj = {
              _id: dispatchBookings._id,
              booking_for: dispatchBookings.booking_for,
              customer_id: dispatchBookings.customer_id,
              company_client_id: dispatchBookings.company_client_id,
              company_id: dispatchBookings.company_id,
              agent_id: dispatchBookings.agent_id,
              agent_customer_id: dispatchBookings.agent_customer_id,
              payment_method: dispatchBookings.payment_method,

              pickup_address: dispatchBookings.pickup_address,
              pickup_lat: dispatchBookings.pickup_lat,
              pickup_long: dispatchBookings.pickup_long,

              drop_address: dispatchBookings.drop_address,
              drop_lat: dispatchBookings.drop_lat,
              drop_long: dispatchBookings.drop_long,

              request_type: dispatchBookings.request_type,
              total_rental_hours: dispatchBookings.total_rental_hours,
              schedule_date: dispatchBookings.schedule_date,

              distance_in_km: dispatchBookings.distance_in_km,
              night_charges: dispatchBookings.night_stay_charges,
              return_trip_charges: dispatchBookings.return_trip_charges,

              total_amount: dispatchBookings.total_amount,
              base_fee_with_discount: dispatchBookings.base_fee_with_discount,
              base_fee: dispatchBookings.base_fee,

              is_ride_started: dispatchBookings.is_ride_started,
              you_earn: dispatchBookings.you_earn,
              booking_status: dispatchBookings.booking_status,
              ride_status: dispatchBookings.ride_status,
              arrived_at_stop_1: booking.arrived_at_stop_1,
              arrived_at_stop_2: booking.arrived_at_stop_2,
              arrived_pickup_loc_at: booking.arrived_pickup_loc_at,
            };

            for (const fcmToken of cust_fcm_token) {
              let pushDataForCust = {
                title: 'Your Ride is Starting Soon!',
                message:
                  'Your driver will begin the trip in 15 minutes. Please be ready at the pickup location.',
              };
              let data_pushForCust = {
                type: 'dispatcher_request',
                booking: bookingObj, // dispatchBookings,
              };

              try {
                await this.commonService.send_notification(
                  pushDataForCust,
                  fcmToken.fcm_token,
                  data_pushForCust,
                );
              } catch (error) {
                console.log(error, 'notificaiton fail---->');
              }
            }
            for (const fcmToken of fcm_token) {
              let pushData = {
                title: 'Time to Start Your Ride!',
                message: `Your ride is scheduled to start in ${scheduleTime} minutes. Please prepare to begin the trip.`,
              };

              let data_push = {
                type: 'dispatcher_request',
                booking: bookingObj, // dispatchBookings,
              };

              try {
                await this.commonService.send_notification(
                  pushData,
                  fcmToken.fcm_token,
                  data_push,
                );
              } catch (error) {
                console.log(error, 'notificaiton fail---->');
              }
            }

            // await this.model.booking.findByIdAndUpdate(
            //     dispatchBookings._id,
            //     {
            //         is_ride_started: true,
            //         booking_type: BookingType.Current,
            //     }
            // );
          } else if (dispatchBookings.booking_reminder_noti !== true) {
            for (const fcmToken of fcm_token) {
              let pushData = {
                title: 'Time to Start Your Ride!',
                message:
                  'Your ride is scheduled to start in 15 minutes. Please prepare to begin the trip.',
              };

              let data_push = {
                type: 'assign_booking',
              };

              try {
                await this.commonService.send_notification(
                  pushData,
                  fcmToken.fcm_token,
                  data_push,
                );
              } catch (error) {
                console.log(error, 'notificaiton fail---->');
              }
            }

            await this.model.booking.updateOne(
              { _id: dispatchBookings._id },
              {
                booking_reminder_noti: true,
              },
            );
          }
        }
      }

      for (const booking of scheduled_bookings) {
        const timeDifference: any = moment(+booking?.schedule_date).diff(
          currentTime,
          'minute',
        );

        // if (timeDifference <= 30 && !booking.is_dispatcher_notified) {
        //   const payload = {
        //     title: `Urgent Action Required! `, message: `A scheduled booking has no driver assigned. Please assign a driver immediately! 🚗.`
        //   }
        //   this.notifyDispatcher(payload, true, null, booking)
        //   await this.model.booking.findByIdAndUpdate(booking?._id, { is_dispatcher_notified: true })
        // }
        await this.broadcasting(booking);
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async broadcasting(booking: any) {
    try {
      const tttttttttttttt = moment(booking.schedule_date).format('lll');
      const currentTime: any = +new Date();
      const timeDifference: any = (
        (booking.schedule_date - currentTime) /
        1000 /
        60
      ).toFixed(2); // difference in minutes

      const booking_data: any = await this.model.booking
        .findOne({ _id: booking._id })
        .populate([
          { path: "customer_id", select: " name email country_code phone image " },
          { path: "driver_id", select: " name email country_code phone image " },
          { path: "agent_id", select: " name email country_code phone image " },
          { path: "agent_customer_id", select: " name email country_code phone image " },
          { path: "company_client_id", select: "name image" },
          { path: "company_id", select: "name image" },
          { path: "vehicle_id" },
          { path: "vehicleDetail_id" },
        ]);
      const fiveMinAdd = moment(booking.schedule_date)
        .add(5, 'minute')
        .valueOf();
      if (currentTime >= booking.schedule_date) {
        if (currentTime >= fiveMinAdd) {
          // create booking Activity

          this.activityService.logActivity({
            booking_id: booking?._id.toString(),
            userId: booking?.customer_id,
            action: BookingActivites.Fail,
            resource: 'booking',
            description:
              'Booking failed - Due to unavailability of driver and schedule time passed',
            payload: {
              booking_type: BookingType.Schedule,
              driver_id: booking?.customer_id,
            },
          });

          const bookingData = await this.model.booking.findOneAndUpdate(
            { _id: booking._id },
            { booking_status: BookingStatus.Failed },
            { new: true },
          );

          const fcm_token = await this.model.sessions.find({
            user_id: booking.customer_id,
          });

          if (booking.customer_id) {
            await this.model.customers.updateOne(
              { _id: booking.customer_id },
              { current_booking: null },
            );
          } else if (booking.agent_customer_id) {
            await this.model.agentCustomers.updateOne(
              { _id: booking.agent_customer_id },
              { current_booking: null },
            );
          }
          try {
            let socket_data = await this.socket_booking_accepted(
              String(booking?._id),
            );
            const { socketIds, booking_details }: any = socket_data;
            socketIds.forEach((socketId) => {
              this.server
                .to(socketId)
                .emit('socket_booking_accepted', { booking: booking_details });
            });
          } catch (error) {
            console.error('socket failed ===> ', error);
          }
          await this.model.drivers.updateMany(
            { currently_send_ride_request_id: booking?._id },
            {
              currently_send_ride_request_id: null,
              currently_send_ride_request: false,
              currently_send_ride_request_generate_at: null,
            },
          );
          let customer_detail;
          let fcm_lookup_id;
          if (booking.customer_id) {
            customer_detail = await this.model.customers.findOne({
              _id: booking.customer_id,
            });
            fcm_lookup_id = booking.customer_id;
          } else if (booking.agent_customer_id) {
            customer_detail = await this.model.agentCustomers.findOne({
              _id: booking.agent_customer_id,
            });
            // For agent customers, we might need to notify the agent or the agent customer if they have a session
            // The prompt says "agent customer", let's check agent sessions or agent customer sessions
            fcm_lookup_id = booking.agent_customer_id;
          }
          if (fcm_lookup_id) {
            const fcm_tokens = await this.model.sessions.find({
              user_id: fcm_lookup_id,
            });

            for (let fcmToken of fcm_tokens) {
              let pushData;
              if (customer_detail?.preferred_language === 'english' || !customer_detail?.preferred_language) {
                pushData = {
                  title: 'No Available Drivers Nearby',
                  message:
                    "We’re sorry, but we couldn't find a driver at this moment. Please try again in a few minutes.",
                };
              } else {
                pushData = {
                  title: 'आसपास कोई उपलब्ध ड्राइवर नहीं',
                  message:
                    'हमें खेद है, लेकिन इस समय कोई ड्राइवर नहीं मिल सका। कृपया कुछ मिनटों बाद पुनः प्रयास करें।',
                };
              }
              let data_push = {
                booking: booking,
                type: 'driver_not_available',
              };

              try {
                await this.commonService.send_notification(
                  pushData,
                  fcmToken.fcm_token,
                  data_push,
                );
              } catch (error) {
                console.log(error, 'notificaiton fail---->');
              }
            }
          }
          throw new HttpException(
            {
              error_code: 'DRIVER_NOT_AVAILABLE',
              error_description: 'Driver not available',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      if (timeDifference <= 30 && !booking_data.is_broadcast) {
        // create booking Activity
        this.activityService.logActivity({
          booking_id: booking?._id.toString(),
          userId: booking?.customer_id,
          action: 'BOOKING_PAYMENT',
          resource: 'booking',
          description: 'Booking auto broadcasted successfully ',
          payload: {
            booking_type: BookingType.Schedule,
            driver_id: booking?.customer_id,
          },
        });

        // end

        this.sent_broadcast_request(booking_data, 'Auto', null);

        let data = {
          // booking_type: BookingType.Current,
          is_broadcast: true,
          fleet_id: null,
          requested_fleet_id: null,
          commission_type: CommissionType.Commission,
        };
        await this.update_booking_with_id(booking._id, data);
        if (booking.customer_id) {
          await this.model.customers.updateOne(
            { _id: booking.customer_id },
            { current_booking: booking._id },
          );
        } else if (booking.agent_customer_id) {
          await this.model.agentCustomers.updateOne(
            { _id: booking.agent_customer_id },
            { current_booking: booking._id },
          );
        }
      }
    } catch (error) {
      console.log(error, '<----from broadcasting start--->');
      throw error;
    }
  }

  async convert_currency(currency, data) {
    try {
      const config = await this.model.appConfiguration.findOne();

      const currency = config?.currency || 'USD';

      const conversion_rate = await axios.get(
        `https://api.exchangerate-api.com/v4/latest/${currency?.toLowerCase()}`,
      );

      const exchangeRates = conversion_rate?.data?.rates;

      if (!exchangeRates[currency]) {
        throw new Error('Currency not supported');
      }
      let conversionRate = exchangeRates[currency];
      let convertedBaseFee = parseFloat(
        (data.base_fee * conversionRate).toFixed(2),
      );
      let convertedTotalAmount = parseFloat(
        (data.total_amount * conversionRate).toFixed(2),
      );
      let convertedGstAmount = parseFloat(
        (data.gst * conversionRate).toFixed(2),
      );
      let convertedCouponAmount = parseFloat(
        (data.coupon_discount * conversionRate).toFixed(2),
      );
      let convertedStopCharges = parseFloat(
        (data.waiting_charge * conversionRate).toFixed(2),
      );

      let response = {
        convertedBaseFee: convertedBaseFee,
        convertedCouponAmount: convertedCouponAmount,
        convertedGstAmount: convertedGstAmount,
        convertedTotalAmount: convertedTotalAmount,
        convertedStopCharges: convertedStopCharges,
      };
      return response;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async convert_currency_get_booking(currency, data) {
    try {
      const config = await this.model.appConfiguration.findOne();

      const currency = config?.currency || 'USD';

      const conversion_rate = await axios.get(
        `https://api.exchangerate-api.com/v4/latest/${currency?.toLowerCase()}`,
      );

      const exchangeRates = conversion_rate.data.rates;

      if (!exchangeRates[currency]) {
        throw new Error('Currency not supported');
      }
      let conversionRate = exchangeRates[currency];
      let convertedBaseFee = parseFloat(
        (data.base_fee * conversionRate).toFixed(2),
      );
      let convertedTotalAmount = parseFloat(
        (data.total_amount * conversionRate).toFixed(2),
      );
      let convertedGstAmount = parseFloat(
        (data.gst * conversionRate).toFixed(2),
      );
      let convertedCouponAmount = parseFloat(
        (data.coupon_discount * conversionRate).toFixed(2),
      );
      let convertedStopCharges = parseFloat(
        (data.waiting_charge * conversionRate).toFixed(2),
      );

      let convertedBaseFeeWithDiscount = parseFloat(
        (data.base_fee_with_discount * conversionRate).toFixed(2),
      );

      let convertedTollCharge = parseFloat(
        (data.toll_charge * conversionRate).toFixed(2),
      );

      let convertedTipAmount = parseFloat(
        (data.tip * conversionRate).toFixed(2),
      );
      let convertedSurchargeAmount = parseFloat(
        (data.surcharge_amount * conversionRate).toFixed(2),
      );

      let response = {
        convertedBaseFee: convertedBaseFee,
        convertedCouponAmount: convertedCouponAmount,
        convertedGstAmount: convertedGstAmount,
        convertedTotalAmount: convertedTotalAmount,
        convertedStopCharges: convertedStopCharges,
        convertedBaseFeeWithDiscount: convertedBaseFeeWithDiscount,
        convertedTollCharge: convertedTollCharge,
        convertedTipAmount: convertedTipAmount,
        convertedSurchargeAmount: convertedSurchargeAmount,
      };
      return response;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async convert_currency_for_driver_wallet(currency, data) {
    try {
      const config = await this.model.appConfiguration.findOne();

      const currency = config?.currency || 'USD';

      const conversion_rate = await axios.get(
        `https://api.exchangerate-api.com/v4/latest/${currency?.toLowerCase()}`,
      );

      const exchangeRates = conversion_rate.data.rates;

      if (!exchangeRates[currency]) {
        throw new Error('Currency not supported');
      }
      let conversionRate = exchangeRates[currency];
      let convertedTipsFromRider = parseFloat(
        (data.tips_from_rider * conversionRate).toFixed(2),
      );
      let convertedTotalTripsAmount = parseFloat(
        (data.total_trips_amount * conversionRate).toFixed(2),
      );
      let convertedAmountToBePaid = parseFloat(
        (data.amount_to_be_paid * conversionRate).toFixed(2),
      );
      let convertedAmountPaid = parseFloat(
        (data.amount_paid * conversionRate).toFixed(2),
      );
      let convertedAppCommission = parseFloat(
        (data.app_commission * conversionRate).toFixed(2),
      );
      let convertedTotalAmountToBePaid = parseFloat(
        (data.total_amount_to_be_paid * conversionRate).toFixed(2),
      );

      let convertedYouNeedToPay = parseFloat(
        (data.you_need_to_pay * conversionRate).toFixed(2),
      );

      let convertedCashYouHave = parseFloat(
        (data.cash_you_have * conversionRate).toFixed(2),
      );

      let convertedTotalTaxAmount = parseFloat(
        (data.total_tax_amount * conversionRate).toFixed(2),
      );

      let convertedCancellationAmount = parseFloat(
        (data.cancellation_amount * conversionRate).toFixed(2),
      );

      let response = {
        convertedTipsFromRider: convertedTipsFromRider,
        convertedTotalTripsAmount: convertedTotalTripsAmount,
        convertedAmountToBePaid: convertedAmountToBePaid,
        convertedAppCommission: convertedAppCommission,
        convertedYouNeedToPay: convertedYouNeedToPay,
        convertedCashYouHave: convertedCashYouHave,
        convertedTotalAmountToBePaid: convertedTotalAmountToBePaid,
        convertedAmountPaid: convertedAmountPaid,
        convertedTotalTaxAmount,
        convertedCancellationAmount,
      };
      return response;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async convert_payment_amount(currency, payment_amount) {
    try {
      const config = await this.model.appConfiguration.findOne();

      const currency_to_chnge = config?.currency || 'USD';

      const conversion_rate = await axios.get(
        `https://api.exchangerate-api.com/v4/latest/${currency?.toLowerCase()}`,
      );

      const exchangeRates = conversion_rate.data.rates;

      if (!exchangeRates[currency_to_chnge]) {
        throw new Error('Currency not supported');
      }
      let conversionRate = exchangeRates[currency_to_chnge];
      let convertedPaymentAmount =
        Math.round(payment_amount * conversionRate * 100) / 100;

      return convertedPaymentAmount;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async convert_payment_amount_for_booking(currency, payment_amount) {
    try {
      const config = await this.model.appConfiguration.findOne();

      const currency = config?.currency || 'USD';

      const conversion_rate = await axios.get(
        `https://api.exchangerate-api.com/v4/latest/${currency?.toLowerCase()}`,
      );

      const exchangeRates = conversion_rate.data.rates;

      if (!exchangeRates[currency]) {
        throw new Error('Currency not supported');
      }
      let conversionRate = exchangeRates[currency];
      let convertedPaymentAmount =
        Math.round(payment_amount * conversionRate * 100) / 100;

      return convertedPaymentAmount;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async convert_wallet_amount_listing(currency, payment_amount) {
    try {
      const config = await this.model.appConfiguration.findOne();

      const currency = config?.currency || 'USD';

      const conversion_rate = await axios.get(
        `https://api.exchangerate-api.com/v4/latest/${currency?.toLowerCase()}`,
      );

      const exchangeRates = conversion_rate.data.rates;
      if (!exchangeRates[exchangeRates]) {
        throw new Error('Currency not supported');
      }
      let conversionRate = exchangeRates[exchangeRates];
      let convertedPaymentAmount = parseFloat(
        (payment_amount * conversionRate).toFixed(2),
      );
      return convertedPaymentAmount;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async convert_wallet_amount(currency, payment_amount) {
    try {
      const config = await this.model.appConfiguration.findOne();

      const currency = config?.currency || 'USD';

      const conversion_rate = await axios.get(
        `https://api.exchangerate-api.com/v4/latest/${currency?.toLowerCase()}`,
      );

      const exchangeRates = conversion_rate.data.rates;
      if (!exchangeRates[currency]) {
        throw new Error('Currency not supported');
      }
      let conversionRate = exchangeRates[currency];
      let convertedPaymentAmount = parseFloat(
        (payment_amount * conversionRate).toFixed(2),
      );
      return convertedPaymentAmount;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async convert_coupon_amount(
    currency,
    payment_amount,
    minimum_booking_amount,
  ) {
    try {
      const config = await this.model.appConfiguration.findOne();

      const currency = config?.currency || 'USD';

      const conversion_rate = await axios.get(
        `https://api.exchangerate-api.com/v4/latest/${currency?.toLowerCase()}`,
      );

      const exchangeRates = conversion_rate.data.rates;
      if (!exchangeRates[currency]) {
        throw new Error('Currency not supported');
      }
      let conversionRate = exchangeRates[currency];
      let convertedPaymentAmount = parseFloat(
        (payment_amount * conversionRate).toFixed(2),
      );

      let convertedMinBookingAmt = parseFloat(
        (minimum_booking_amount * conversionRate).toFixed(2),
      );
      let data = {
        minimum_booking_amount: convertedMinBookingAmt,
        convertedPaymentAmount: convertedPaymentAmount,
      };
      return data;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  // async check_surcharge_date(vehicle_id: string, lat, long) {
  //   try {
  //     const dayName = moment().format('dddd');
  //     console.log("dayName", dayName);

  //     const startOfDay = moment()
  //       .startOf('day')
  //       .subtract(5, 'hour')
  //       .subtract(30, 'minute')
  //       .valueOf();
  //     const endOfDay = moment()
  //       .endOf('day')
  //       .subtract(5, 'hour')
  //       .subtract(30, 'minute')
  //       .valueOf();

  //     const currentTime = moment()
  //       .add(5, 'hour')
  //       .add(30, 'minute')
  //       .format('HH:mm'); // Get the time part in 'HH:MM' format

  //     let driver_availabilty_surcharge;
  //     // Find a record with the current day or date

  //     let record1: any = await this.calculateWeekdays(dayName);

  //     const record2 = await this.model.surchargeDates.findOne({
  //       date: { $gte: startOfDay, $lte: endOfDay }
  //     });

  //     let record =  record1 ?? record2;
  //      console.log("record---",record);
  //     if (!record) {
  //       // let driver_available_in_city = await this.findDriversInSameCity(
  //       //   lat,
  //       //   long,
  //       //   vehicle_id,
  //       // );
  //       driver_availabilty_surcharge = await this.model.surchargeDates.findOne({
  //         vehicle_id: vehicle_id,
  //         no_of_driver: { $gte: 5 },
  //       });
  //       let check_history;
  //       if (driver_availabilty_surcharge) {
  //         check_history = await this.model.surchargeHistory.findOne({
  //           vehicle_id: vehicle_id,
  //           end_time: null,
  //         });
  //       }
  //       if (!check_history && driver_availabilty_surcharge) {
  //         await this.model.surchargeHistory.create({
  //           vehicle_id: vehicle_id,
  //           start_time: moment().valueOf(),
  //         });
  //       }
  //       if (!driver_availabilty_surcharge) {
  //         await this.model.surchargeHistory.updateOne(
  //           { vehicle_id: vehicle_id },
  //           { end_time: moment().valueOf() },
  //         );
  //       }
  //     }

  //     if (record || driver_availabilty_surcharge) {
  //       // Extract start_time and end_time from the record
  //       if (record) {
  //         const { start_time, end_time } = record;

  //         // Check if current time is between start_time and end_time
  //         if (currentTime >= start_time && currentTime <= end_time) {
  //           const surcharge_amount = await this.model.vehicle.findOne({
  //             vehicle_id: vehicle_id,
  //             is_active: true,
  //           });
  //           return surcharge_amount.surcharge_price;
  //         }
  //       } else {
  //         const surcharge_amount = await this.model.vehicle.findOne({
  //           vehicle_id: vehicle_id,
  //           is_active: true,
  //         });
  //         return surcharge_amount.surcharge_price;
  //       }
  //     }
  //     return null;
  //   } catch (error) {
  //     console.log('error', error);
  //     throw error;
  //   }
  // }
  async listOfDriverForAssinByDispatcher(
    req: any,
    dto: DriverListOnDispatcherForAssignDto,
  ) {
    try {
      const { booking_id, pagination, limit, search } = dto;
      const options = await this.commonService.set_options(pagination, limit);

      const booking = await this.model.booking.findById(booking_id);
      if (!booking) throw new BadRequestException('Booking not found');

      const bookingTime = moment.utc(
        booking.schedule_date ?? booking.created_at,
      );
      const fromTime = bookingTime.clone().subtract(30, 'minutes').valueOf();
      const toTime = bookingTime.clone().add(30, 'minutes').valueOf();

      /* ----------------------------------
         Exclude busy drivers
      ---------------------------------- */
      const bookingsInWindow = await this.model.booking
        .find({
          booking_status: { $nin: ['cancelled', 'completed', 'failed'] },
          schedule_date: { $gte: fromTime, $lte: toTime },
        })
        .select('driver_id');

      const excludedDriverIds = bookingsInWindow
        .map((b) => b.driver_id)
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
        fleet_id: null,
        ...(search && {
          $or: [
            { name: { $regex: search, $options: 'i' } },
            { email: { $regex: search, $options: 'i' } },
            { phone: { $regex: search, $options: 'i' } },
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
            status: 'online',
            ride_status: 'free',
            ...(bookingVehicleTypeId && {
              vehicle_type_id: bookingVehicleTypeId,
            }),
            ...(excludedDriverIds.length && {
              _id: { $nin: excludedDriverIds },
            }),
          },
        },
        await this.bookingAggregation.lookupVehicleTypeStage(),
        {
          $unwind: { path: '$vehicle_types', preserveNullAndEmptyArrays: true },
        },
        await this.bookingAggregation.lookupVehicleDetails(),
        {
          $unwind: {
            path: '$vehicle_details',
            preserveNullAndEmptyArrays: true,
          },
        },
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
            vehicle_detail: '$vehicle_details',
            vehicle_types: '$vehicle_types',
          },
        },
      ];

      /* ======================================================
         2️⃣ SALARIED DRIVERS PIPELINE
      ====================================================== */
      const vehicleDetails = await this.model.vehicle_detail.find({
        fleet_id: null,
        driver_id: null,
        status: 'active',
        vehicle_id: bookingVehicleTypeId,
      });

      const vehicleDetailsIds = vehicleDetails.map((v) => v._id);

      const assignments: any[] = await this.model.VehicleAssignment.find({
        owner: 'admin',
        owner_id: null,
        isActive: true,
        isDeleted: false,
        vehicle_detail_id: { $in: vehicleDetailsIds },
      }).populate('driver_id');

      const availableSalariedDriverIds: Types.ObjectId[] = [];
      const assignedVehicleDetailMap = new Map<string, Types.ObjectId>();

      for (const a of assignments) {
        let isAvailable = false;

        const driverTz = a?.driver_id?.timeZone || 'Asia/Kolkata';
        const localBookingTime = bookingTime.clone().tz(driverTz);

        switch (a.assignment_type) {
          case 'permanent':
            isAvailable = true;
            break;

          case 'time_slot': {
            const minutes =
              localBookingTime.hours() * 60 + localBookingTime.minutes();
            const [sh, sm] = a.start_time.split(':').map(Number);
            const [eh, em] = a.end_time.split(':').map(Number);
            const start = sh * 60 + sm;
            const end = eh * 60 + em;
            isAvailable =
              start <= end
                ? minutes >= start && minutes <= end
                : minutes >= start || minutes <= end;
            break;
          }

          case 'week_days': {
            const day = localBookingTime.format('dddd').toUpperCase();
            const rule = a.weekdays.find((w) => w.day === day);
            if (rule) {
              const slots = this.commonService.normalizeTimeSlots(
                rule.time_slots,
              );
              for (const slot of slots) {
                const s = moment(slot.start_time, 'HH:mm').tz(driverTz);
                const e = moment(slot.end_time, 'HH:mm').tz(driverTz);
                if (localBookingTime.isBetween(s, e, null, '[]')) {
                  isAvailable = true;
                  break;
                }
              }
            }
            break;
          }

          case 'date_range': {
            const start = moment(a.start_date_time).tz(driverTz);
            const end = moment(a.end_date_time).tz(driverTz);
            isAvailable = localBookingTime.isBetween(start, end, null, '[]');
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
            status: { $in: ['online', 'offline'] },
            ride_status: { $in: ['free', 'busy'] },
            _id: { $in: availableSalariedDriverIds, $nin: excludedDriverIds },
          },
        },
        {
          $addFields: {
            assigned_vehicle_detail_id: {
              $let: {
                vars: {
                  map: Array.from(assignedVehicleDetailMap).map(
                    ([driverId, vId]) => ({
                      driverId,
                      vId,
                    }),
                  ),
                },
                in: {
                  $arrayElemAt: [
                    {
                      $map: {
                        input: {
                          $filter: {
                            input: '$$map',
                            as: 'm',
                            cond: {
                              $eq: ['$$m.driverId', { $toString: '$_id' }],
                            },
                          },
                        },
                        as: 'x',
                        in: '$$x.vId',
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
            from: 'vehicle_details',
            localField: 'assigned_vehicle_detail_id',
            foreignField: '_id',
            as: 'vehicle_details',
          },
        },
        {
          $unwind: {
            path: '$vehicle_details',
            preserveNullAndEmptyArrays: true,
          },
        },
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
            vehicle_detail: '$vehicle_details',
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
            merged: { $concatArrays: ['$freelance', '$salaried'] },
          },
        },
        { $unwind: '$merged' },
        { $replaceRoot: { newRoot: '$merged' } },
        {
          $facet: {
            count: [{ $count: 'count' }],
            data: [
              { $sort: { _id: -1 } },
              { $skip: options.skip },
              { $limit: options.limit },
            ],
          },
        },
      ]);

      const vehicleType =
        await this.model.vehicleType.findById(bookingVehicleTypeId);

      return {
        data:
          drivers?.[0]?.data?.map((d) => ({
            ...d,
            vehicle_types: vehicleType,
          })) || [],
        count: drivers?.[0]?.count?.[0]?.count || 0,
      };
    } catch (error) {
      throw error;
    }
  }

  //with time zone
  async check_surcharge_date(
    vehicle_id: string,
    lat,
    long,
    timeZone: string | 'Asia/Kolkata',
    scheduleTime?: number,
  ) {
    try {
      let current = momentTz.tz(timeZone);
      if (scheduleTime) {
        current = momentTz.tz(scheduleTime, timeZone);
      }
      const dayName = current.format('dddd');
      const startOfDay = current.clone().startOf('day').valueOf();
      const endOfDay = current.clone().endOf('day').valueOf();

      const currentTime = current.clone().format('HH:mm'); // Get the time part in 'HH:MM' format

      let driver_availabilty_surcharge;
      // Find a record with the current day or date

      let record1: any = await this.calculateWeekdays(dayName, current);

      const record2 = await this.model.surchargeDates.findOne({
        date: { $gte: startOfDay, $lte: endOfDay },
      });

      let record = record1 ?? record2;
      if (!record) {
        // let driver_available_in_city = await this.findDriversInSameCity(
        //   lat,
        //   long,
        //   vehicle_id,
        // );
        driver_availabilty_surcharge = await this.model.surchargeDates.findOne({
          vehicle_id: vehicle_id,
          no_of_driver: { $gte: 5 },
        });
        let check_history;
        if (driver_availabilty_surcharge) {
          check_history = await this.model.surchargeHistory.findOne({
            vehicle_id: vehicle_id,
            end_time: null,
          });
        }
        if (!check_history && driver_availabilty_surcharge) {
          await this.model.surchargeHistory.create({
            vehicle_id: vehicle_id,
            start_time: moment().valueOf(),
          });
        }
        if (!driver_availabilty_surcharge) {
          await this.model.surchargeHistory.updateOne(
            { vehicle_id: vehicle_id },
            { end_time: moment().valueOf() },
          );
        }
      }

      if (record || driver_availabilty_surcharge) {
        // Extract start_time and end_time from the record
        if (record) {
          const { start_time, end_time } = record;

          // Check if current time is between start_time and end_time
          if (currentTime >= start_time && currentTime <= end_time) {
            const surcharge_amount = await this.model.vehicle.findOne({
              vehicle_id: vehicle_id,
              is_active: true,
            });
            return surcharge_amount.surcharge_price;
          }
        } else {
          const surcharge_amount = await this.model.vehicle.findOne({
            vehicle_id: vehicle_id,
            is_active: true,
          });
          return surcharge_amount.surcharge_price;
        }
      }
      return null;
    } catch (error) {
      throw error;
    }
  }

  async calculateWeekdays(dayName, current) {
    try {
      const record1 = await this.model.surchargeDates.findOne({
        weekday: dayName.toUpperCase(),
      });

      if (!record1) return null;
      let isMatched = false;
      let timeSlots = record1?.availibility_by_day?.time_slots;
      for (let i = 0; i < timeSlots?.length; i++) {
        const startOfDay = current.clone().startOf('day');
        const endOfDay = current.clone().endOf('day');
        const startOfSurcharge = startOfDay.clone().set({
          hour: parseInt(timeSlots[i]?.start_time.split(':')[0]),
          minute: parseInt(timeSlots[i]?.start_time.split(':')[1]),
          second: 0,
          millisecond: 0,
        });
        const endOfSurcharge = endOfDay.clone().set({
          hour: parseInt(timeSlots[i]?.end_time.split(':')[0]),
          minute: parseInt(timeSlots[i]?.end_time.split(':')[1]),
          second: 0,
          millisecond: 0,
        });
        if (current.isBetween(startOfSurcharge, endOfSurcharge, null, '[)')) {
          isMatched = true;
          record1.start_time = timeSlots[i]?.start_time;
          record1.end_time = timeSlots[i]?.end_time;
          return record1;
        }
      }

      return isMatched ? record1 : null;
    } catch (error) {
      throw error;
    }
  }

  async AdminBookingListing(body) {
    try {
      let query: any = {};

      if (body.status === BookingStatus.Accept) {
        query = { booking_status: BookingStatus.Accept };
      } else if (body.status === BookingStatus.Completed) {
        query = { booking_status: BookingStatus.Completed };
      } else if (body.status === BookingStatus.Failed) {
        query = { booking_status: BookingStatus.Failed };
      } else if (body.status === BookingStatus.Cancelled) {
        query = { booking_status: BookingStatus.Cancelled };
      } else if (body.status === 'scheduled') {
        if (body?.type == 'assigned') {
          query = {
            booking_type: BookingType.Schedule,
            $or: [
              {
                driver_id: { $ne: null },
                booking_status: BookingStatus.Accept,
              },
              { fleet_id: { $ne: null } },
              { requested_fleet_id: { $ne: null } },
            ],
            booking_status: {
              $in: [null, BookingStatus.Accept],
            },
          };
        } else if (body?.type == 'unassigned') {
          query = {
            booking_type: BookingType.Schedule,
            driver_id: null,
            fleet_id: null,
            requested_fleet_id: null,
            $or: [
              // Agent bookings → payment must be confirmed
              {
                requested_by: RequestedBy.Agent,
                payment_confirmed: true,
                booking_status: { $in: [null, BookingStatus.Request] },
              },

              // Customer bookings → payment condition not required
              {
                requested_by: { $ne: RequestedBy.Agent },
                booking_status: null,
              },
            ],
          };
        } else {
          query = {
            booking_type: BookingType.Schedule,
          };
        }
      }

      const created_at = {
        $gte: parseInt(body.start_date) || 0,
        $lte: parseInt(body.end_date) || Infinity,
      };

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
          drop_address: 1,
        })
        .skip(skip)
        .limit(limit)
        .sort({ created_at: -1 })
        .populate('customer_id', 'name')
        .populate('driver_id', 'name');

      const data_count = await this.model.booking.countDocuments(query);

      const active_count = await this.model.booking.countDocuments({
        booking_status: BookingStatus.Accept,
      });
      const failed_count = await this.model.booking.countDocuments({
        booking_status: BookingStatus.Failed,
        created_at: created_at,
      });

      const cancelled_count = await this.model.booking.countDocuments({
        booking_status: BookingStatus.Cancelled,
        created_at: created_at,
      });

      const completed_count = await this.model.booking.countDocuments({
        booking_status: BookingStatus.Completed,
        created_at: created_at,
      });

      const schedule_count = await this.model.booking.countDocuments({
        booking_type: BookingType.Schedule,
        schedule_date: created_at,
      });

      if (body.search) {
        const regex = new RegExp(body.search, 'i');
        return {
          data: data.filter((booking) => regex.test(booking.booking_id)),
          active_count: active_count,
          completed_count: completed_count,
          cancelled_count: cancelled_count,
          failed_count: failed_count,
          schedule_count: schedule_count,
          count: data_count,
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

  async AdminBookingListingExport(body) {
    try {
      let query: any = {};

      if (body.status === BookingStatus.Accept) {
        query = { booking_status: BookingStatus.Accept };
      } else if (body.status === BookingStatus.Completed) {
        query = { booking_status: BookingStatus.Completed };
      } else if (body.status === BookingStatus.Failed) {
        query = { booking_status: BookingStatus.Failed };
      } else if (body.status === BookingStatus.Cancelled) {
        query = { booking_status: BookingStatus.Cancelled };
      } else if (body.status === 'scheduled') {
        if (body?.type == 'assigned') {
          query = {
            booking_type: BookingType.Schedule,
            driver_id: { $ne: null },
            fleet_id: { $ne: null },
            requested_fleet_id: { $ne: null },
            booking_status: BookingStatus.Accept,
          };
        } else if (body?.type == 'unassigned') {
          query = {
            booking_type: BookingType.Schedule,
            $or: [
              { driver_id: null },
              { fleet_id: null },
              { requested_fleet_id: null },
            ],
          };
        } else {
          query = { booking_type: BookingType.Schedule };
        }
      }

      const created_at = {
        $gte: parseInt(body.start_date) || 0,
        $lte: parseInt(body.end_date) || Infinity,
      };

      if (body?.status !== BookingStatus.Accept) {
        query.created_at = created_at;
      } else if (body?.status === 'scheduled') {
        query.schedule_date = created_at;
      }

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
          vehicleDetail_id: 1,
        })
        .sort({ created_at: -1 })
        .populate('customer_id', 'name')
        .populate('driver_id', 'name')
        .populate('vehicleDetail_id')
        .lean();

      const finalData = await Promise.all(
        data.map(async (booking) => {
          const activities = await this.model.activity
            .find({ booking_id: booking?._id }, { action: 1, created_at: 1 })
            .lean();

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
            timeline,
          };
        }),
      );

      if (body.search) {
        const regex = new RegExp(body.search, 'i');
        return {
          data: data.filter((booking) => regex.test(booking.booking_id)),
        };
      }
      return {
        data: finalData,
      };
    } catch (error) {
      console.error('error', error);
      throw error;
    }
  }

  async AdminBookingDetail(id) {
    try {
      let data_to_aggregate: any = [
        await this.bookingAggregation.match(id),
        await this.bookingAggregation.bookingReviewLookup(),
        await this.bookingAggregation.customerNameLookup(),
        await this.bookingAggregation.customer_unwind(),
        await this.bookingAggregation.dispatcherNameLookup(),
        await this.bookingAggregation.dispatcher_unwind(),
        await this.bookingAggregation.AssignedNameLookup(),
        await this.bookingAggregation.Assigned_unwind(),
        await this.bookingAggregation.driverNameLookup(),
        await this.bookingAggregation.driver_unwind(),
        await this.bookingAggregation.vehicleNameLookup(),
        await this.bookingAggregation.vehicle_unwind(),
        await this.bookingAggregation.vehicleTypeLookup(),
        await this.bookingAggregation.CouponDetailLookup(),
      ];
      const data = await this.model.booking.aggregate(data_to_aggregate);
      return { data: data[0] };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async check_stop_time(reached_at, departure_at, booking_data) {
    try {
      // Calculate the time difference in milliseconds
      const timeDifference = departure_at - reached_at;

      // Convert the time difference to minutes and seconds
      const minutes = Math.floor(timeDifference / 60000);
      const seconds = Math.floor((timeDifference % 60000) / 1000);

      console.log(`Time difference: ${minutes} minutes and ${seconds} seconds`);

      if (minutes >= 3) {
        const prices: any = await this.model.vehicle.findOne({
          vehicle_id: new mongoose.Types.ObjectId(booking_data.vehicle_id),
          is_active: true,
        });

        // Calculate additional minutes beyond the threshold (3 minutes)
        const additionalMinutes = minutes - 3;
        const additionalSeconds = seconds;

        // Calculate total additional chargeable minutes
        const totalMinutes =
          additionalMinutes + (additionalSeconds > 0 ? 1 : 0);

        let totalAdditionalMinutes =
          totalMinutes - booking_data.last_stop_charges_mins;

        // Calculate the additional stop charges
        const additionalStopCharges =
          totalAdditionalMinutes * prices.stop_charges;
        const stop_charges = booking_data.stop_charges + additionalStopCharges;
        const total_amount = booking_data.total_amount + additionalStopCharges;
        await this.model.booking.updateOne(
          { _id: booking_data._id },
          {
            stop_charges: stop_charges,
            total_amount: total_amount,
            last_stop_charges_mins: totalAdditionalMinutes,
          },
        );
      }
    } catch (error) {
      throw error;
    }
  }

  async recived_payment(booking_id: string, driver_id: string) {
    try {
      const booking = await this.model.booking.findOneAndUpdate(
        { _id: booking_id },
        {
          $set: {
            payment_received: true,
          },
        },
        {
          new: true,
        },
      );

      let current_time = moment().valueOf();
      let schedule_booking = await this.model.booking.findOne({
        driver_id: driver_id,
        booking_type: BookingType.Schedule,
        schedule_date: {
          // $gte: moment(current_time).subtract(15, 'minutes').valueOf(), // current time
          $lt: moment(current_time).add(15, 'minutes').valueOf(),
        },
      });

      if (booking?.requested_by === RequestedBy.Driver) {
        console.log('Came here');
        await this.commonService.payment_with_cash(
          booking,
          'english',
          schedule_booking ? true : false,
          schedule_booking,
        );
      }

      if (!schedule_booking) {
        await this.model.drivers.updateOne(
          { _id: driver_id },
          { current_booking: null, ride_status: 'free' },
        );
      }

      if (booking?.payment_method === PaymentType.Cash) {
        this.startUpcomingAcceptedRide(driver_id);
      }

      return { message: 'succesfully confirmed payment' };
    } catch (error) {
      console.error('error', error);
      throw error;
    }
  }

  async makePaymentEntryForCorporateBookings(bookingId: string) {

    try {

      const booking = await this.model.booking.findOne({ _id: bookingId });
      const customer = await this.model.customers.findOne({ _id: booking.customer_id });
      const company = await this.model.CompanyModel.findOne({ _id: booking.company_id });

      const { isBookingScheduled, scheduledBooking } =
        await this.commonService.isAnyBookingScheduled(booking.driver_id, booking.agent_customer_id);

      await this.commonService.finishPayment(
        booking?.payment_method as PaymentType,
        booking,
        company || customer,
        'english',
        isBookingScheduled,
        scheduledBooking,
      );

    } catch (error) {

      console.log('error', error);
      throw error;

    }

  }

  async updateBookingInfo(body, customer_id) {
    try {
      let tip_amount;
      const booking_data = await this.find_booking_with_id(body.id);
      const customer = await this.model.customers.findOne({ _id: customer_id });
      // Initialize data_to_update with existing data
      const data_to_update: any = {};

      // Update tip and total amount if tip is provided
      if (body.tip !== undefined) {
        if (customer.preferred_currency === 'INR') {
          tip_amount = await this.convert_payment_amount(
            customer.preferred_currency,
            body.tip,
          );
        } else {
          tip_amount = body.tip;
        }
        console.log('updated_success', tip_amount);
        data_to_update.total_amount = (
          booking_data.total_amount -
          booking_data.tip_driver +
          tip_amount
        ).toFixed(2);
        data_to_update.tip_driver = tip_amount;
      }

      // Update payment method if provided
      if (body.payment_type) {
        data_to_update.payment_method = body.payment_type;
      }
      if (body.payment_method_id) {
        data_to_update.payment_method_id = body.payment_method_id;
      }
      // Only perform the update if there are changes to be made
      if (Object.keys(data_to_update).length > 0) {
        await this.model.booking.updateOne(
          { _id: new mongoose.Types.ObjectId(body.id) },
          data_to_update,
        );
      }
      return { message: 'Updated successfully' };
    } catch (error) {
      console.error('Update failed:', error);
      throw error;
    }
  }

  async CheckScheduleBooking(customer_id, query) {
    try {
      const currentTime = new Date();
      const oneHourLater = new Date(currentTime.getTime() + 60 * 60 * 1000);

      const schedule_booking = await this.model.booking.findOne({
        customer_id,
        booking_type: 'schedule',
        booking_status: { $in: [BookingStatus.Accept, BookingStatus.Request, null] },
        schedule_date: {
          $gte: currentTime,
          $lte: oneHourLater,
        },
      });

      console.log("schedule_booking", schedule_booking);

      if (schedule_booking) {
        const scheduleDate = new Date(schedule_booking.schedule_date);
        if (scheduleDate <= oneHourLater) {
          console.log('Less than or equal to 1 hour remaining');
          return { can_request: false }; // Less than or equal to 1 hour remaining
        }
      } else if (query?.payment_method === PaymentType.Pass) {
        const havePass = await this.commonService.checkHaveActivePassForBooking(
          customer_id,
          {
            vehicle_id: query?.vehicle_id,
          },
        );

        if (!havePass?.isAvailable) {
          return {
            can_request: false,
            message: "You don't have an active pass for this booking.",
          };
        }
      }
      console.log('Greater than 1 hour remaining');
      return { can_request: true };
    } catch (error) {
      throw error;
    }
  }

  async check_pickup_to_start_ride_time(start_ride_at, booking) {
    try {
      // Calculate the time difference in milliseconds
      const timeDifference = start_ride_at - booking.arrived_pickup_loc_at;
      // Convert the time difference to minutes and seconds
      const minutes = Math.floor(timeDifference / 60000);
      const seconds = Math.floor((timeDifference % 60000) / 1000);

      console.log(`Time difference: ${minutes} minutes and ${seconds} seconds`);

      if (minutes >= 5) {
        const prices: any = await this.model.vehicle.findOne({
          vehicle_id: new mongoose.Types.ObjectId(booking.vehicle_id),
          is_active: true,
        });

        // Calculate additional minutes beyond the threshold (3 minutes)
        const additionalMinutes = minutes - 5;
        const additionalSeconds = seconds;

        // Calculate total additional chargeable minutes
        const totalAdditionalMinutes =
          additionalMinutes + (additionalSeconds > 0 ? 1 : 0);

        // Calculate the additional stop charges

        const additionalLateStartRideCharges =
          totalAdditionalMinutes * prices.stop_charges;
        if (booking.stop_charges != additionalLateStartRideCharges) {
          const total_amount =
            booking.total_amount -
            booking.stop_charges +
            additionalLateStartRideCharges;

          await this.model.booking.updateOne(
            { _id: booking._id },
            {
              stop_charges: additionalLateStartRideCharges,
              total_amount: total_amount,
            },
          );
        }
      }
    } catch (error) {
      console.log('error');
    }
  }

  async current_ride_request_socket(user_id) {
    try {
      let booking;
      const driver = await this.model.drivers.findOne({ _id: user_id });

      let booking_data = await this.find_booking_with_id(
        driver.currently_send_ride_request_id,
      );
      console.log('booking_data--------', booking_data);

      let convertcurrencydata = {
        base_fee: booking_data.base_fee,
        coupon_discount: booking_data.coupon_discount,
        gst: booking_data.gst,
        total_amount: booking_data.total_amount,
        waiting_charge: booking_data.stop_charges,
      };

      const response = await this.convert_currency(
        driver.preferred_currency,
        convertcurrencydata,
      );

      booking = {
        ...booking_data._doc,
        base_fee: response.convertedBaseFee,
        total_amount: response.convertedTotalAmount,
        gst: response.convertedGstAmount,
        coupon_discount: response.convertedCouponAmount,
        stop_charges: response.convertedStopCharges,
      };

      let data = {
        driver: driver,
        booking: booking,
      };

      return data;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async cancel_request(id, customer_id) {
    try {
      const check_current_request: any = await this.model.drivers.findOne({
        currently_send_ride_request_id: id,
      });
      const customer: any = await this.model.customers.findOne({
        _id: customer_id,
      });
      await this.model.booking.updateOne(
        { _id: id },
        {
          cancelled_by: 'customer',

          booking_status: 'cancelled',
          booking_type: 'cancelled',
        },
      );
      const activity_data: any = {
        userId: customer_id,
        action: BookingActivites.Cancel,
        booking_id: id,
        resource: 'Booking',
        description: 'Booking Cancelled',
        payload: {
          cancelled_by: 'customer',
        },
      };
      await this.activityService.logActivity(activity_data);
      const check_driver_accept_the_req = await this.model.booking.findOne({
        _id: id,
      });
      if (check_driver_accept_the_req.driver_id) {
        await this.model.drivers.updateOne(
          { _id: check_driver_accept_the_req.driver_id },
          {
            ride_status: ride_status.free,
            current_booking: null,
          },
        );
      }
      if (check_current_request) {
        await this.model.drivers.updateOne(
          { currently_send_ride_request_id: id },
          {
            currently_send_ride_request: false,
            currently_send_ride_request_id: null,
          },
        );
        const booking = await this.model.booking.findOne({ _id: id });
        let key_2 = 'cancel_request_description';
        let key_1 = 'cancel_request_title';
        const ride_cancel_title = await this.commonService.localization(
          check_current_request.preferred_language,
          key_1,
        );
        const ride_cancel_description = await this.commonService.localization(
          check_current_request.preferred_language,
          key_2,
        );
        const fcm_token = await this.model.sessions.find({
          user_id: check_current_request._id,
        });
        for (const fcmTokens of fcm_token) {
          const notifyPayload = {
            title: ride_cancel_title[check_current_request.preferred_language],
            message:
              ride_cancel_description[check_current_request.preferred_language],
          };
          let data_push = {
            type: 'cancel_request',
            booking: booking,
            title: ride_cancel_title[check_current_request.preferred_language],
            body: ride_cancel_description[
              check_current_request.preferred_language
            ],
          };

          await this.commonService.send_notification(
            notifyPayload,
            fcmTokens.fcm_token,
            data_push,
          );
        }
      }
      let key_1 = 'cancelled_booking';
      const cancel_booking_msg = await this.commonService.localization(
        customer.preferred_language,
        key_1,
      );
      return {
        message: cancel_booking_msg[customer.preferred_language],
      };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async WaitingChargeCron() {
    try {
      const sent_noti_bookings = await this.model.booking.find({
        ride_status: 'reached_at_pickup',
        booking_status: 'accepted',
      });
      const sent_noti_stop1_bookings = await this.model.booking.find({
        ride_status: 'reached_at_stop_1',
      });
      const sent_noti_stop2_bookings = await this.model.booking.find({
        ride_status: 'reached_at_stop_2',
      });

      let key_1 = 'waititng_charge_driver_title';
      let key_2 = 'waititng_charge_driver_description';
      let driver_translate_title = await this.commonService.localization(
        'driver.preferred_language',
        key_1,
      );
      let driver_translate_description = await this.commonService.localization(
        'driver.preferred_language',
        key_2,
      );
      let customer_key_1 = 'waititng_charge_customer_title';
      let customer_key_2 = 'waititng_charge_customer_description';
      let customer_translate_title = await this.commonService.localization(
        'customer.preferred_language',
        customer_key_1,
      );
      let customer_translate_description =
        await this.commonService.localization(
          'customer.preferred_language',
          customer_key_2,
        );

      for (const booking of sent_noti_bookings) {

        this.applyWaitingCharge({
          booking,
          waitStartedAt: Math.max(
            booking.schedule_date || 0,
            booking.arrived_pickup_loc_at,
          ),
          freeMinutes: 5,
          lastChargedMinutesField: 'last_start_ride_charges_mins',
          driver_translate_title,
          driver_translate_description,
          customer_translate_title,
          customer_translate_description
        });

      }

      for (const booking of sent_noti_stop1_bookings) {

        this.applyWaitingCharge({
          booking,
          waitStartedAt: booking.arrived_at_stop_1,
          freeMinutes: 3,
          lastChargedMinutesField: 'last_stop_charges_mins',
          driver_translate_title,
          driver_translate_description,
          customer_translate_title,
          customer_translate_description
        });

      }

      for (const booking of sent_noti_stop2_bookings) {

        this.applyWaitingCharge({
          booking,
          waitStartedAt: booking.arrived_at_stop_2,
          freeMinutes: 3,
          lastChargedMinutesField: 'last_stop2_charges_mins',
          driver_translate_title,
          driver_translate_description,
          customer_translate_title,
          customer_translate_description
        });
      }

    } catch (error) {
      throw error;
    }
  }

  private async applyWaitingCharge({
    booking,
    waitStartedAt,
    freeMinutes,
    lastChargedMinutesField,
    driver_translate_title,
    driver_translate_description,
    customer_translate_title,
    customer_translate_description,
  }: {
    booking: any;
    waitStartedAt: number;
    freeMinutes: number;
    lastChargedMinutesField:
    | 'last_start_ride_charges_mins'
    | 'last_stop_charges_mins'
    | 'last_stop2_charges_mins';
    driver_translate_title: any;
    driver_translate_description: any;
    customer_translate_title: any;
    customer_translate_description: any;
  }) {
    const now = Date.now();
    const elapsedMs = now - waitStartedAt;

    const totalMinutes = Math.ceil(elapsedMs / 60000);

    if (totalMinutes <= freeMinutes) return;

    if (
      (lastChargedMinutesField === 'last_start_ride_charges_mins' && !booking.is_waiting_charge_noti_send) ||
      (lastChargedMinutesField === 'last_stop_charges_mins' && !booking.is_stop1_charge_noti_send) ||
      (lastChargedMinutesField === 'last_stop2_charges_mins' && !booking.is_stop2_charge_noti_send)
    ) {

      const driver = await this.model.drivers.findOne({
        _id: booking.driver_id,
      });

      const driver_fcm_token = await this.model.sessions.findOne({
        user_id: booking.driver_id,
      });

      await this.model.booking.updateOne(
        { _id: booking._id },
        { is_waiting_charge_noti_send: true },
      );

      let push_data_for_driver = {
        title: driver_translate_title[driver.preferred_language],
        message: driver_translate_description[driver.preferred_language],
      };

      let data = {
        type: 'waiting_charge',
        title: driver_translate_title[driver.preferred_language],
        body:
          driver_translate_description[driver.preferred_language],
      };

      if (driver_fcm_token && driver_fcm_token.fcm_token) this.commonService.send_notification(
        push_data_for_driver,
        driver_fcm_token.fcm_token,
        data,
      );

      if (booking?.customer_id) {

        const customer = await this.model.customers.findOne({
          _id: booking.customer_id,
        });

        const customer_fcm_token = await this.model.sessions.findOne({
          user_id: booking.customer_id,
        });

        let push_data_for_customer = {
          title: customer_translate_title[customer.preferred_language],
          message:
            customer_translate_description[customer.preferred_language],
        };

        let data = {
          type: 'waiting_charge',
          title: customer_translate_title[customer.preferred_language],
          body:
            customer_translate_description[customer.preferred_language],
        };

        if (customer_fcm_token && customer_fcm_token.fcm_token)
          this.commonService.send_notification(
            push_data_for_customer,
            customer_fcm_token.fcm_token,
            data,
          );

      }

      let keyToUpdate = 'is_waiting_charge_noti_send';

      switch (lastChargedMinutesField) {

        case 'last_start_ride_charges_mins':
          keyToUpdate = 'is_waiting_charge_noti_send';
          break;

        case 'last_stop2_charges_mins':
          keyToUpdate = 'is_stop1_charge_noti_send';
          break;

        case 'last_stop_charges_mins':
          keyToUpdate = 'is_stop2_charge_noti_send';
          break;

      }

      await this.model.booking.findOneAndUpdate(
        {
          _id: booking?._id
        },
        {
          $set: {
            [keyToUpdate]: true
          }
        }
      )
    }


    const billableMinutes = totalMinutes - freeMinutes;
    const alreadyCharged = booking[lastChargedMinutesField] || 0;
    const deltaMinutes = billableMinutes - alreadyCharged;

    if (deltaMinutes <= 0) return;

    // Waiting charge amount
    const waitingCharge =
      deltaMinutes * Number(booking?.waiting_charge_per_min || 0);

    const baseFee =
      booking?.base_fee +
      Number(booking?.stop_charges || 0) +
      waitingCharge +
      Number(booking?.return_trip_charges || 0) +
      Number(booking?.night_stay_charges || 0);

    const config = await this.model.appConfiguration.findOne({});

    const driverGstPct = Number(config?.tax?.payout_tax_percentage) || 0;
    const appGstPct = Number(config?.tax?.commission_tax_percentage) || 0;

    // Platform commission
    const platformCommission =
      this.commonService.calculatePlatformCommission(baseFee, {
        app_commission_value: booking?.app_commission_value || 0,
        app_commission_unit: booking?.app_commission_unit || 'percentage',
      });

    const commission_fee_percent = Number(booking?.commission_percentage) || 0;
    const commission = baseFee * commission_fee_percent / 100

    // App earnings before GST
    const appEarningBeforeGst = platformCommission + Number(booking?.infrastructure_fee || 0) + commission;

    // Driver payout before GST
    const driverPayout = baseFee - commission;

    // GST calculations
    const payout_gst_amount = driverPayout * (driverGstPct / 100);
    const commission_gst_amount = appEarningBeforeGst * (appGstPct / 100);

    const basic_trip_amount =
      baseFee +
      platformCommission +
      Number(booking?.infrastructure_fee || 0);

    const totalAmountWithoutVariables = Number(booking?.total_amount || 0) - Number(booking?.basic_trip_amount || 0) - Number(booking?.payout_gst_amount || 0) - Number(booking?.commission_gst_amount || 0);

    // Final customer amount
    const total_amount =
      totalAmountWithoutVariables + basic_trip_amount + payout_gst_amount + commission_gst_amount;

    await this.model.booking.updateOne(
      { _id: booking._id },
      {
        stop_charges:
          Number(booking.stop_charges || 0) + waitingCharge,
        total_amount: total_amount,
        gst:
          payout_gst_amount +
          commission_gst_amount,
        commission_gst_amount: commission_gst_amount,
        payout_gst_amount: payout_gst_amount,
        app_commission: commission,
        [lastChargedMinutesField]: billableMinutes,
      },
    );
  }

  async socketWaitingChargeNoti(booking_id) {
    try {
      const app_configuration: any =
        await this.model.appConfiguration.findOne();
      const booking = await this.model.booking.findOne({ _id: booking_id });
      const customer = await this.model.customers.findOne({
        _id: booking.customer_id,
      });
      const driver = await this.model.drivers.findOne({
        _id: booking.driver_id,
      });

      let key_1 = 'waititng_charge_driver_title';
      let key_2 = 'waititng_charge_driver_description';
      let driver_translate_title = await this.commonService.localization(
        driver.preferred_language,
        key_1,
      );
      let driver_translate_description = await this.commonService.localization(
        driver.preferred_language,
        key_2,
      );
      let customer_key_1 = 'waititng_charge_customer_title';
      let customer_key_2 = 'waititng_charge_customer_description';
      let customer_translate_title = await this.commonService.localization(
        customer.preferred_language,
        customer_key_1,
      );
      let customer_translate_description =
        await this.commonService.localization(
          customer.preferred_language,
          customer_key_2,
        );
      let type;
      let time;
      let query = {};

      if (booking.ride_status === 'reached_at_pickup') {
        type = booking.is_waiting_charge_noti_send;
        // time = booking.arrived_pickup_loc_at
        if (booking.schedule_date) {
          if (booking.schedule_date > booking.arrived_pickup_loc_at) {
            time = booking.schedule_date;
          } else {
            time = booking.arrived_pickup_loc_at;
          }
        } else {
          time = booking.arrived_pickup_loc_at;
        }
        query = { is_waiting_charge_noti_send: true };
      } else if (booking.ride_status === 'reached_at_stop_1') {
        type = booking.is_stop1_charge_noti_send;
        time = booking.arrived_at_stop_1;
        query = { is_stop1_charge_noti_send: true };
      } else if (booking.ride_status === 'reached_at_stop_2') {
        type = booking.is_stop2_charge_noti_send;
        time = booking.arrived_at_stop_2;
        query = { is_stop2_charge_noti_send: true };
      }
      if (type === false) {
        const customer_fcm_token = await this.model.sessions.findOne({
          user_id: booking.customer_id,
        });
        const driver_fcm_token = await this.model.sessions.findOne({
          user_id: booking.driver_id,
        });
        await this.model.booking.updateOne({ _id: booking._id }, query);
        let push_data_for_driver = {
          title: driver_translate_title[driver.preferred_language],
          message: driver_translate_description[driver.preferred_language],
        };

        let push_data_for_customer = {
          title: customer_translate_title[customer.preferred_language],
          message: customer_translate_description[customer.preferred_language],
        };
        let data = {
          type: 'waiting_charge',
          title: customer_translate_title[customer.preferred_language],
          body: customer_translate_description[customer.preferred_language],
        };
        this.commonService.send_notification(
          push_data_for_driver,
          driver_fcm_token.fcm_token,
          data,
        );
        this.commonService.send_notification(
          push_data_for_customer,
          customer_fcm_token.fcm_token,
          data,
        );
      }

      const timeDifference = moment.now().valueOf() - time;
      // Convert the time difference to minutes and seconds
      const minutes = Math.floor(timeDifference / 60000);
      const seconds = Math.floor((timeDifference % 60000) / 1000) + 2;
      if (booking.ride_status === 'reached_at_pickup') {
        if (minutes >= 5) {
          const prices: any = await this.model.vehicle.findOne({
            vehicle_id: new mongoose.Types.ObjectId(booking.vehicle_id),
            is_active: true,
          });

          // Calculate additional minutes beyond the threshold (3 minutes)
          const additionalMinutes = minutes - 5;
          const additionalSeconds = seconds;

          // Calculate total additional chargeable minutes
          const totalMinutes =
            additionalMinutes + (additionalSeconds > 0 ? 1 : 0);

          let totalAdditionalMinutes =
            totalMinutes - booking.last_start_ride_charges_mins;
          // Calculate the additional stop charges
          const additionalLateStartRideCharges =
            totalAdditionalMinutes * prices.stop_charges;
          const stop_charges =
            booking.stop_charges + additionalLateStartRideCharges;

          let add_tax =
            (additionalLateStartRideCharges *
              app_configuration.tax.tax_percentage) /
            100;
          let total_tax = booking.gst + add_tax;
          const total_amount =
            booking.total_amount + additionalLateStartRideCharges + add_tax;
          await this.model.booking.updateOne(
            { _id: booking_id },
            {
              stop_charges: stop_charges,
              total_amount: total_amount,
              last_start_ride_charges_mins: totalMinutes,
              gst: total_tax,
            },
          );
        }
      } else if (booking.ride_status === 'reached_at_stop_1') {
        if (minutes >= 3) {
          const prices: any = await this.model.vehicle.findOne({
            vehicle_id: new mongoose.Types.ObjectId(booking.vehicle_id),
            is_active: true,
          });

          // Calculate additional minutes beyond the threshold (3 minutes)
          const additionalMinutes = minutes - 3;
          const additionalSeconds = seconds;

          // Calculate total additional chargeable minutes
          const totalMinutes =
            additionalMinutes + (additionalSeconds > 0 ? 1 : 0);

          let totalAdditionalMinutes =
            totalMinutes - booking.last_stop_charges_mins;
          // Calculate the additional stop charges
          const additionalLateStartRideCharges =
            totalAdditionalMinutes * prices.stop_charges;

          const stop_charges =
            booking.stop_charges + additionalLateStartRideCharges;
          let add_tax =
            (additionalLateStartRideCharges *
              app_configuration.tax.tax_percentage) /
            100;
          let total_tax = booking.gst + add_tax;
          const total_amount =
            booking.total_amount + additionalLateStartRideCharges + add_tax;
          await this.model.booking.updateOne(
            { _id: booking_id },
            {
              stop_charges: stop_charges,
              total_amount: total_amount,
              last_stop_charges_mins: totalMinutes,
              gst: total_tax,
            },
          );
        }
      } else if (booking.ride_status === 'reached_at_stop_2') {
        if (minutes >= 3) {
          const prices: any = await this.model.vehicle.findOne({
            vehicle_id: new mongoose.Types.ObjectId(booking.vehicle_id),
            is_active: true,
          });

          // Calculate additional minutes beyond the threshold (3 minutes)
          const additionalMinutes = minutes - 3;
          const additionalSeconds = seconds;

          // Calculate total additional chargeable minutes
          const totalMinutes =
            additionalMinutes + (additionalSeconds > 0 ? 1 : 0);

          let totalAdditionalMinutes =
            totalMinutes - booking.last_stop2_charges_mins;
          // Calculate the additional stop charges
          const additionalLateStartRideCharges =
            totalAdditionalMinutes * prices.stop_charges;
          const stop_charges =
            booking.stop_charges + additionalLateStartRideCharges;
          let add_tax =
            (additionalLateStartRideCharges *
              app_configuration.tax.tax_percentage) /
            100;
          let total_tax = booking.gst + add_tax;
          const total_amount =
            booking.total_amount + additionalLateStartRideCharges + add_tax;

          await this.model.booking.updateOne(
            { _id: booking_id },
            {
              stop_charges: stop_charges,
              total_amount: total_amount,
              last_stop2_charges_mins: totalMinutes,
              gst: total_tax,
            },
          );
        }
      }
      const booking_data = await this.model.booking
        .findOne({ _id: booking_id })
        .populate([{ path: 'customer_id' }, { path: 'driver_id' }]);
      let data = {
        customer: customer.socket_id,
        driver: driver.socket_id,
        booking: booking_data,
      };
      return { data: data };
    } catch (error) {
      throw error;
    }
  }

  async CheckCoupon(coupon_id) {
    try {
      let result;
      let coupon_exist = await this.model.coupons.findOne({
        _id: coupon_id,
        status: 'active',
      });
      if (coupon_exist) {
        result = true;
      } else {
        result = false;
      }
      return { data: result };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async findDriversInSameCity(
    pick_up_lat: string,
    pick_up_long: string,
    vehicle_id,
  ) {
    try {
      // Step 1: Reverse Geocode the pickup location to get the city name
      const pickupCity = await this.commonService.reverseGeocode(
        pick_up_lat,
        pick_up_long,
      );
      // Step 2: Find all active drivers
      const drivers = await this.model.drivers.find(
        {
          vehicle_type_id: vehicle_id,
          is_active: true,
          is_block: false,
          is_deleted: false,
          ride_status: 'free',
          status: 'online',
        },
        { latitude: 1, longitude: 1 },
      );
      const driversInSameCity = [];
      // Step 3: Loop through drivers and reverse geocode their lat-long
      for (const driver of drivers) {
        const driverCity = await this.commonService.reverseGeocode(
          driver.latitude,
          driver.longitude,
        );

        if (driverCity === pickupCity) {
          driversInSameCity.push(driver); // Save the driver if in the same city
        }
      }
      let no_of_drivers_available = driversInSameCity.length;
      return no_of_drivers_available;
    } catch (error) {
      console.error('Error finding drivers in the same city:', error);
      throw new HttpException(
        'Error finding drivers in the same city',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async dispatcherBookingList(
    payload: DispatcherGetBookingsDto,
    dispatcher_id: string,
  ) {
    try {
      const query = {
        dispatcher_id: new Types.ObjectId(dispatcher_id),
        ...(payload.status == DispatcherBookingStatus.upcoming && {
          booking_status: {
            $in: [BookingStatus.Accept, BookingStatus.Request, null],
          },
        }),
        ...(payload.status == DispatcherBookingStatus.completed && {
          booking_status: BookingStatus.Completed,
        }),
        ...(payload.status == DispatcherBookingStatus.ongoing && {
          booking_status: BookingStatus.Ongoing,
        }),
      };

      const options = await this.commonService.set_options(
        payload?.pagination,
        payload?.limit,
      );
      const data = await this.model.booking
        .find(
          query,
          {
            booking_id: 1,
            customer_id: 1,
            driver_id: 1,
            booking_status: 1,
            pickup_address: 1,
            drop_address: 1,
            total_amount: 1,
            created_at: 1,
          },
          options,
        )
        .populate([
          { path: 'customer_id', select: 'name' },
          { path: 'driver_id', select: 'name' },
        ]);
      const count = await this.model.booking.countDocuments(query);
      return { data, count };
    } catch (error) {
      console.log(error);
      throw error;
    }
  }

  async scheduledBookingList(payload: DispatcherGetBookingsDto, dispatcher_id) {
    try {
      const query = {
        schedule_date: { $ne: null },
        driver_id: { $ne: null },
        ...(payload.status == DispatcherBookingStatus.upcoming && {
          booking_status: {
            $nin: [BookingStatus.Cancelled, BookingStatus.Failed],
          },
          schedule_date: { $gt: moment().valueOf() },
        }),
        ...(payload.status == DispatcherBookingStatus.completed && {
          booking_status: BookingStatus.Completed,
        }),
        ...(payload.status == DispatcherBookingStatus.ongoing && {
          booking_status: BookingStatus.Accept,
          ride_status: { $ne: null },
        }),
        ...(payload.status == 'assign_by_me' && {
          dispatcher_id: new mongoose.Types.ObjectId(dispatcher_id),
        }),
      };

      const options = await this.commonService.set_options(
        payload?.pagination,
        payload?.limit,
      );
      const data = await this.model.booking
        .find(
          query,
          {
            booking_id: 1,
            customer_id: 1,
            driver_id: 1,
            pickup_address: 1,
            drop_address: 1,
            total_amount: 1,
            created_at: 1,
            schedule_date: 1,
          },
          options,
        )
        .populate([
          { path: 'customer_id', select: 'name' },
          { path: 'driver_id', select: 'name' },
        ]);
      const count = await this.model.booking.countDocuments(query);
      return { data, count };
    } catch (error) {
      console.log(error);
      throw error;
    }
  }

  async dispatchBookingDrivers() {
    try {
      let dispatchbookingDriver = [];
      const currentTime: any = new Date();
      const dispatcher_bookings = await this.model.booking.find({
        booking_status: BookingStatus.Accept,
        schedule_date: { $ne: null },
        dispatcher_id: { $ne: null },
        booking_type: 'schedule',
      });

      for (const booking of dispatcher_bookings) {
        const timeDifference: any = (
          (booking.schedule_date - currentTime) /
          1000 /
          60
        ).toFixed(2); // difference in minutes

        console.log('differ', timeDifference);
        if (timeDifference <= 45) {
          dispatchbookingDriver.push({
            driver_id: booking.driver_id,
          });
        }
      }

      return dispatchbookingDriver;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async startRideAfter5minCharge(
    sent_noti_bookings,
    app_configuration,
    driver_translate_title,
    driver_translate_description,
    customer_translate_title,
    customer_translate_description,
  ) {
    try {
      const currentTime = moment.now().valueOf();
      for (const booking of sent_noti_bookings) {
        const startTime =
          booking.schedule_date &&
            booking.schedule_date > booking.arrived_pickup_loc_at
            ? booking.schedule_date
            : booking.arrived_pickup_loc_at;
        const fiveMinutesAdd = startTime + 5 * 60 * 1000;
        const timeDifference = currentTime - startTime;

        if (
          currentTime >= fiveMinutesAdd &&
          booking.is_waiting_charge_noti_send === false
        ) {
          let driver = await this.model.drivers.findOne({
            _id: booking.driver_id,
          });
          let customer = await this.model.customers.findOne({
            _id: booking.customer_id,
          });
          const customer_fcm_token = await this.model.sessions.findOne({
            user_id: booking.customer_id,
          });
          const driver_fcm_token = await this.model.sessions.findOne({
            user_id: booking.driver_id,
          });

          await this.model.booking.updateOne(
            { _id: booking._id },
            { is_waiting_charge_noti_send: true },
          );
          let push_data_for_driver = {
            title: driver_translate_title[driver.preferred_language],
            message: driver_translate_description[driver.preferred_language],
          };

          let push_data_for_customer = {
            title: customer_translate_title[customer.preferred_language],
            message:
              customer_translate_description[customer.preferred_language],
          };
          let data = {
            type: 'waiting_charge',
            title: customer_translate_title[customer.preferred_language],
            body: customer_translate_description[customer.preferred_language],
          };
          this.commonService.send_notification(
            push_data_for_driver,
            driver_fcm_token.fcm_token,
            data,
          );
          this.commonService.send_notification(
            push_data_for_customer,
            customer_fcm_token.fcm_token,
            data,
          );
        }
        // Convert the time difference to minutes and seconds
        const minutes = Math.floor(timeDifference / 60000);
        const seconds = Math.floor((timeDifference % 60000) / 1000) + 1;

        if (minutes >= 5) {
          // Calculate additional minutes beyond the threshold (3 minutes)
          const additionalMinutes = minutes - 5;
          const additionalSeconds = seconds;
          const totalMinutes =
            additionalMinutes + (additionalSeconds > 0 ? 1 : 0);
          let totalAdditionalMinutes =
            totalMinutes - booking.last_start_ride_charges_mins;
          // Calculate the additional stop charges
          const config = await this.model.appConfiguration.findOne();
          const additionalLateStartFromStop =
            totalAdditionalMinutes * Number(booking?.waiting_charge_per_min);
          let commission_percentage = 0;
          if (booking?.request_type == 'intercity') {
            commission_percentage =
              Number(booking?.intercity_commision_percentage) || 0;
          } else {
            commission_percentage = Number(booking?.commission_percentage) || 0;
          }
          const base_fare =
            booking?.base_fee +
            (Number(booking?.return_trip_charges) || 0) +
            (Number(booking?.night_stay_charges) || 0);
          const stop_charges =
            Number(booking?.stop_charges) + Number(additionalLateStartFromStop);
          let app_commission = this.commonService.calculatePlatformCommission(
            base_fare + stop_charges,
            {
              app_commission_value: booking?.app_commission_value,
              app_commission_unit: booking?.app_commission_unit,
            },
          );
          let commission_amount =
            ((base_fare + stop_charges) * commission_percentage) / 100;
          let payout_amount = base_fare + stop_charges - commission_amount;
          let commission_gst_amount =
            commission_amount *
            ((Number(config?.tax?.commission_tax_percentage) || 0) / 100);
          let payout_gst_amount =
            payout_amount *
            ((Number(config?.tax?.payout_tax_percentage) || 0) / 100);
          let add_tax = commission_gst_amount + payout_gst_amount;
          let total_tax = add_tax;
          const total_amount =
            Number(booking.total_amount) -
            (Number(booking?.gst) || 0) -
            (Number(booking?.app_commission) || 0) +
            (Number(app_commission) || 0) +
            (Number(additionalLateStartFromStop) || 0) +
            (Number(total_tax) || 0);
          await this.model.booking.updateOne(
            { _id: booking._id },
            {
              stop_charges: stop_charges,
              total_amount: total_amount,
              last_start_ride_charges_mins: totalMinutes,
              gst: total_tax,
              commission_gst_amount: commission_gst_amount,
              payout_gst_amount: payout_gst_amount,
              app_commission: app_commission,
            },
          );
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async stop1After3minCharge(
    sent_noti_stop1_bookings,
    app_configuration,
    driver_translate_title,
    driver_translate_description,
    customer_translate_title,
    customer_translate_description,
  ) {
    try {
      for (const booking of sent_noti_stop1_bookings) {
        const threeMinutesAdd = booking.arrived_at_stop_1 + 3 * 60 * 1000;
        if (
          moment().valueOf() >= threeMinutesAdd &&
          booking.is_stop1_charge_noti_send === false
        ) {
          let driver = await this.model.drivers.findOne({
            _id: booking.driver_id,
          });
          let customer = await this.model.customers.findOne({
            _id: booking.customer_id,
          });
          const customer_fcm_token = await this.model.sessions.findOne({
            user_id: booking.customer_id,
          });
          const driver_fcm_token = await this.model.sessions.findOne({
            user_id: booking.driver_id,
          });
          await this.model.booking.updateOne(
            { _id: booking._id },
            { is_stop1_charge_noti_send: true },
          );
          let push_data_for_driver = {
            title: driver_translate_title[driver.preferred_language],
            message: driver_translate_description[driver.preferred_language],
          };

          let push_data_for_customer = {
            title: customer_translate_title[customer.preferred_language],
            message:
              customer_translate_description[customer.preferred_language],
          };
          let data = {
            type: 'waiting_charge',
            title: customer_translate_title[customer.preferred_language],
            body: customer_translate_description[customer.preferred_language],
          };
          this.commonService.send_notification(
            push_data_for_driver,
            driver_fcm_token.fcm_token,
            data,
          );
          this.commonService.send_notification(
            push_data_for_customer,
            customer_fcm_token.fcm_token,
            data,
          );
        }
        const timeDifference =
          moment.now().valueOf() - booking.arrived_at_stop_1;

        // Convert the time difference to minutes and seconds
        const minutes = Math.floor(timeDifference / 60000);
        const seconds = Math.floor((timeDifference % 60000) / 1000) + 1;

        if (minutes >= 3) {
          const additionalMinutes = minutes - 3;
          const additionalSeconds = seconds;

          const totalMinutes =
            additionalMinutes + (additionalSeconds > 0 ? 1 : 0);

          let totalAdditionalMinutes =
            totalMinutes - booking.last_stop_charges_mins;

          const config = await this.model.appConfiguration.findOne();
          const additionalLateStartFromStop =
            totalAdditionalMinutes * Number(booking?.waiting_charge_per_min);
          let commission_percentage = 0;
          if (booking?.request_type == 'intercity') {
            commission_percentage = Number(
              booking?.intercity_commision_percentage,
            );
          } else {
            commission_percentage = Number(booking?.commission_percentage);
          }
          const base_fare =
            booking?.base_fee +
            (Number(booking?.return_trip_charges) || 0) +
            (Number(booking?.night_stay_charges) || 0);
          const stop_charges =
            booking?.stop_charges + additionalLateStartFromStop;
          let app_commission = this.commonService.calculatePlatformCommission(
            base_fare + stop_charges,
            {
              app_commission_value: booking?.app_commission_value,
              app_commission_unit: booking?.app_commission_unit,
            },
          );
          let commission_amount =
            ((base_fare + stop_charges) * commission_percentage) / 100;
          let payout_amount = base_fare + stop_charges - commission_amount;
          let commission_gst_amount =
            commission_amount *
            ((Number(config?.tax?.commission_tax_percentage) || 0) / 100);
          let payout_gst_amount =
            payout_amount *
            ((Number(config?.tax?.payout_tax_percentage) || 0) / 100);
          let add_tax = commission_gst_amount + payout_gst_amount;
          let total_tax = add_tax;
          const total_amount =
            Number(booking.total_amount) -
            (Number(booking?.gst) || 0) -
            (Number(booking?.app_commission) || 0) +
            (Number(app_commission) || 0) +
            (Number(additionalLateStartFromStop) || 0) +
            (Number(total_tax) || 0);
          await this.model.booking.updateOne(
            { _id: booking._id },
            {
              stop_charges: stop_charges,
              total_amount: total_amount,
              last_start_ride_charges_mins: totalMinutes,
              gst: total_tax,
              commission_gst_amount: commission_gst_amount,
              payout_gst_amount: payout_gst_amount,
              app_commission: app_commission,
            },
          );
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async stop2After3minCharge(
    sent_noti_stop2_bookings,
    app_configuration,
    driver_translate_title,
    driver_translate_description,
    customer_translate_title,
    customer_translate_description,
  ) {
    try {
      for (const booking of sent_noti_stop2_bookings) {
        const threeMinutesAdd = booking.arrived_at_stop_2 + 3 * 60 * 1000;
        if (
          moment().valueOf() >= threeMinutesAdd &&
          booking.is_stop2_charge_noti_send === false
        ) {
          let driver = await this.model.drivers.findOne({
            _id: booking.driver_id,
          });
          let customer = await this.model.customers.findOne({
            _id: booking.customer_id,
          });
          const customer_fcm_token = await this.model.sessions.findOne({
            user_id: booking.customer_id,
          });
          const driver_fcm_token = await this.model.sessions.findOne({
            user_id: booking.driver_id,
          });
          await this.model.booking.updateOne(
            { _id: booking._id },
            { is_stop2_charge_noti_send: true },
          );
          let push_data_for_driver = {
            title: driver_translate_title[driver.preferred_language],
            message: driver_translate_description[driver.preferred_language],
          };

          let push_data_for_customer = {
            title: customer_translate_title[customer.preferred_language],
            message:
              customer_translate_description[customer.preferred_language],
          };
          let data = {
            type: 'waiting_charge',
            title: customer_translate_title[customer.preferred_language],
            body: customer_translate_description[customer.preferred_language],
          };
          this.commonService.send_notification(
            push_data_for_driver,
            driver_fcm_token.fcm_token,
            data,
          );
          this.commonService.send_notification(
            push_data_for_customer,
            customer_fcm_token.fcm_token,
            data,
          );
        }
        const timeDifference =
          moment.now().valueOf() - booking.arrived_at_stop_2;
        // Convert the time difference to minutes and seconds
        const minutes = Math.floor(timeDifference / 60000);
        const seconds = Math.floor((timeDifference % 60000) / 1000) + 1;
        if (minutes >= 3) {
          const additionalMinutes = minutes - 3;
          const additionalSeconds = seconds;

          const totalMinutes =
            additionalMinutes + (additionalSeconds > 0 ? 1 : 0);

          let totalAdditionalMinutes =
            totalMinutes - booking.last_stop2_charges_mins;
          // Calculate the additional stop charges
          const config = await this.model.appConfiguration.findOne();
          const additionalLateStartFromStop =
            totalAdditionalMinutes * Number(booking?.waiting_charge_per_min);
          let commission_percentage = 0;
          if (booking?.request_type == 'intercity') {
            commission_percentage = Number(
              booking?.intercity_commision_percentage,
            );
          } else {
            commission_percentage = Number(booking?.commission_percentage);
          }
          const base_fare =
            booking?.base_fee +
            (Number(booking?.return_trip_charges) || 0) +
            (Number(booking?.night_stay_charges) || 0);
          const stop_charges =
            booking?.stop_charges + additionalLateStartFromStop;
          let app_commission = this.commonService.calculatePlatformCommission(
            base_fare + stop_charges,
            {
              app_commission_value: booking?.app_commission_value,
              app_commission_unit: booking?.app_commission_unit,
            },
          );
          let commission_amount =
            ((base_fare + stop_charges) * commission_percentage) / 100;
          let payout_amount = base_fare + stop_charges - commission_amount;
          let commission_gst_amount =
            commission_amount *
            ((Number(config?.tax?.commission_tax_percentage) || 0) / 100);
          let payout_gst_amount =
            payout_amount *
            ((Number(config?.tax?.payout_tax_percentage) || 0) / 100);
          let add_tax = commission_gst_amount + payout_gst_amount;
          let total_tax = add_tax;
          const total_amount =
            Number(booking.total_amount) -
            (Number(booking?.gst) || 0) -
            (Number(booking?.app_commission) || 0) +
            (Number(app_commission) || 0) +
            (Number(additionalLateStartFromStop) || 0) +
            (Number(total_tax) || 0);
          await this.model.booking.updateOne(
            { _id: booking._id },
            {
              stop_charges: stop_charges,
              total_amount: total_amount,
              last_start_ride_charges_mins: totalMinutes,
              gst: total_tax,
              commission_gst_amount: commission_gst_amount,
              payout_gst_amount: payout_gst_amount,
              app_commission: app_commission,
            },
          );
        }
      }
    } catch (error) {
      throw error;
    }
  }

  private async checkIfRideIsOnWay(driver: any, booking: any): Promise<boolean> {
    try {
      const apiKey = process.env.GOOGLEAPIKEY;
      if (!apiKey) return true;

      const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${driver.latitude},${driver.longitude}&destination=${driver.go_to_lat},${driver.go_to_long}&key=${apiKey}`;
      const response = await axios.get(url);
      const data = response.data;

      if (data.status !== 'OK' || !data.routes.length) return false;

      const polylinePoints = data.routes[0].overview_polyline.points;
      const routePoints = polyline.decode(polylinePoints);

      const routeLine = turf.lineString(routePoints.map((p) => [p[1], p[0]]));

      const pickupPoint = turf.point([
        Number(booking.pickup_long),
        Number(booking.pickup_lat),
      ]);
      const dropPoint = turf.point([
        Number(booking.drop_long),
        Number(booking.drop_lat),
      ]);

      const pickupDistance = turf.pointToLineDistance(pickupPoint, routeLine, {
        units: 'kilometers',
      });
      console.log("pickupDistanceeeeeee", pickupDistance)
      if (pickupDistance > 5) return false;

      const dropDistance = turf.pointToLineDistance(dropPoint, routeLine, {
        units: 'kilometers',
      });
      console.log("dropDistanceeeeeee", dropDistance)
      if (dropDistance > 5) return false;

      const destPoint = turf.point([
        Number(driver.go_to_long),
        Number(driver.go_to_lat),
      ]);
      const distPickupToDest = turf.distance(pickupPoint, destPoint);
      const distDropToDest = turf.distance(dropPoint, destPoint);


      if (distDropToDest >= distPickupToDest) return false;


      return true;
    } catch (error) {
      console.error('Error in checkIfRideIsOnWay:', error);
      return true;
    }
  }
}
