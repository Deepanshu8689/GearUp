import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { DbService } from 'src/db/db.service';
import * as moment from 'moment';
import mongoose from 'mongoose';
import * as path from 'path';
import * as fs from 'fs';
import * as Handlebars from 'handlebars';
import {
  DocumentDetailDto,
  DriverStatusDto,
  EditCommission,
  GetPaginationDto,
  RefferalsDriverListingDto,
  ReviewDto,
  SetAlternateVehicleOptionsDto,
  SetDocExpiryDateDto,
  UpdateLicenceDto,
  vehicleDetailDto,
} from './dto/driver.dto';
import { EnableGoToDto } from './dto/go-to-destination.dto';
import { CommonService } from 'src/common/common.service';
import * as mongosse from 'mongoose';
import { DriverAggregation } from './driver.aggregation';
import { CustomerAggregation } from 'src/customer/customer.aggreagtion';
import { AuthService } from 'src/auth/auth.service';
import { BookingStatus, RequestType } from 'src/booking/schema/booking.schema';
import { Payment_type } from 'src/payment/schema/payment.schema';
import { DocumentStatus } from 'src/documents-type/schema/document-type.schema';
import { Socket, Server } from 'socket.io';
import { WebSocketServer, WebSocketGateway } from '@nestjs/websockets';
import { Phase } from './schema/location-logs.schema';
import { BookingService } from 'src/booking/booking.service';
import { ServiceTypeForDrivers } from 'src/fleet/schema/fleet.schema';
import { ServiceType } from './schema/driver.schema';
import { Types } from 'mongoose';
import { StripeService } from 'src/common/helpers/stripe.service';
import { CreateBookingService } from 'src/booking/create.booking.service';
import { WalletType } from 'src/wallet/schema/wallet.schema';
import { PayoutType } from 'src/configuration/schema/app-configuration.schema';
import { BookingActivites } from 'src/activity/activity-Schema';

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
@Injectable()
export class DriverService {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly model: DbService,
    private readonly commonService: CommonService,
    private readonly driverAggregation: DriverAggregation,
    private readonly customerAggragation: CustomerAggregation,
    private readonly authService: AuthService,
    private readonly bookingService: BookingService,
  ) { }
  async update_driver_location(user_id: string, payload) {
    try {
      await this.model.drivers.updateOne(
        { _id: new mongosse.Types.ObjectId(user_id) },
        {
          latitude: payload.latitude,
          longitude: payload.longitude,
          heading: payload.heading,
        },
      );
      const data = await this.model.drivers.findOne({
        _id: new mongosse.Types.ObjectId(user_id),
      });
      return data;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async getDriverDistanceLogs(
    driverId: string,
    adminTimezone: string = 'Asia/Calcutta',
  ) {
    const logs: any = await this.model.DriverLocationLogs.find({
      driver_id: driverId,
    })
      .populate('ride_id')
      .lean();

    if (!logs.length) {
      return {
        message: 'No logs found for this driver',
        data: [],
      };
    }

    const grouped: Record<
      string,
      {
        date: number;
        logs: any[];
        totals: {
          on_ride: number;
          idle: number;
          going_to_pickup: number;
          total: number;
          on_ride_time: number;
          idle_time: number;
          going_to_pickup_time: number;
          total_time: number;
        };
      }
    > = {};

    for (const log of logs) {
      log.time =
        typeof log.start_time === 'number' && typeof log.end_time === 'number'
          ? log.end_time - log.start_time
          : 0;
      const date = moment
        .utc(log.start_time)
        .tz(adminTimezone)
        .startOf('day')
        .valueOf();

      if (!grouped[date]) {
        grouped[date] = {
          date,
          logs: [],
          totals: {
            on_ride: 0,
            idle: 0,
            going_to_pickup: 0,
            total: 0,
            on_ride_time: 0,
            idle_time: 0,
            going_to_pickup_time: 0,
            total_time: 0,
          },
        };
      }

      const phase = log.phase || Phase?.IDLE;
      const distance = typeof log.distance === 'number' ? log.distance : 0;
      const time =
        typeof log.start_time === 'number' && typeof log.end_time === 'number'
          ? log.end_time - log.start_time
          : 0;

      grouped[date].logs.push({
        ...log,
        distance,
        phase,
        local_date: date,
      });

      if (phase === 'on_ride') {
        grouped[date].totals.on_ride += distance;
        grouped[date].totals.on_ride_time += time;
      } else if (phase === 'going_to_pickup') {
        grouped[date].totals.going_to_pickup += distance;
        grouped[date].totals.going_to_pickup_time += time;
      } else {
        grouped[date].totals.idle += distance;
        grouped[date].totals.idle_time += time;
      }

      grouped[date].totals.total += distance;
      grouped[date].totals.total_time += time;
    }

    const result = Object.values(grouped).sort(
      (a, b) => moment(b.date).valueOf() - moment(a.date).valueOf(),
    );

    return {
      message: 'Driver logs fetched successfully',
      data: result,
    };
  }

  async set_vehicle_details(body: vehicleDetailDto, payload, req) {
    try {
      const { user_id } = payload;

      const driver = await this.model.drivers.findOne({
        _id: payload.user_id,
      });

      const add = await this.model.vehicle_detail.create({
        name: body.name,
        model: body.model,
        color: body.color,
        number: body.number,
        vehicle_id: body.vehicle_id,
        driver_id: user_id,
        child_seat_availabilty: body.child_seat_availabilty,
        wheel_chair_availabilty: body.wheel_chair_availabilty,
        vehicle_registration_image: body.vehicle_registration_image,
        vehicle_insurance_image: body.vehicle_insurance_image,
        status: 'requested',
        vin: body?.vin,
        vehicle_manufacture_id: body?.vehicle_manufacture_id
      });

      if (driver?.email) {
        this.authService.SentWelcomeMailToDriver(
          req,
          driver.name,
          driver.email,
          driver,
        );
      }

      const alreadyDriverHaveVehicles = await this.model.vehicle_detail.find({ _id: { $ne: add._id }, driver_id: user_id });

      // Deactivate all other vehicles for this driver
      const updatedVehicleDetails = await this.model.vehicle_detail.updateMany(
        {
          _id: { $ne: add._id },
          driver_id: user_id,
        },
        {
          status: 'deactive',
        },
      );

      const vehicle_type = await this.model.vehicleType.findOne({
        _id: body.vehicle_id,
      });

      let add_history = {
        driver_id: user_id,
        vehicle_detail_id: add._id,
        description: 'Add new vehicle',
        created_at: Date.now(),
        vehicle_name: body?.name,
        vehicle_number: body?.number,
        vehicle_type: vehicle_type?.vehicle_type,
      };

      await this.model.docsUpdateHistory.create(add_history);

      const driverUpdateObj: any = {
        set_up_vehicle: true,
        set_up_documents: true,
        vehicle_type_id: body.vehicle_id,
        updated_at: moment().valueOf(),
        is_approved: null,
        status: 'offline',
        alternate_vehicle_types: []
      };

      console.log("alreadyDriverHaveVehicles", alreadyDriverHaveVehicles)

      if ((alreadyDriverHaveVehicles && alreadyDriverHaveVehicles?.length > 0) || driver?.set_up_vehicle) {
        driverUpdateObj.is_doc_update = true;
      } else {
        driverUpdateObj.is_doc_update = false;
      }

      console.log('Updating user.', driverUpdateObj);

      await this.model.drivers.updateOne(
        { _id: payload.user_id },
        driverUpdateObj,
        { upsert: true },
      );

      const language = this.commonService.getUserLanguage(req, driver);
      const key = 'vehicle_detail_add';
      const localization = await this.commonService.localization(language, key);

      return {
        message:
          localization?.[language] || 'Vehicle details added successfully',
      };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async getAllRefferalAvailDriversListing(
    dto: RefferalsDriverListingDto
  ) {

    try {

      const {
        page = 1,
        limit = 10,
        search = ""
      } = dto;

      const skip = (Number(page || 1) - 1) * Number(limit || 10);

      const allRefferals = await this.model.wallet.aggregate([
        {
          $match: {
            $or: [
              { wallet_type: WalletType.FromDriverRefer },
              { wallet_type: WalletType.ForOwnerRefer, driver_id: { $ne: null } }
            ]
          }
        },
        {
          $lookup: {
            from: "drivers",
            localField: "driver_id",
            foreignField: "_id",
            as: "driver"
          }
        },
        {
          $unwind: {
            path: "$driver",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $project: {
            _id: 1,
            name: "$driver.name",
            email: "$driver.email",
            phone: "$driver.phone",
            country_code: "$driver.country_code",
            amount: 1,
            created_at: 1
          }
        },
        {
          $sort: {
            _id: -1
          }
        },
        {
          $skip: skip
        },
        {
          $limit: Number(limit || 10)
        }
      ]);

      return {
        data: allRefferals,
        message: "Refferals fetched successfully."
      }

    } catch (error) {

      throw error;

    }

  }

  async set_document_details(body: DocumentDetailDto, payload, req) {
    try {
      if (payload.scope === 'driver') {
        const document_already_set = await this.model.documentsDetails.findOne({
          vehicle_detail_id: body.vehicle_detail_id,
        });
        //if document already set then update document detail otherwise add document deail
        if (document_already_set) {
          await this.model.documentsDetails.updateOne(
            { _id: document_already_set._id },
            {
              vehicle_insurance_image: body.vehicle_insurance_image,
              vehicle_registration_image: body.vehicle_registration_image,
            },
          );
          let language = req.headers['language'] || 'english';
          const key = 'document_update';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          return { message: localization[language] };
        } else {
          await this.model.documentsDetails.create({
            vehicle_detail_id: body.vehicle_detail_id,
            vehicle_insurance_image: body.vehicle_insurance_image,
            vehicle_registration_image: body.vehicle_registration_image,
            driver_id: payload.user_id,
          });
          await this.model.drivers.updateOne(
            { _id: payload.user_id },
            { set_up_documents: true },
          );
          let language = req.headers['language'] || 'english';
          const key = 'document_add';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          return { message: localization[language] };
        }
      } else {
        throw new HttpException(
          { error_code: 'unauthorized', error_description: 'unauthorized' },
          HttpStatus.UNAUTHORIZED,
        );
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }
  async get_all_vehicle(user_id: string, req) {
    try {
      const driver = await this.model.drivers.findById(user_id);
      if (!driver) return { data: [] };

      const time = driver.timeZone ? moment().tz(driver.timeZone) : moment();

      const serviceTypeOfDriver: ServiceType = driver.driver_service_type;

      /* =====================================================
       * FREELANCE DRIVER
       * ===================================================== */
      if (serviceTypeOfDriver === ServiceType.FREELANCE) {
        const allVehicles = await this.model.vehicle_detail.aggregate([
          {
            $match: {
              driver_id: driver._id,
            },
          },
          {
            $lookup: {
              from: 'vehicle_types',
              localField: 'vehicle_id',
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
        ]);

        return { data: allVehicles };
      }

      /* =====================================================
       * SALARIED DRIVER
       * ===================================================== */
      const assignments = await this.model.VehicleAssignment.find({
        driver_id: driver._id,
        isActive: true,
        isDeleted: false,
      });

      if (!assignments.length) {
        return { data: [] };
      }

      let activeVehicleDetailId: Types.ObjectId | null = null;

      for (const a of assignments) {
        let isAvailable = false;

        switch (a.assignment_type) {
          case 'permanent':
            isAvailable = true;
            break;

          case 'time_slot': {
            const currentMins = time.hours() * 60 + time.minutes();
            const [sh, sm] = a.start_time.split(':').map(Number);
            const [eh, em] = a.end_time.split(':').map(Number);
            const startMins = sh * 60 + sm;
            const endMins = eh * 60 + em;

            isAvailable =
              startMins <= endMins
                ? currentMins >= startMins && currentMins <= endMins
                : currentMins >= startMins || currentMins <= endMins;
            break;
          }

          case 'week_days': {
            const dayName = time.format('dddd').toUpperCase();
            const rule = a.weekdays?.find(
              (w) => w.day?.toUpperCase() === dayName,
            );

            if (rule) {
              const slots = this.commonService.normalizeTimeSlots(
                rule.time_slots,
              );

              for (const slot of slots) {
                const s = moment
                  .tz(slot.start_time, 'HH:mm', driver.timeZone)
                  .valueOf();
                const e = moment
                  .tz(slot.end_time, 'HH:mm', driver.timeZone)
                  .valueOf();

                if (time.valueOf() >= s && time.valueOf() <= e) {
                  isAvailable = true;
                  break;
                }
              }
            }
            break;
          }

          case 'date_range': {
            const start = moment(a.start_date_time).valueOf();
            const end = moment(a.end_date_time).valueOf();

            if (time.valueOf() >= start && time.valueOf() <= end) {
              isAvailable = true;
            }
            break;
          }
        }

        if (isAvailable) {
          activeVehicleDetailId = new Types.ObjectId(a.vehicle_detail_id);
          break;
        }
      }

      const assignedVehicleDetailIds = assignments.map(
        (a) => a.vehicle_detail_id,
      );

      const allVehicles = await this.model.vehicle_detail.aggregate([
        {
          $match: {
            _id: { $in: assignedVehicleDetailIds },
          },
        },
        {
          $lookup: {
            from: 'vehicle_types',
            localField: 'vehicle_id',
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
      ]);

      const finalList = allVehicles.map((v) => ({
        ...v,
        status:
          String(v._id) === String(activeVehicleDetailId)
            ? 'active'
            : 'deactive',
      }));

      return { data: finalList };
    } catch (error) {
      console.error('get_all_vehicle error:', error);
      throw error;
    }
  }

  async getAcceptanceRateDatas(driverId: string) {
    try {
      const last100Requests = await this.model.booking.aggregate([
        {
          $match: {
            driver_id: new Types.ObjectId(driverId),
            booking_status: {
              $in: ["requested", "accepted", "completed", "cancelled"]
            }
          }
        },
        {
          $sort: { created_at: -1 }
        },
        {
          $limit: 100
        }
      ]);

      const totalRequests = last100Requests.length;

      const accepted = last100Requests.filter(
        (b) =>
          b.booking_status === "accepted" ||
          b.booking_status === "completed"
      ).length;

      const rejected = last100Requests.filter(
        (b) =>
          b.booking_status === "cancelled" &&
          b.cancelled_by === "driver"
      ).length;

      const acceptanceRate =
        totalRequests > 0
          ? Number(((accepted / totalRequests) * 100).toFixed(2))
          : 0;

      return {
        acceptance_rate: acceptanceRate,
        total_requests: totalRequests,
        accepted,
        rejected
      };
    } catch (error) {
      throw error;
    }
  }

  async getAcceptanceRateData(driverId: string) {
    try {

      // 1️⃣ Fetch last 100 booking notifications (requests)
      const notifications = await this.model.booking_notifications.aggregate([
        {
          $match: {
            driver_ids: driverId?.toString(),
          },
        },
        { $sort: { created_at: -1 } },
        { $limit: 100 },
        {
          $project: {
            booking_id: 1,
          },
        },
      ]);

      const totalRequests = notifications.length;

      // Early return if no data
      if (totalRequests === 0) {
        return {
          total_requests: 0,
          accepted: 0,
          declined: 0,
          acceptance_rate: 0,
          last_10_requests: {
            total: 0,
            accepted: 0,
            acceptance_rate: 0,
          },
          previous_10_requests: {
            total: 0,
            accepted: 0,
            acceptance_rate: 0,
          },
          accepted_last_10: 0,
          trend: "stable",
          difference: 0,
        }
      }

      const bookingIds = notifications.map(n => n.booking_id);
      const driverObjectId = new Types.ObjectId(driverId);

      // 2️⃣ Accepted bookings among last 100
      const acceptedLast100 = await this.model.declined_bookings.countDocuments({
        booking_id: { $in: bookingIds },
        driver_id: driverObjectId,
        status: "accepted",
      });

      const declinedLast100 = totalRequests - acceptedLast100;

      const acceptanceRateLast100 = Number(
        ((acceptedLast100 / totalRequests) * 100).toFixed(2)
      );

      // 3️⃣ Split last 10 and previous 10
      const last10 = notifications.slice(0, 10);
      const previous10 = notifications.slice(10, 20);

      const getStats = async (rides: any[]) => {
        const ids = rides.map(r => r.booking_id);

        if (ids.length === 0) {
          return {
            total: 0,
            accepted: 0,
            acceptance_rate: 0,
          };
        }

        const accepted = await this.model.declined_bookings.countDocuments({
          booking_id: { $in: ids },
          driver_id: driverObjectId,
          status: "accepted",
        });

        return {
          total: ids.length,
          accepted,
          acceptance_rate: Number(
            ((accepted / ids.length) * 100).toFixed(2)
          ),
        };
      };

      const last10Stats = await getStats(last10);
      const previous10Stats = await getStats(previous10);

      // 4️⃣ Trend calculation
      let trend: "increase" | "decrease" | "stable" = "stable";

      if (last10Stats.acceptance_rate > previous10Stats.acceptance_rate) {
        trend = "increase";
      } else if (last10Stats.acceptance_rate < previous10Stats.acceptance_rate) {
        trend = "decrease";
      }

      return {
        acceptance_rate: acceptanceRateLast100,
        total_requests: totalRequests,
        accepted: acceptedLast100,
        rejected: declinedLast100,
        last_10_requests: last10Stats,
        previous_10_requests: previous10Stats,
        accepted_last_10: last10Stats.accepted,
        trend,
        difference: Number(
          (last10Stats.acceptance_rate -
            previous10Stats.acceptance_rate).toFixed(2)
        )
      };
    } catch (error) {
      throw error;
    }
  }



  async get_document_detail(user_id: string, req) {
    try {
      const data = await this.model.documentsDetails.findOne({
        driver_id: user_id,
      });
      if (data) {
        return { data: data };
      } else {
        let language = req.headers['language'] || 'english';
        const key = 'not_found';
        const localization = await this.commonService.localization(
          language,
          key,
        );

        throw new HttpException(
          {
            error_code: localization?.[language],
            error_description: localization?.[language],
          },
          HttpStatus.UNAUTHORIZED,
        );
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async get_vehicle_detail(vehicle_id, req) {
    try {
      console.log('vehicle_id', vehicle_id);

      let data = await this.model.vehicle_detail.aggregate([
        {
          $match: { _id: new mongoose.Types.ObjectId(vehicle_id) },
        },
        {
          $lookup: {
            from: 'vehicle_types',
            localField: 'vehicle_id',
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
      ]);

      console.log('data', data);

      data = data?.[0];

      if (data) {
        return { data: data };
      } else {
        let language = req.headers['language'] || 'english';
        const key = 'not_found';
        const localization = await this.commonService.localization(
          language,
          key,
        );

        throw new HttpException(
          {
            error_code: localization[language],
            error_description: localization[language],
          },
          HttpStatus.NOT_FOUND,
        );
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async sos(id: string) {
    try {
      let drivers = await this.model.drivers.find({
        _id: { $ne: id },
        is_active: true,
      });

      const currentDriver = await this.model.drivers.findOne({
        _id: id,
      });

      console.log('Current Driver ---->', currentDriver);

      const driverLocation = await this.commonService.getPlaceNameByCoords(
        currentDriver?.latitude,
        currentDriver?.longitude,
      );

      console.log('Driver Location ---->', driverLocation);
      console.log('Drivers ---->', drivers);

      this.send_sos_alert_email(
        currentDriver?.latitude,
        currentDriver?.longitude,
        currentDriver?.name,
        driverLocation,
      );

      for (const driver of drivers) {
        let distance_in_radius =
          await this.commonService.calculate_radius_distance(
            currentDriver?.latitude,
            currentDriver?.longitude,
            driver?.latitude,
            driver?.longitude,
          );

        if (distance_in_radius <= 1) {
          console.log('Driver Location ---->', driverLocation);
          console.log('Driver ---->', driver);

          const fcm_token = await this.commonService.fetch_fcm_token(
            driver?._id?.toString(),
          );

          const title = `Driver SOS Alert!`;
          const description = `Driver ${currentDriver?.name} has triggered a SOS alert. Please reach to the driver on ${driverLocation} as soon as possible.`;

          for (const fcmTokens of fcm_token) {
            let pushData = {
              title: title,
              message: description,
            };

            let data_push = {
              type: 'sos_alert',
              driver: driver,
              title: title,
              body: description,
            };

            await this.commonService.send_notification(
              pushData,
              fcmTokens?.fcm_token,
              data_push,
            );
          }
        }
      }

      return {
        message: 'SOS Alert Triggered Successfully',
      };
    } catch (error) {
      throw error;
    }
  }

  async send_sos_alert_email(
    latitude: string,
    longitude: string,
    driverName: string,
    address: string,
  ) {
    try {
      const config = await this.model.appConfiguration.findOne();

      const email = config?.support?.email;

      const currentDir = __dirname;

      const cabAppDir = path.resolve(currentDir, '../../');
      console.log('hello', cabAppDir);

      let file_path = path.join(
        __dirname,
        '../../dist/email-template/sos-alert.hbs',
      );

      console.log('file_path', file_path);
      let html = fs.readFileSync(file_path, { encoding: 'utf-8' });

      // Compile the template
      const template = Handlebars.compile(html);
      const data = {
        latitude: latitude,
        longitude: longitude,
        driverName: driverName,
        address: address,
      };
      const htmlToSend = template(data);

      console.log('hello2');
      const mailData = {
        to: email,
        subject: `SOS Alert! | Utrav`,
        html: htmlToSend,
      };

      const mail = await await this.commonService.sendmail(
        mailData.to,
        mailData.subject,
        null,
        mailData.html,
      );
    } catch (error) {
      console.log(
        'Error occured in sending sos alert email to admin ------',
        error,
      );
    }
  }

  async go_online(id: string, body: DriverStatusDto, req) {
    try {
      let language = req.headers['language'] || 'english';
      const key = 'status_update_successfully';
      const localization = await this.commonService.localization(language, key);
      const config = await this.model.appConfiguration.findOne({});
      const driver = await this.model.drivers.findOne({ _id: id });
      const addOneDay = moment(driver.pending_submit_cash_upated_at)
        .add(1, 'day')
        .valueOf();
      const current_time = moment.now().valueOf();

      await this.commonService.updateDriverLocationLogs(id);

      const haveActiveSubscription =
        await this.commonService.checkHaveActiveSubscription(
          driver?._id?.toString(),
        );

      const isDriverHaveActiveVehicle =
        await this.commonService.isDriverHaveActiveVehicle(
          driver?._id?.toString(),
        );

      if (
        config?.payout_mode === 'IMMEDIATE' &&
        driver.pending_submit_cash > 0
      ) {
        throw new HttpException(
          {
            error_code: 'AMOUNT_PENDING',
            error_description: 'AMOUNT_PENDING',
          },
          HttpStatus.BAD_REQUEST,
        );
      } else if (driver.pending_submit_cash > 0 && current_time >= addOneDay) {
        throw new HttpException(
          {
            error_code: 'AMOUNT_PENDING',
            error_description: 'AMOUNT_PENDING',
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      else if (!isDriverHaveActiveVehicle && body.status == 'online') {
        throw new HttpException(
          {
            error_code: "You don't have an active vehicle at this time.",
            error_description: "You don't have an active vehicle at this time.",
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      else if (
        config?.payout_type?.length === 1 &&
        config?.payout_type.includes(PayoutType.SUBSCRIPTION) &&
        driver?.driver_service_type === ServiceType.FREELANCE &&
        !haveActiveSubscription?.isAvailable &&
        body.status == 'online'
      ) {
        throw new HttpException(
          {
            error_code: 'SUBSCRIPTION_NOT_ACTIVE',
            error_description: 'SUBSCRIPTION_NOT_ACTIVE',
          },
          HttpStatus.BAD_REQUEST,
        );
      } else {
        await this.model.drivers.updateOne(
          { _id: id },
          { status: body.status },
        );
        return { message: localization[language] };
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async changeServiceTypeForDrivers(
    fleet_id: string,
    serviceType: string[],
  ) {
    try {
      return await this.commonService.changeServiceTypeForDrivers(
        fleet_id,
        serviceType,
      );
    } catch (error) {
      throw error;
    }
  }

  async FindAllwithStatus(body, req: any) {
    try {
      let options = await this.commonService.set_options(body.page, body.limit);

      let data_to_aggregate;

      const match: any = {
        created_at: {
          $gte: parseInt(body.start_date) || 0,
          $lte: parseInt(body.end_date) || Infinity,
        },
      };

      if (req?.fleet_id) {
        match.fleet_id = req?.fleet_id;
      }

      if (body.status === 'active') {
        data_to_aggregate = [
          await this.driverAggregation._drivermatch(match),
          await this.driverAggregation.booking_count_lookup(),
          await this.driverAggregation.AddField(),
          await this.driverAggregation.VehicleAssignmentLookup(),
          await this.driverAggregation.unwindVehicleAssignment(),
          await this.driverAggregation.addVehicleNumberField(),
          await this.driverAggregation.fillter_data(body.search),
          this.driverAggregation.FleetLookup(),
          this.driverAggregation.unwindFleet(),
          await this.driverAggregation.projectFields(),
          await this.driverAggregation.face_set(options),
        ];
      } else if (body.status === 'in-active') {
        data_to_aggregate = [
          await this.driverAggregation.InActiveDriverMatch(match),
          await this.driverAggregation.booking_count_lookup(),
          await this.driverAggregation.AddField(),
          await this.driverAggregation.VehicleAssignmentLookup(),
          await this.driverAggregation.unwindVehicleAssignment(),
          await this.driverAggregation.addVehicleNumberField(),
          await this.driverAggregation.fillter_data(body.search),
          this.driverAggregation.FleetLookup(),
          this.driverAggregation.unwindFleet(),
          await this.driverAggregation.projectFields(),
          await this.driverAggregation.face_set(options),
        ];
      } else if (body.status === 'block') {
        data_to_aggregate = [
          await this.driverAggregation.Blockdrivermatch(match),
          await this.driverAggregation.booking_count_lookup(),
          await this.driverAggregation.AddField(),
          await this.driverAggregation.VehicleAssignmentLookup(),
          await this.driverAggregation.unwindVehicleAssignment(),
          await this.driverAggregation.addVehicleNumberField(),
          await this.driverAggregation.fillter_data(body.search),
          this.driverAggregation.FleetLookup(),
          this.driverAggregation.unwindFleet(),
          await this.driverAggregation.projectFields(),
          await this.driverAggregation.face_set(options),
        ];
      } else if (body.status === 'deleted') {
        data_to_aggregate = [
          await this.driverAggregation.Deleteddrivermatch(match),
          await this.driverAggregation.booking_count_lookup(),
          await this.driverAggregation.AddField(),
          await this.driverAggregation.VehicleAssignmentLookup(),
          await this.driverAggregation.unwindVehicleAssignment(),
          await this.driverAggregation.addVehicleNumberField(),
          await this.driverAggregation.fillter_data(body.search),
          this.driverAggregation.FleetLookup(),
          this.driverAggregation.unwindFleet(),
          await this.driverAggregation.projectFields(),
          await this.driverAggregation.face_set(options),
        ];
      }

      const active_drivers = await this.model.drivers.countDocuments({
        is_active: true,
        is_approved: true,
        is_deleted: false,
        is_block: false,
        ...match
      });
      const in_active_drivers = await this.model.drivers.countDocuments({
        ...(req?.fleet_id ? { fleet_id: req?.fleet_id } : {}),
        is_active: false,
        is_approved: { $in: [false, null] },
        is_deleted: false,
        is_block: false,
        ...match
      });
      const block_drivers = await this.model.drivers.countDocuments({
        is_block: true,
        ...match
      });
      const deleted_drivers = await this.model.drivers.countDocuments({
        ...(req?.fleet_id ? { fleet_id: req?.fleet_id } : {}),
        is_deleted: true,
        ...match
      });

      const data: any = await this.model.drivers.aggregate(data_to_aggregate);
      console.log('data', data);
      return {
        count: data[0]?.count[0]?.count,
        data: data[0]?.data,
        active_drivers: active_drivers,
        in_active_drivers,
        block_drivers,
        deleted_drivers
      };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async changeDriverServicePrefrence(driver_id: string, body: any) {

    try {

      const driver = await this.model.drivers.findById(driver_id);

      if (!driver) {
        throw new HttpException({
          error_code: 'DRIVER_NOT_FOUND',
          error_description: 'DRIVER_NOT_FOUND',
        }, HttpStatus.BAD_REQUEST);
      }

      driver.service_prefrence = body.service_prefrence;
      driver.alternate_vehicle_types = body.alternate_vehicle_types;

      await driver.save();

      return {
        message: "Driver service preference changed successfully."
      }

    } catch (error) {

      throw error;

    }

  }


  async setAlternateVehicleOptions(driver_id: string, body: SetAlternateVehicleOptionsDto) {

    try {

      const driver = await this.model.drivers.findById(driver_id);

      if (!driver) {
        throw new HttpException({
          error_code: 'DRIVER_NOT_FOUND',
          error_description: 'DRIVER_NOT_FOUND',
        }, HttpStatus.BAD_REQUEST);
      }

      driver.alternate_vehicle_types = body.vehicle_ids;

      await driver.save();

      return {
        message: "Driver alternate vehicle options changed successfully."
      }

    } catch (error) {

      throw error;

    }

  }

  async getDriverVehicleServiceTypes(driverId: string) {

    try {

      const driver = await this.model.drivers.findById(driverId);

      if (!driver) {
        throw new HttpException({
          error_code: 'DRIVER_NOT_FOUND',
          error_description: 'DRIVER_NOT_FOUND',
        }, HttpStatus.BAD_REQUEST);
      }

      const vehicleType = await this.getDriverVehicleType(driverId);
      // console.log("vehicleType", vehicleType);

      const vehicleTypes = await this.model.vehicleType.find({
        alternate_vehicle_types: vehicleType?.vehicle_type?._id
      }, { _id: 1, vehicle_type: 1 });

      // console.log('vehicleTypes', vehicleTypes);

      const vehiclePricing = await this.model.vehicle.findOne({
        vehicle_id: vehicleType?.vehicle_type?._id
      });

      return {
        service_types: vehiclePricing?.service_type || [
          'ride',
          'intercity',
          'parcel',
          'hourly'
        ],
        alternate_vehicle_types: driver?.driver_service_type === ServiceType.FREELANCE ? vehicleTypes : []
      };

    } catch (error) {

      throw error;

    }

  }

  async getDriverVehicleAlternateTypes(driverId: string) {

    try {

      const driver = await this.model.drivers.findById(driverId);

      if (!driver) {
        throw new HttpException({
          error_code: 'DRIVER_NOT_FOUND',
          error_description: 'DRIVER_NOT_FOUND',
        }, HttpStatus.BAD_REQUEST);
      }

      const vehicle = await this.model.vehicle_detail.aggregate([
        {
          $match: {
            driver_id: driver._id,
            staus: "active"
          }
        },
        {
          $lookup: {
            from: "vehicle_types",
            localField: "vehicle_id",
            foreignField: "_id",
            as: "vehicle_type"
          }
        },
        {
          $unwind: {
            path: "$vehicle_type",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $project: {
            vehicle_type: 1
          }
        }
      ]);

      const vehicleType = vehicle?.[0]?.vehicle_type;

      const vehicleTypes = await this.model.vehicleType.find({
        alternate_vehicle_types: vehicleType?._id
      });

      return {
        alternate_vehicle_types: vehicleTypes || []
      };

    } catch (error) {

      throw error;

    }

  }

  async getDriverVehicleType(user_id: string) {
    try {
      const driver = await this.model.drivers.findById(user_id);
      if (!driver) {
        return { vehicle_type: null };
      }

      const time = driver.timeZone
        ? moment().tz(driver.timeZone)
        : moment();

      /* =====================================================
       * FREELANCE DRIVER
       * ===================================================== */
      if (driver.driver_service_type === ServiceType.FREELANCE) {
        const vehicle = await this.model.vehicle_detail.aggregate([
          {
            $match: {
              driver_id: driver._id
            }
          },
          {
            $lookup: {
              from: "vehicle_types",
              localField: "vehicle_id",
              foreignField: "_id",
              as: "vehicle_type"
            }
          },
          {
            $unwind: {
              path: "$vehicle_type",
              preserveNullAndEmptyArrays: true
            }
          },
          {
            $project: {
              vehicle_type: 1
            }
          }
        ]);

        return {
          vehicle_type: vehicle?.[0]?.vehicle_type || null
        };
      }

      /* =====================================================
       * SALARIED DRIVER
       * ===================================================== */
      const assignments = await this.model.VehicleAssignment.find({
        driver_id: driver._id,
        isActive: true,
        isDeleted: false
      });

      if (!assignments.length) {
        return { vehicle_type: null };
      }

      let activeVehicleDetailId: Types.ObjectId | null = null;

      for (const a of assignments) {
        let isAvailable = false;

        switch (a.assignment_type) {
          case "permanent":
            isAvailable = true;
            break;

          case "time_slot": {
            const currentMins = time.hours() * 60 + time.minutes();
            const [sh, sm] = a.start_time.split(":").map(Number);
            const [eh, em] = a.end_time.split(":").map(Number);
            const startMins = sh * 60 + sm;
            const endMins = eh * 60 + em;

            isAvailable =
              startMins <= endMins
                ? currentMins >= startMins && currentMins <= endMins
                : currentMins >= startMins || currentMins <= endMins;
            break;
          }

          case "week_days": {
            const dayName = time.format("dddd").toUpperCase();
            const rule = a.weekdays?.find(
              w => w.day?.toUpperCase() === dayName
            );

            if (rule) {
              const slots = this.commonService.normalizeTimeSlots(
                rule.time_slots
              );

              for (const slot of slots) {
                const s = moment
                  .tz(slot.start_time, "HH:mm", driver.timeZone)
                  .valueOf();
                const e = moment
                  .tz(slot.end_time, "HH:mm", driver.timeZone)
                  .valueOf();

                if (time.valueOf() >= s && time.valueOf() <= e) {
                  isAvailable = true;
                  break;
                }
              }
            }
            break;
          }

          case "date_range": {
            const start = moment(a.start_date_time).valueOf();
            const end = moment(a.end_date_time).valueOf();

            if (time.valueOf() >= start && time.valueOf() <= end) {
              isAvailable = true;
            }
            break;
          }
        }

        if (isAvailable) {
          activeVehicleDetailId = new Types.ObjectId(a.vehicle_detail_id);
          break;
        }
      }

      if (!activeVehicleDetailId) {
        return { vehicle_type: null };
      }

      /* =====================================================
       * FETCH VEHICLE TYPE
       * ===================================================== */
      const activeVehicle = await this.model.vehicle_detail.aggregate([
        {
          $match: {
            _id: activeVehicleDetailId
          }
        },
        {
          $lookup: {
            from: "vehicle_types",
            localField: "vehicle_id",
            foreignField: "_id",
            as: "vehicle_type"
          }
        },
        {
          $unwind: {
            path: "$vehicle_type",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $project: {
            vehicle_type: 1
          }
        }
      ]);

      return {
        vehicle_type: activeVehicle?.[0]?.vehicle_type || null
      };
    } catch (error) {
      console.error("getDriverVehicleType error:", error);
      throw error;
    }
  }


  async FindAllBackupWithStatus(body, req: any) {
    try {
      let options = await this.commonService.set_options(body.page, body.limit);

      let data_to_aggregate;

      const match: any = {
        created_at: {
          $gte: parseInt(body.start_date) || 0,
          $lte: parseInt(body.end_date) || Infinity,
        },
      };

      if (req?.fleet_id) {
        match.fleet_id = req?.fleet_id;
      }

      if (body.status === 'active') {
        data_to_aggregate = [
          await this.driverAggregation._drivermatch(match),
          await this.driverAggregation.booking_count_lookup(),
          await this.driverAggregation.AddField(),
          await this.driverAggregation.fillter_data(body.search),
          await this.driverAggregation.projectFields(),
          await this.driverAggregation.face_set(options),
        ];
      } else if (body.status === 'in-active') {
        data_to_aggregate = [
          await this.driverAggregation.InActiveDriverMatch(match),
          await this.driverAggregation.booking_count_lookup(),
          await this.driverAggregation.AddField(),
          await this.driverAggregation.fillter_data(body.search),
          await this.driverAggregation.projectFields(),
          await this.driverAggregation.face_set(options),
        ];
      } else if (body.status === 'block') {
        data_to_aggregate = [
          await this.driverAggregation.Blockdrivermatch(match),
          await this.driverAggregation.booking_count_lookup(),
          await this.driverAggregation.AddField(),
          await this.driverAggregation.fillter_data(body.search),
          await this.driverAggregation.projectFields(),
          await this.driverAggregation.face_set(options),
        ];
      } else if (body.status === 'deleted') {
        data_to_aggregate = [
          await this.driverAggregation.Deleteddrivermatch(match),
          await this.driverAggregation.booking_count_lookup(),
          await this.driverAggregation.AddField(),
          await this.driverAggregation.fillter_data(body.search),
          await this.driverAggregation.projectFields(),
          await this.driverAggregation.face_set(options),
        ];
      }
      const data: any =
        await this.model.DriversBackupModel.aggregate(data_to_aggregate);
      console.log('data', data);
      return { count: data[0]?.count[0]?.count, data: data[0]?.data };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async findAllAdminDrivers() {
    try {
      const match = {
        fleet_id: null,
      };

      const data_to_aggregate = [
        await this.driverAggregation._drivermatch(match),
        await this.driverAggregation.booking_count_lookup(),
        await this.driverAggregation.AddField(),
        await this.driverAggregation.projectFields(),
      ];

      const data: any = await this.model.drivers.aggregate(data_to_aggregate);
      console.log('data', data);

      return { data: data };
    } catch (error) {
      throw error;
    }
  }

  async FindAllwithStatusAndExport(body, req) {
    try {
      let data_to_aggregate;

      const match: any = {
        created_at: {
          $gte: parseInt(body.start_date) || 0,
          $lte: parseInt(body.end_date) || Infinity,
        },
      };

      if (req?.fleet_id) {
        match.fleet_id = req?.fleet_id;
      }

      if (body.status === 'active') {
        data_to_aggregate = [
          await this.driverAggregation._drivermatch(match),
          await this.driverAggregation.booking_count_lookup(),
          await this.driverAggregation.vehicle_details_lookup(),
          await this.driverAggregation.AddField(),
          await this.driverAggregation.fillter_data(body.search),
          await this.driverAggregation.projectFields(),
        ];
      } else if (body.status === 'in-active') {
        data_to_aggregate = [
          await this.driverAggregation.InActiveDriverMatch(match),
          await this.driverAggregation.booking_count_lookup(),
          await this.driverAggregation.vehicle_details_lookup(),
          await this.driverAggregation.AddField(),
          await this.driverAggregation.fillter_data(body.search),
          await this.driverAggregation.projectFields(),
        ];
      } else if (body.status === 'block') {
        data_to_aggregate = [
          await this.driverAggregation.Blockdrivermatch(match),
          await this.driverAggregation.booking_count_lookup(),
          await this.driverAggregation.vehicle_details_lookup(),
          await this.driverAggregation.AddField(),
          await this.driverAggregation.fillter_data(body.search),
          await this.driverAggregation.projectFields(),
        ];
      } else if (body.status === 'deleted') {
        data_to_aggregate = [
          await this.driverAggregation.Deleteddrivermatch(match),
          await this.driverAggregation.booking_count_lookup(),
          await this.driverAggregation.vehicle_details_lookup(),
          await this.driverAggregation.AddField(),
          await this.driverAggregation.fillter_data(body.search),
          await this.driverAggregation.projectFields(),
        ];
      }
      const data: any = await this.model.drivers.aggregate(data_to_aggregate);
      console.log('data', data);
      return { data: data };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async enableGoToDestination(driver_id: string, body: EnableGoToDto) {
    try {

      console.log('bodyyyyyyyy', body);

      let driver;

      if (body.status === 'enable') {
        driver = await this.model.drivers.findByIdAndUpdate(
          driver_id,
          {
            $set: {
              go_to_enabled: true,
              go_to_lat: body.lat,
              go_to_long: body.long,
              go_to_destination_name: body.destination_name,
            },
          },
          { new: true },
        );
      }
      else if (body.status === 'disable') {
        driver = await this.model.drivers.findByIdAndUpdate(
          driver_id,
          {
            $set: {
              go_to_enabled: false,
              go_to_lat: null,
              go_to_long: null,
              go_to_destination_name: null,
            },
          },
          { new: true },
        );
      }

      if (!driver) {
        throw new HttpException(
          {
            error_description: 'Driver not found',
            error_code: 'NOT_FOUND',
          },
          HttpStatus.NOT_FOUND,
        );
      }

      return { message: 'Go-To mode ' + body.status + ' successfully', data: driver };
    } catch (error) {
      console.log('Error in enableGoToDestination:', error);
      throw error;
    }
  }

  async getGoToDestination(driver_id: string) {
    try {
      const driver = await this.model.drivers.findById(
        driver_id,
      ).select('go_to_enabled go_to_lat go_to_long go_to_destination_name');

      if (!driver) {
        throw new HttpException(
          {
            error_description: 'Driver not found',
            error_code: 'NOT_FOUND',
          },
          HttpStatus.NOT_FOUND,
        );
      }

      return { data: driver };
    } catch (error) {
      console.log('Error in disableGoToDestination:', error);
      throw error;
    }
  }

  async driver_details(id: any) {
    try {
      let data_to_aggregate = [
        await this.driverAggregation.match(id),
        await this.driverAggregation.DriverVehicleDetailLookup(),
        await this.driverAggregation.DriverBankLookup(),
        await this.driverAggregation.total_payout_lookup(),
        await this.driverAggregation.total_payout_AddField(),
        await this.driverAggregation.upcoming_payout_lookup(),
        await this.driverAggregation.upcoming_payout_AddField(),
        await this.driverAggregation.total_payout_AddField(),
        await this.driverAggregation.driverprojectFields(),
      ].flat();
      const driverData = await this.model.drivers.aggregate(data_to_aggregate);
      return { data: driverData[0] };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async setDocumentExpiry(driverId: string, body: SetDocExpiryDateDto) {
    try {
      const expire_date = moment(body.expire_date).utc().valueOf();
      const result = await this.model.drivers
        .findOneAndUpdate(
          {
            _id: driverId,
            'documents._id': body.document_id,
          },
          {
            $set: {
              'documents.$.expire_date': expire_date,
              'documents.$.is_expired': false,
            },
          },
        )
        .select('documents');

      return { message: 'Document expiry updated successfully', data: result };
    } catch (error) {
      console.log('Error in setDocumentExpiry:', error);
      throw error;
    }
  }

  async UpdateDriverLocation(body, driver_id) {
    try {
      console.log('body------------------------>', body);
      console.log('driver_id------------------------>', driver_id);

      let driver = await this.model.drivers.findByIdAndUpdate(
        driver_id,
        {
          $set: {
            latitude: body?.latitude,
            longitude: body?.longitude,
            heading: body?.heading,
          },
        },
        { new: true },
      );

      if (driver?.status === 'online') {
        if (
          !driver?.way_points?.length ||
          (driver?.way_points?.length > 0 &&
            driver?.way_points?.[driver?.way_points?.length - 1]?.lat !==
            body?.latitude &&
            driver?.way_points?.[driver?.way_points?.length - 1]?.lng !==
            body?.longitude)
        ) {
          await this.model.drivers.findByIdAndUpdate(
            driver_id,
            {
              $push: {
                way_points: {
                  lat: body?.latitude,
                  lng: body?.longitude,
                },
              },
            },
            { new: true },
          );
        }
      }

      if (!driver) {
        throw new HttpException(
          {
            error_description: 'Something went wrong. Try again!',
            error_code: 'Failed Request',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const ongoingBooking = await this.GetOngoingBookings(driver_id);

      if (ongoingBooking) {
        if (ongoingBooking?.booking?.request_type === RequestType.Hourly) {
          this.commonService.newHandleUpdateDistanceTravelled(ongoingBooking);
        }
        this.server
          .to(ongoingBooking?.customer_socket_id)
          .emit('current_driver_location', ongoingBooking?.driver);
      }

      console.log('driver------------------------>', driver);

      if (driver?.go_to_enabled && driver?.go_to_lat && driver?.go_to_long) {
        const distanceToDest = await this.commonService.calculate_radius_distance(
          body?.latitude,
          body?.longitude,
          driver.go_to_lat,
          driver.go_to_long,
        );
        if (distanceToDest <= 0.3) {
          driver = await this.model.drivers.findByIdAndUpdate(
            driver_id,
            {
              $set: {
                go_to_enabled: false,
                go_to_lat: null,
                go_to_long: null,
                go_to_destination_name: null,
              },
            },
            { new: true },
          );
        }
      }

      this.server.to(driver.socket_id).emit('update_location', driver);

      console.log(
        'driver.socket_id------------------------>',
        driver.socket_id,
      );

      return { message: 'Location successfully updated' };
    } catch (error) {
      throw error;
    }
  }

  async handleUpdateDistanceTravelled(ongoingBooking: any) {
    try {
      const booking = ongoingBooking.booking;
      const driver = ongoingBooking.driver;
      const customer = ongoingBooking.customer_socket_id;

      if (booking?.ride_status != 'start_ride') {
        return;
      }

      console.log('booking', booking);
      console.log('driver', driver);
      console.log('customer', customer);

      console.log('came here');

      const driver_data = await this.model.drivers.findOne({
        _id: booking?.driver_id,
      });

      const totalDistanceTravelled =
        await this.commonService.calculateDriverTravelledDistance(driver_data);
      const vehicle_pricing = await this.model.vehicle.findOne({
        vehicle_id: booking?.vehicle_id,
      });

      console.log('totalDistanceTravelled', totalDistanceTravelled);
      console.log('vehicle_pricing', vehicle_pricing);

      const maxKmsPerHour = Number(booking?.hourly_max_km) || 0;
      const perHourRate = Number(booking?.hourly_rate) || 0;
      const extraKmsRate = Number(booking?.hourly_km_rate) || 0;

      console.log('maxKmsPerHour', maxKmsPerHour);
      console.log('perHourRate', perHourRate);
      console.log('extraKmsRate', extraKmsRate);

      const totalHoursTravelled = Math.ceil(
        (moment().valueOf() - booking?.start_ride_at) / 3600000,
      ); // round off to upper hours

      console.log('totalHoursTravelled', totalHoursTravelled);

      let distanceTravelledPerHour = 0;
      let extraKmsTravelled = 0;
      let extraKmsAmount = 0;
      let extraHoursTravelled = 0;
      let extraHoursAmount = 0;

      if (totalHoursTravelled > booking?.total_rental_hours) {
        extraHoursTravelled = totalHoursTravelled - booking?.total_rental_hours;
        extraHoursAmount = extraHoursTravelled * perHourRate;
        distanceTravelledPerHour =
          Number(totalDistanceTravelled) / Number(totalHoursTravelled);

        if (distanceTravelledPerHour > maxKmsPerHour) {
          extraKmsTravelled =
            (distanceTravelledPerHour - maxKmsPerHour) * totalHoursTravelled;
          extraKmsAmount = extraKmsTravelled * extraKmsRate;
        }
      } else {
        distanceTravelledPerHour =
          Number(totalDistanceTravelled) / Number(booking?.total_rental_hours);

        if (distanceTravelledPerHour > maxKmsPerHour) {
          extraKmsTravelled =
            (distanceTravelledPerHour - maxKmsPerHour) *
            Number(booking?.total_rental_hours);
          extraKmsAmount = extraKmsTravelled * extraKmsRate;
        }
      }

      const hoursToCalculateKmsLimit =
        totalHoursTravelled > booking?.total_rental_hours
          ? totalHoursTravelled
          : booking?.total_rental_hours;

      const total_base_fee =
        perHourRate * hoursToCalculateKmsLimit + extraKmsAmount;

      const config = await this.model.appConfiguration.findOne({});

      let commission_percentage =
        Number(vehicle_pricing?.commission_percentage) || 0;
      const base_fare =
        total_base_fee +
        (Number(booking?.surcharge_amount) || 0) +
        (Number(booking?.waiting_charge) || 0);
      const app_commission = this.commonService.calculatePlatformCommission(
        base_fare,
        {
          app_commission_value: booking?.app_commission_value,
          app_commission_unit: booking?.app_commission_unit,
        },
      );
      let commission_amount = (base_fare * commission_percentage) / 100;
      let payout_amount = base_fare - commission_amount;
      let commission_gst_amount =
        commission_amount *
        ((Number(config?.tax?.commission_tax_percentage) || 0) / 100);
      let payout_gst_amount =
        payout_amount *
        ((Number(config?.tax?.payout_tax_percentage) || 0) / 100);
      let add_tax = commission_gst_amount + payout_gst_amount;
      let total_tax = add_tax;
      const totalAmount =
        Number(booking.total_amount) -
        (Number(booking?.gst) || 0) -
        (Number(booking?.app_commission) || 0) -
        (booking?.base_fee || 0) -
        (Number(booking?.extra_hours_amount) || 0) -
        (Number(booking?.extra_kms_amount) || 0) -
        (Number(booking?.surcharge_amount) || 0) -
        (Number(booking?.waiting_charge) || 0) +
        app_commission +
        base_fare +
        (Number(total_tax) || 0);

      const booking_data = {
        total_amount: totalAmount.toFixed(2),
        extra_kms_amount: extraKmsAmount.toFixed(2),
        gst: total_tax?.toFixed(2),
        commission_gst_amount: commission_gst_amount?.toFixed(2),
        payout_gst_amount: payout_gst_amount?.toFixed(2),
        extra_kms: extraKmsTravelled.toFixed(2),
        extra_hours_amount: extraHoursAmount.toFixed(2),
        extra_hours: extraHoursTravelled.toFixed(2),
        total_distance_covered: Number(totalDistanceTravelled).toFixed(2),
        total_hours: totalHoursTravelled,
        kms_limit:
          (Number(booking?.hourly_max_km) || 0) *
          (Number(booking?.total_rental_hours) || 0),
        add_up_kms:
          totalHoursTravelled > booking?.total_rental_hours
            ? booking?.hourly_max_km *
            (totalHoursTravelled - booking?.total_rental_hours)
            : 0,
        app_commission: app_commission?.toFixed(2),
      };

      const updatedBooking = await this.model.booking
        .findByIdAndUpdate(booking?._id, {
          $set: booking_data,
        })
        .lean();

      this.server.to(customer).emit('booking_update', { ...updatedBooking });
      this.server
        .to(driver.socket_id)
        .emit('booking_update', { ...updatedBooking });
    } catch (error) {
      console.log('error in emmitting updated location to frontend', error);
    }
  }

  //     const config = await this.model.appConfiguration.findOne({});
  //     const currency_symbol =
  //       await this.commonService.getPrefferedCurrencySymbol(config?.currency);

  //     bookings.forEach(async (booking) => {
  //       const totalHoursTravelled = Math.ceil((moment().valueOf() - booking?.start_ride_at) / 3600000);
  //       if (totalHoursTravelled > booking?.total_rental_hours && totalHoursTravelled != booking?.total_hours) {

  //         if (
  //           totalHoursTravelled > booking?.total_rental_hours &&
  //           totalHoursTravelled != booking?.total_hours
  //         ) {
  //           const hoursExceeded = totalHoursTravelled - booking?.total_hours;
  //           const extraHoursAmount = hoursExceeded * booking?.hourly_rate;
  //           const hourSuffix = hoursExceeded > 1 ? 's' : '';

  //           const ongoingBooking = await this.GetOngoingBookings(booking?.driver_id);

  //           if (ongoingBooking) {
  //             this.handleUpdateDistanceTravelled(ongoingBooking);
  //           }

  //           const title_customer = `Hourly limit exceeded for booking #${booking?.booking_id} !`
  //           const description_customer = `You exceeded the time limit by ${hoursExceeded} hour${hoursExceeded > 1 ? 's' : ''}. Extra ${currency_symbol}${extraHoursAmount} (${currency_symbol}${booking?.hourly_rate}/hour) has been added to your booking.`

  //           const customer = await this.model.customers.findOne({
  //             _id: booking.customer_id,
  //           });

  //           const customer_fcm_token = await this.commonService.fetch_fcm_token(booking?.customer_id)
  //           const customerLanguage = customer?.preferred_language || 'english';

  //           for (const fcmTokens of customer_fcm_token) {
  //             await this.commonService.send_notification(
  //               {
  //                 title: title_customer,
  //                 message: description_customer,
  //               },
  //               fcmTokens?.fcm_token,
  //               {
  //                 type: 'time_limit_exceeded',
  //                 title: title_customer,
  //                 body: description_customer,
  //               },
  //             );
  //           }

  //           // ---------------- DRIVER MESSAGE ----------------
  //           const driver_fcm_token = await this.commonService.fetch_fcm_token(booking?.driver_id);

  //           const driver = await this.model.drivers.findOne({
  //             _id: booking.driver_id,
  //           });

  //           const driverLanguage = driver?.preferred_language || 'english'
  //           const driverTemplate = await this.model.NotificationTemplateModel.findOne(
  //             { key: "HOURLY_TIME_LIMIT_EXCEEDED_DRIVER" }
  //           ).lean()
  //           const title_driver = driverTemplate[driverLanguage].title.replace(
  //             '{{booking_id}}',
  //             booking?.booking_id,
  //           );

  //           const description_driver = driverTemplate[driverLanguage].body
  //             .replace('{{booking_id}}', booking?.booking_id)
  //             .replace('{{hours_exceeded}}', hoursExceeded.toString())
  //             .replace('{{hour_suffix}}', hourSuffix)
  //             .replace('{{currency_symbol}}', currency_symbol)
  //             .replace('{{extra_amount}}', extraHoursAmount.toString())
  //             .replace('{{hourly_rate}}', booking?.hourly_rate.toString());
  //           // ------------------------------------------------

  //           for (const fcmTokens of driver_fcm_token) {
  //             await this.commonService.send_notification(
  //               {
  //                 title: title_driver,
  //                 message: description_driver,
  //               },
  //               fcmTokens?.fcm_token,
  //               {
  //                 type: 'time_limit_exceeded',
  //                 title: title_driver,
  //                 body: description_driver,
  //               },
  //             );
  //           }
  //         }
  //       })

  //   } catch (error) {
  //     console.log("error in notify about time limit exceeded", error)
  //   }
  // }
  async notifyAboutTimeLimitExceeded() {
    try {
      const bookings = await this.model.booking.find({
        request_type: RequestType.Hourly,
        ride_status: 'start_ride',
      });

      const config = await this.model.appConfiguration.findOne({});
      const currency_symbol =
        await this.commonService.getPrefferedCurrencySymbol(config?.currency);

      for (const booking of bookings) {
        const totalHoursTravelled = Math.ceil(
          (moment().valueOf() - booking?.start_ride_at) / 3600000,
        );

        if (
          totalHoursTravelled > booking?.total_rental_hours &&
          totalHoursTravelled !== booking?.total_hours
        ) {
          const hoursExceeded = totalHoursTravelled - booking?.total_hours;

          const extraHoursAmount = hoursExceeded * booking?.hourly_rate;

          const hourSuffix = hoursExceeded > 1 ? 's' : '';

          const ongoingBooking = await this.GetOngoingBookings(
            booking?.driver_id,
          );

          if (ongoingBooking) {
            this.commonService.newHandleUpdateDistanceTravelled(ongoingBooking);
          }

          // ---------------- CUSTOMER MESSAGE ----------------
          const title_customer = `Hourly limit exceeded for booking #${booking?.booking_id}!`;

          const description_customer = `You exceeded the time limit by ${hoursExceeded} hour${hourSuffix}. Extra ${currency_symbol}${extraHoursAmount} (${currency_symbol}${booking?.hourly_rate}/hour) has been added to your booking.`;

          const customer = await this.model.customers.findOne({
            _id: booking.customer_id,
          });

          const customerLanguage = customer?.preferred_language || 'english';

          const customer_fcm_token = await this.commonService.fetch_fcm_token(
            booking?.customer_id,
          );

          for (const fcmTokens of customer_fcm_token) {
            await this.commonService.send_notification(
              {
                title: title_customer,
                message: description_customer,
              },
              fcmTokens?.fcm_token,
              {
                type: 'time_limit_exceeded',
                title: title_customer,
                body: description_customer,
              },
            );
          }

          // ---------------- DRIVER MESSAGE ----------------
          const driver = await this.model.drivers.findOne({
            _id: booking.driver_id,
          });

          const driverLanguage = driver?.preferred_language || 'english';

          const driverTemplate =
            await this.model.NotificationTemplateModel.findOne({
              key: 'HOURLY_TIME_LIMIT_EXCEEDED_DRIVER',
            }).lean();

          const title_driver = driverTemplate[driverLanguage].title.replace(
            '{{booking_id}}',
            booking?.booking_id,
          );

          const description_driver = driverTemplate[driverLanguage].body
            .replace('{{booking_id}}', booking?.booking_id)
            .replace('{{hours_exceeded}}', hoursExceeded.toString())
            .replace('{{hour_suffix}}', hourSuffix)
            .replace('{{currency_symbol}}', currency_symbol)
            .replace('{{extra_amount}}', extraHoursAmount.toString())
            .replace('{{hourly_rate}}', booking?.hourly_rate.toString());

          const driver_fcm_token = await this.commonService.fetch_fcm_token(
            booking?.driver_id,
          );

          for (const fcmTokens of driver_fcm_token) {
            await this.commonService.send_notification(
              {
                title: title_driver,
                message: description_driver,
              },
              fcmTokens?.fcm_token,
              {
                type: 'time_limit_exceeded',
                title: title_driver,
                body: description_driver,
              },
            );
          }
        }
      }
    } catch (error) {
      console.log('error in notify about time limit exceeded', error);
    }
  }

  async getReviews(driverId: string, query: ReviewDto) {

    try {

      const page = Number(query.page) || 1;
      const limit = Number(query.limit) || 10;
      const skip = (page - 1) * limit;

      const result = await this.model.reviews.aggregate([
        {
          $match: {
            type: "driver",
            driver_id: new Types.ObjectId(driverId)
          }
        },

        {
          $facet: {

            rating_summary: [
              {
                $group: {
                  _id: "$rate",
                  count: { $sum: 1 }
                }
              },
              {
                $group: {
                  _id: null,
                  totalRatings: { $sum: "$count" },
                  avgRating: { $avg: "$_id" },
                  ratings: {
                    $push: {
                      star: "$_id",
                      count: "$count"
                    }
                  }
                }
              },
              {
                $project: {
                  _id: 0,
                  totalRatings: 1,
                  avgRating: { $round: ["$avgRating", 1] },

                  ratings: {
                    $arrayToObject: {
                      $map: {
                        input: [1, 2, 3, 4, 5],
                        as: "star",
                        in: {
                          k: { $toString: "$$star" },
                          v: {
                            $let: {
                              vars: {
                                matched: {
                                  $arrayElemAt: [
                                    {
                                      $filter: {
                                        input: "$ratings",
                                        as: "r",
                                        cond: { $eq: ["$$r.star", "$$star"] }
                                      }
                                    },
                                    0
                                  ]
                                }
                              },
                              in: {
                                count: { $ifNull: ["$$matched.count", 0] },
                                ratio: {
                                  $cond: [
                                    { $gt: ["$totalRatings", 0] },
                                    {
                                      $divide: [
                                        { $ifNull: ["$$matched.count", 0] },
                                        "$totalRatings"
                                      ]
                                    },
                                    0
                                  ]
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            ],

            reviews: [
              { $sort: { created_at: -1 } },
              { $skip: skip },
              { $limit: limit },

              {
                $lookup: {
                  from: "customers",
                  localField: "customer_id",
                  foreignField: "_id",
                  as: "reviewer",
                  pipeline: [
                    {
                      $project: {
                        name: 1,
                        image: 1,
                        email: 1,
                        phone: 1,
                        country_code: 1
                      }
                    }
                  ]
                }
              },
              {
                $unwind: {
                  path: "$reviewer",
                  preserveNullAndEmptyArrays: true
                }
              },
              {
                $project: {
                  rate: 1,
                  description: 1,
                  created_at: 1,
                  reviewer: 1
                }
              }
            ],

            total_count: [
              { $count: "count" }
            ]
          }
        },

        {
          $project: {
            rating_summary: { $arrayElemAt: ["$rating_summary", 0] },
            reviews: 1,
            total: { $arrayElemAt: ["$total_count.count", 0] }
          }
        }
      ]);

      return {
        data: result?.[0]
      }

    } catch (error) {

      throw error;

    }

  }

  async getCancellationRateDatas(driverId: string) {

    try {

      const last100Trips = await this.model.booking.aggregate([
        {
          $match: {
            driver_id: new Types.ObjectId(driverId),
            booking_status: { $in: ["accepted", "completed", "cancelled"] }
          }
        },
        {
          $sort: { created_at: -1 }
        },
        {
          $limit: 100
        }
      ]);

      const totalAccepted = last100Trips?.length;

      const completed = last100Trips?.filter(
        (b) => b?.booking_status === "completed"
      )?.length;

      const cancelled = last100Trips?.filter(
        (b) =>
          b?.booking_status === "cancelled" &&
          b?.cancelled_by === "driver"
      )?.length;

      const cancellationRate =
        totalAccepted > 0
          ? Number(((cancelled / totalAccepted) * 100).toFixed(2))
          : 0;

      return {
        cancellation_rate: cancellationRate,
        total_accepted: totalAccepted,
        completed: completed,
        cancelled: cancelled
      };

    } catch (error) {

      throw error;

    }

  }

  async getOverallCounts(driverId: string) {

    try {

      const cancellationRate = await this.getCancellationRateData(driverId);
      const acceptanceRate = await this.getAcceptanceRateData(driverId);

      const reviews = await this.model.reviews.find({
        driver_id: driverId,
        type: "driver"
      });

      const averageRating = reviews?.reduce((acc, review) => acc + review.rate, 0) / reviews?.length;

      const totalRides = await this.model.booking.countDocuments({
        driver_id: driverId,
        booking_status: { $in: ["completed", "cancelled", "accepted"] }
      });

      return {
        cancellation_rate: cancellationRate?.cancellation_rate,
        rating: averageRating,
        total_rides: totalRides,
        acceptance_rate: acceptanceRate?.acceptance_rate
      }

    } catch (error) {

      throw error;

    }

  }

  async getCancellationRateData(driverId: string) {
    try {
      const driverObjectId = new Types.ObjectId(driverId);

      const now = moment().utc().valueOf();
      const tenDaysAgo = moment().utc().subtract(10, "days").valueOf();

      const last100Activities = await this.model.activity.aggregate([
        {
          $match: {
            driverId: driverObjectId,
            resource: "Booking",
            action: { $in: [BookingActivites.Accept, BookingActivites.Complete, BookingActivites.Cancel] },
          },
        },
        { $sort: { created_at: -1 } },
        { $limit: 100 },
        {
          $project: {
            action: 1,
            created_at: 1,
          },
        },
      ]);

      const totalAccepted = last100Activities.filter(
        (a) => a.action === BookingActivites.Accept
      ).length;

      const completed = last100Activities.filter(
        (a) => a.action === BookingActivites.Complete
      ).length;

      const cancelled = last100Activities.filter(
        (a) => a.action === BookingActivites.Cancel
      ).length;

      const cancellationRate =
        totalAccepted > 0
          ? Number(((cancelled / totalAccepted) * 100).toFixed(2))
          : 0;

      const allCancelledActivities = await this.model.activity.find(
        {
          driverId: driverObjectId,
          resource: "Booking",
          action: BookingActivites.Cancel,
        },
        { created_at: 1 }
      ).lean();

      const last10DaysCancelled = allCancelledActivities.filter(
        (a) => a.created_at >= tenDaysAgo
      );

      const previousCancelled = allCancelledActivities.filter(
        (a) => a.created_at < tenDaysAgo
      );

      const last10DaysCount = last10DaysCancelled.length;

      let previousAverage = 0;

      if (previousCancelled.length > 0) {
        const firstPreviousDate = Math.min(
          ...previousCancelled.map((a) => a.created_at)
        );

        const totalPreviousDays =
          (tenDaysAgo - firstPreviousDate) / (1000 * 60 * 60 * 24);

        const tenDayWindows = totalPreviousDays / 10;

        previousAverage =
          tenDayWindows > 0
            ? Number(
              (previousCancelled.length / tenDayWindows).toFixed(2)
            )
            : 0;
      }

      let trend: "increase" | "decrease" | "stable" = "stable";

      if (last10DaysCount > previousAverage) {
        trend = "increase";
      } else if (last10DaysCount < previousAverage) {
        trend = "decrease";
      }

      return {
        cancellation_rate: cancellationRate,
        total_accepted: totalAccepted,
        completed,
        cancelled,
        last_10_days_cancelled: last10DaysCount,
        previous_average_per_10_days: previousAverage,
        trend,
        difference: Number(
          (last10DaysCount - previousAverage).toFixed(2)
        ),
      };
    } catch (error) {
      throw error;
    }
  }



  async FindDriverRequests(body) {
    try {
      let data_to_aggregate;
      let options = await this.commonService.set_options(body.page, body.limit);
      if (body.status === 'pending') {
        data_to_aggregate = [
          await this.driverAggregation._driverRequestmatch(),
          await this.driverAggregation.fillter_data(body.search),
          await this.driverAggregation.driverRequestprojectFields(),
          await this.driverAggregation.face_set(options),
        ];
      }
      if (body.status === 'reject') {
        data_to_aggregate = [
          await this.driverAggregation._driverRequestRejectmatch(),
          await this.driverAggregation.fillter_data(body.search),
          await this.driverAggregation.driverRequestprojectFields(),
          await this.driverAggregation.face_set(options),
        ];
      }

      const pendingDrivers = await this.model.drivers.countDocuments({
        is_approved: null,
        approved_on: null,
        set_up_profile: true,
        set_up_vehicle: true,
        set_up_documents: true,
        is_doc_update: false,
      });

      const rejectedDrivers = await this.model.drivers.countDocuments({
        is_active: true,
        is_approved: false,
        set_up_profile: true,
        set_up_vehicle: true,
        set_up_documents: true,
      });
      const data: any = await this.model.drivers.aggregate(data_to_aggregate);
      return {
        count: data[0]?.count[0]?.count,
        data: data[0]?.data,
        pendingDrivers,
        rejectedDrivers,
      };
    } catch (error) {
      throw error;
    }
  }

  async UpdatedDocsRequests(body) {
    try {
      let options = await this.commonService.set_options(body.page, body.limit);
      let data_to_aggregate: any = [
        await this.driverAggregation._UpdatedDocsRequestmatch(),
        await this.driverAggregation.fillter_data(body.search),
        await this.driverAggregation.UpdateDocsRequestprojectFields(),
        await this.driverAggregation.face_set_for_update(options),
      ];
      const data: any = await this.model.drivers.aggregate(data_to_aggregate);
      return { count: data[0]?.count[0]?.count, data: data[0]?.data };
    } catch (error) {
      throw error;
    }
  }

  async UpdateDriverRequests(body, req?: any) {
    try {
      let query = {};
      let driver = await this.model.drivers.findOne({ _id: body.id });
      const session = await this.model.sessions.findOne({ user_id: body.id });

      const language =
        req?.headers?.language || driver?.preferred_language || 'english';

      if (body.status === 'accept') {
        if (session) {
          // ---------------- TEMPLATE FETCH ----------------
          const approveTemplate =
            await this.model.NotificationTemplateModel.findOne({
              key: 'DRIVER_REQUEST_APPROVED',
            }).lean();

          if (!approveTemplate || !approveTemplate[language]) {
            throw new Error('Driver approve notification template not found');
          }

          const title = approveTemplate[language].title;
          const message = approveTemplate[language].body;
          // ------------------------------------------------

          let push_data = {
            title: title,
            message: message,
          };

          let data = {
            type: 'admin',
            title: title,
            body: message,
          };

          this.commonService.send_notification(
            push_data,
            session.fcm_token,
            data,
          );
        }

        if (driver?.email) {
          this.sent_email_for_approve_docs(driver);
        }

        query = {
          is_approved: true,
          approved_on: moment().valueOf(),
          is_doc_update: false,
          is_active: true,
          reject_on: null,
        };

        await this.model.vehicle_detail.updateOne(
          {
            driver_id: body.id,
            status: 'requested',
          },
          { status: 'active', approved_on: Date.now() },
        );

        await this.model.docsUpdateHistory.updateMany(
          { driver_id: body.id },
          { status: 'verified' },
        );
      } else if (body.status === 'decline') {
        query = {
          is_approved: false,
          reject_on: moment().valueOf(),
          is_doc_update: false,
          reject_reason: body.reason,
        };

        const updatedVehicle = await this.model.vehicle_detail.findOneAndUpdate(
          {
            driver_id: body.id,
            status: 'requested',
          },
          {
            status: 'deactive',
            approved_on: Date.now(),
          },
          { new: true },
        );
        if (updatedVehicle) {
          await this.model.docsUpdateHistory.updateOne(
            { vehicle_detail_id: updatedVehicle._id },
            { status: 'rejected' },
          );
        }

        if (body.reason) {
          if (session) {
            // ---------------- TEMPLATE FETCH ----------------
            const rejectTemplate =
              await this.model.NotificationTemplateModel.findOne({
                key: 'DRIVER_REQUEST_REJECTED',
              }).lean();

            if (!rejectTemplate || !rejectTemplate[language]) {
              throw new Error('Driver reject notification template not found');
            }

            const title = rejectTemplate[language].title;
            const message = rejectTemplate[language].body;
            // ------------------------------------------------

            let push_data = {
              title: title,
              message: message,
            };

            let data = {
              type: 'admin',
              title: title,
              body: message,
            };

            this.commonService.send_notification(
              push_data,
              session.fcm_token,
              data,
            );
          }

          if (driver?.email) {
            this.sent_email_for_reject_docs(driver, body);
          }
        } else {
          throw new HttpException(
            {
              error_code: 'enter the reason',
              error_description: 'enter the reason',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      await this.model.drivers.updateOne({ _id: body.id }, query);

      return { message: 'Driver request updated.' };
    } catch (error) {
      throw error;
    }
  }

  async sent_email_for_approve_docs(driver) {
    try {
      const template = await this.model.EmailTemplateModel.findOne({
        name: 'approve-docs',
      });

      const language = this.commonService.getUserLanguage(null, driver);
      const content = template[language] || template.english;

      const compiledTemplate = Handlebars.compile(content.body);
      const htmlToSend = compiledTemplate({
        driverName: driver.name,
      });

      const subject = await this.commonService.addProductName(content.subject);

      await this.commonService.sendmail(
        driver.email,
        subject ||
        'Your Documents Are Verified – You’re Ready to Drive with Utrav! 🚗',
        null,
        htmlToSend,
      );
    } catch (error) {
      throw error;
    }
  }

  async sent_email_for_reject_docs(driver, body) {
    try {
      const template = await this.model.EmailTemplateModel.findOne({
        name: 'reject-docs',
      });

      const language = this.commonService.getUserLanguage(null, driver);
      const content = template[language] || template.english;

      const compiledTemplate = Handlebars.compile(content.body);
      const htmlToSend = compiledTemplate({
        driverName: driver.name,
        reason: body.reason,
      });

      const subject = await this.commonService.addProductName(content.subject);

      await this.commonService.sendmail(
        driver.email,
        subject ||
        'Important: Document Verification Unsuccessful – Account Cannot Be Activated',
        null,
        htmlToSend,
      );
    } catch (error) {
      throw error;
    }
  }

  async update_driver_active_deactive(body) {
    try {
      let driver = await this.model.drivers.findOne({ _id: body.id });
      let query = {};
      if (body.status === 'active') {
        query = { is_active: true };
      } else if (body.status === 'deactive') {
        query = { is_active: false };
        if (body.reason) {
          let mail_data = {
            to: driver.email,
            subject: 'Admin deactivate  your account',
            text: body.reason,
          };
          await this.commonService.sendmail(
            mail_data.to,
            mail_data.subject,
            mail_data.text,
          );
          await this.model.sessions.deleteMany({
            user_id: body.id,
          });
        } else {
          throw new HttpException(
            {
              error_code: 'enter the reason',
              error_description: 'enter the reason',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }
      await this.model.drivers.updateOne({ _id: body.id }, query);
      return { message: 'Status update successfully' };
    } catch (error) {
      throw error;
    }
  }
  async update_driver_block_unblock(body) {
    try {
      let driver = await this.model.drivers.findOne({ _id: body.id });
      let query = {};
      if (body.status === 'unblock') {
        query = { is_block: false };
        this.sent_email_for_unblock(driver);
      } else if (body.status === 'block') {
        query = { is_block: true, block_reason: body.reason };
        if (body.reason) {
          this.sent_email_for_block(driver, body);
          await this.model.sessions.deleteMany({
            user_id: body.id,
          });
        } else {
          throw new HttpException(
            {
              error_code: 'enter the reason',
              error_description: 'enter the reason',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }
      await this.model.drivers.updateOne({ _id: body.id }, query);
      return { message: 'Status update successfully' };
    } catch (error) {
      throw error;
    }
  }

  async sent_email_for_unblock(driver) {
    try {
      const template = await this.model.EmailTemplateModel.findOne({
        name: 'unblock',
      });

      const language = this.commonService.getUserLanguage(null, driver);
      const content = template[language] || template.english;

      const compiledTemplate = Handlebars.compile(content.body);
      const htmlToSend = compiledTemplate({
        user: driver.name,
      });

      const subject = await this.commonService.addProductName(content.subject);

      await this.commonService.sendmail(
        driver.email,
        subject || 'Your Account Has Been Unblocked',
        null,
        htmlToSend,
      );
    } catch (error) {
      throw error;
    }
  }

  async sent_email_for_block(driver, body) {
    try {
      const template = await this.model.EmailTemplateModel.findOne({
        name: 'block',
      });

      const language = this.commonService.getUserLanguage(null, driver);
      const content = template[language] || template.english;

      const compiledTemplate = Handlebars.compile(content.body);
      const htmlToSend = compiledTemplate({
        user: driver.name,
        reason: body.reason,
      });

      const subject = await this.commonService.addProductName(content.subject);

      await this.commonService.sendmail(
        driver.email,
        subject || 'Your Account Has Been Blocked',
        null,
        htmlToSend,
      );
    } catch (error) {
      throw error;
    }
  }

  async driver_booking_list(id, page, limit) {
    let options = await this.commonService.set_options(page, limit);
    try {
      let data_to_aggregate = [
        await this.customerAggragation.driver_match(id),
        await this.customerAggragation.customer_lookup(),
        await this.customerAggragation.driver_lookup(),
        await this.customerAggragation.unwind__customerdata(),
        await this.customerAggragation.unwind_driverdata(),
        await this.customerAggragation.project(),
        await this.customerAggragation.face_set(options),
      ];
      const data = await this.model.booking.aggregate(data_to_aggregate);

      return { count: data[0]?.count[0]?.count, data: data[0]?.data };
    } catch (error) {
      throw error;
    }
  }

  async driver_vehicle_detail(id) {
    try {
      const data = await this.model.vehicle_detail
        .findOne({ _id: id })
        .populate('vehicle_id vehicle_manufacture_id');
      return { data: data };
    } catch (error) {
      throw error;
    }
  }

  async SetExpiryDate(body, id) {
    try {
      await this.model.vehicle_detail.updateOne(
        { _id: body.vehicle_detail_id },
        {
          insurance_expiry_date: body.insurance_expiry_date,
          registration_expiry_date: body.registration_expiry_date,
        },
      );
      await this.model.drivers.updateOne(
        { _id: id },
        { licence_expiry_date: body.licence_expiry_date },
      );
      return { message: 'successfully set dates' };
    } catch (error) {
      throw error;
    }
  }
  async edit_vehicle_details(vehicleDetailDto, driver_id) {
    try {
      let finalMessage;
      const update_data: any = {};
      const existingVehicle = await this.model.vehicle_detail.findOne({
        _id: vehicleDetailDto.vehicle_detail_id,
      });
      const vehicle_detail = await this.model.vehicle_detail.findOneAndUpdate(
        { _id: vehicleDetailDto.vehicle_detail_id },
        {
          $set: {
            ...vehicleDetailDto,
            status: 'requested',
          },
        },
        {
          new: true,
        },
      );
      if (vehicleDetailDto.edit_items) {
        let messages = [];

        if (vehicleDetailDto.edit_items.includes('model')) {
          messages.push('Model');
        }
        if (vehicleDetailDto.edit_items.includes('category')) {
          messages.push('category');
        }
        if (vehicleDetailDto.edit_items.includes('color')) {
          messages.push('color');
        }
        if (vehicleDetailDto.edit_items.includes('number')) {
          messages.push('number');
        }
        if (vehicleDetailDto.edit_items.includes('name')) {
          messages.push('Name');
        }

        if (vehicleDetailDto.edit_items.includes('insurance')) {
          update_data.insurance_expiry_date = null;
          messages.push('Insurance');
        }

        if (vehicleDetailDto.edit_items.includes('registration')) {
          update_data.registration_expiry_date = null;
          messages.push('Registration');
        }
        if (vehicleDetailDto.edit_items.includes('comfort')) {
          messages.push('comfort');
        }

        // Concatenate all messages into one string, separated by commas
        finalMessage = messages.join(', ');
        if (finalMessage) {
          finalMessage = 'Driver, update these details ' + finalMessage;
        }

        const vehicleType = await this.model.vehicleType.findOne({
          _id: vehicle_detail.vehicle_id,
        });

        let add_history = {
          driver_id: driver_id,
          vehicle_detail_id: vehicleDetailDto.vehicle_detail_id,
          description: finalMessage,
          vehicle_type: vehicleType.vehicle_type,
          vehicle_name: vehicle_detail.name,
          vehicle_number: vehicle_detail.number,
          created_at: Date.now(),
        };
        await this.model.docsUpdateHistory.create(add_history);
      }

      await this.model.drivers.updateOne(
        { _id: driver_id },
        {
          vehicle_type_id: vehicleDetailDto.vehicle_id,
          is_approved: null,
          is_doc_update: true,
          status: 'offline',
          updated_at: moment().valueOf(),
          alternate_vehicle_types: existingVehicle?.vehicle_id?.toString() !== vehicle_detail.vehicle_id?.toString() ? [] : '$alternate_vehicle_types',
        },
      );
      return { message: 'vehicle update successfully' };
    } catch (error) {
      console.error('error', error);
      throw error;
    }
  }

  async near_me_rides(body) {
    try {
      const nearDrivers = [];
      const drivers = await this.model.drivers.find({
        status: 'online',
        ride_status: 'free',
        is_approved: true,
        is_block: false,
        is_active: true,
        is_deleted: false,
      });
      for (const driver of drivers) {
        const distance = await this.commonService.calculate_radius_distance(
          driver.latitude,
          driver.longitude,
          body.latitude,
          body.longitude,
        );

        if (distance <= 5) {
          nearDrivers.push({
            id: driver._id, // Assuming _id is the driver's ID field
            latitude: driver.latitude,
            longitude: driver.longitude,
            heading: driver.heading,
            vehicle_type_id: driver.vehicle_type_id,
          });
        }
      }
      return { data: nearDrivers };
    } catch (error) {
      throw error;
    }
  }

  async driver_location(body) {
    try {
      const driver = await this.model.drivers.find(
        { _id: body.id },
        { latitude: 1, longitude: 1, heading: 1 },
      );
      return { data: driver };
    } catch (error) {
      throw error;
    }
  }

  async get_driver_vehicles(id, body) {
    try {
      const data = await this.model.vehicle_detail
        .find({ driver_id: id })
        .populate(['vehicle_id'])
        .skip(body.skip)
        .limit(body.limit);
      return { data: data };
    } catch (error) {
      throw error;
    }
  }

  async findCustomer(id) {
    try {
      const data = await this.model.customers.findOne({ _id: id });
      return data;
    } catch (error) {
      throw error;
    }
  }

  async drivers_earnings(id) {
    try {
      let payment;
      let payment_status = '';

      payment = await this.model.payments.find({
        driver_id: new mongoose.Types.ObjectId(id),
      });
      const weeklyData = {};
      for (let data of payment) {
        // Calculate the week starting from Sunday
        const createdAt = new Date(data.created_at);
        const dayOfWeek = createdAt.getDay();
        const startOfWeek = new Date(createdAt);
        startOfWeek.setDate(createdAt.getDate() - dayOfWeek);
        startOfWeek.setHours(0, 0, 0, 0);
        const endOfWeek = new Date(startOfWeek);
        endOfWeek.setDate(startOfWeek.getDate() + 6);
        endOfWeek.setHours(23, 59, 59, 999);
        const weekKey = `${startOfWeek.toISOString()} to ${endOfWeek.toISOString()}`;

        if (!weeklyData[weekKey]) {
          weeklyData[weekKey] = {
            no_of_trips: 0,
            amount_to_be_paid: 0,
            app_commission: 0,
            total_amount_to_be_paid: 0,
            payout_initiated: 0,
          };
        }

        weeklyData[weekKey].no_of_trips += 1;
        weeklyData[weekKey].amount_to_be_paid += data.amount;
        weeklyData[weekKey].app_commission += data.commision_amount;
        weeklyData[weekKey].payout_initiated = data.payout_initiated;
      }

      for (let weekKey in weeklyData) {
        const weekData = weeklyData[weekKey];

        weekData.total_amount_to_be_paid =
          weekData.amount_to_be_paid - weekData.app_commission;
      }

      // Format the response
      const formattedData = [];
      for (let weekKey in weeklyData) {
        const [startOfWeek, endOfWeek] = weekKey.split(' to ');
        const weekData = weeklyData[weekKey];
        const startOfWeekDate = new Date(startOfWeek);
        const endOfWeekDate = new Date(endOfWeek);
        if (weekData.payout_initiated === null) {
          payment_status = 'pending';
        } else {
          payment_status = 'completed';
        }
        formattedData.push({
          week_start: startOfWeekDate.getTime(),
          week_end: endOfWeekDate.getTime(),
          no_of_trips: weekData.no_of_trips,
          amount_to_be_paid: parseFloat(weekData.amount_to_be_paid.toFixed(2)),
          app_commission: parseFloat(weekData.app_commission.toFixed(2)),
          total_amount_to_be_paid: parseFloat(
            weekData.total_amount_to_be_paid.toFixed(2),
          ),
          payout_initiated: weekData.payout_initiated,
          payment_status: payment_status,
        });
      }

      return { data: formattedData };
    } catch (error) {
      throw error;
    }
  }

  async DriverActiveVehicle(driver_id) {
    try {
      const data = await this.model.vehicle_detail.findOne({
        _id: driver_id,
        status: 'active',
      });
      return { data: data };
    } catch (error) { }
  }

  async MakeVehicleActive(vehicle_id, driver_id) {
    try {
      const driver = await this.model.drivers.findOne({ _id: driver_id });
      const update = await this.model.vehicle_detail.findOneAndUpdate(
        { _id: vehicle_id },
        { status: 'requested' },
        { new: true }, // This option returns the updated document
      );
      if (!update) {
        return { message: 'Vehicle not found' };
      }
      let add_history = {
        driver_id: driver_id,
        vehicle_detail_id: vehicle_id,
        description: 'Activate vehicle: ' + update.name + '.',

        created_at: Date.now(),
      };
      await this.model.docsUpdateHistory.create(add_history);

      // Deactivate all other vehicles for the driver
      await this.model.vehicle_detail.updateMany(
        { _id: { $ne: vehicle_id }, driver_id: driver_id },
        { status: 'deactive' },
      );

      // Update the driver with the active vehicle's ID
      await this.model.drivers.updateOne(
        { _id: driver_id },
        {
          vehicle_type_id: update.vehicle_id,
          is_doc_update: true,
          is_approved: null,
          status: 'offline',
          updated_at: moment().valueOf(),
        },
      );
      // if (driver.doc_expiry_type === 'docs_expired') {
      //   await this.model.drivers.updateOne(
      //     { _id: driver_id },
      //     { doc_expiry_type: 'licence_expired' },
      //   );
      // } else if (driver.doc_expiry_type === 'vehicle_docs_expired') {
      //   await this.model.drivers.updateOne(
      //     { _id: driver_id },
      //     { doc_expiry_type: null },
      //   );
      // }
      if (driver.doc_expiry_type?.includes('docs_expired')) {
        await this.model.drivers.updateOne(
          { _id: driver_id },
          { $addToSet: { doc_expiry_type: 'licence_expired' } }, // add without duplicates
        );
      } else if (driver.doc_expiry_type?.includes('vehicle_docs_expired')) {
        await this.model.drivers.updateOne(
          { _id: driver_id },
          { $pull: { doc_expiry_type: 'vehicle_docs_expired' } }, // remove only that type
        );
      }
      return { message: 'Vehicle activated successfully' };
    } catch (error) {
      throw error;
    }
  }

  async check_Expiry_date() {
    try {
      const current_date = moment()
        .startOf('day')
        .subtract(5, 'hour')
        .subtract(30, 'minute')
        .valueOf();

      const drivers = await this.model.drivers.find({
        is_active: true,
        is_approved: true,
      });

      for (const driver of drivers) {
        let isAnyExpired = false;
        let expiredDocs = [];

        // ---------------- LICENCE DOCS ----------------
        if (driver.licence_expiry_date && current_date > driver.licence_expiry_date) {
          isAnyExpired = true;
          expiredDocs.push('licence_expired');
          await this.model.drivers.updateOne(
            { _id: driver._id },
            { licence_expiry_date: null },
          );
        }

        // ---------------- VEHICLE DOCS ----------------
        const vehicleDocs = await this.model.vehicle_detail.findOne({
          driver_id: driver._id,
          status: 'active',
        });

        if (vehicleDocs) {
          if (
            vehicleDocs.insurance_expiry_date &&
            current_date > vehicleDocs.insurance_expiry_date
          ) {
            isAnyExpired = true;
            expiredDocs.push('insurance');
          }

          if (
            vehicleDocs.registration_expiry_date &&
            current_date > vehicleDocs.registration_expiry_date
          ) {
            isAnyExpired = true;
            expiredDocs.push('registration');
          }
        }

        // ---------------- DRIVER DOCS ----------------
        if (driver.documents && driver.documents.length > 0) {
          for (const doc of driver.documents) {
            if (doc.expire_date && current_date > doc.expire_date) {
              isAnyExpired = true;

              if (doc.type_id) {
                const docType = await this.model.documentType
                  .findById(doc.type_id)
                  .lean();

                expiredDocs.push(docType?.name || 'unknown_document');
              }

              await this.model.drivers.updateOne(
                { _id: driver._id, 'documents.type_id': doc.type_id },
                {
                  $set: {
                    'documents.$.is_expired': true,
                  },
                },
              );
            }
          }
        }

        // ---------------- DEACTIVATE DRIVER ----------------
        if (isAnyExpired) {
          await this.model.drivers.updateOne(
            { _id: driver._id },
            {
              is_active: false,
              is_approved: false,
              status: 'offline',
              $addToSet: { doc_expiry_type: { $each: expiredDocs } },
            },
          );

          const session = await this.model.sessions.findOne({
            user_id: driver._id,
          });

          if (session) {
            // ---------------- TEMPLATE FETCH ----------------
            const language = driver?.preferred_language || 'english';

            const template = await this.model.NotificationTemplateModel.findOne(
              {
                key: 'DRIVER_ACCOUNT_INACTIVE_DUE_TO_DOCUMENT_EXPIRY',
              },
            ).lean();

            if (!template || !template[language]) {
              throw new Error(
                'Document expiry notification template not found',
              );
            }

            const title = template[language].title;
            const message = template[language].body;
            // ------------------------------------------------

            let push_data = {
              title: title,
              message: message,
            };

            let data = {
              type: 'document_expiration',
              title: title,
              body: message,
            };

            this.commonService.send_notification(
              push_data,
              session.fcm_token,
              data,
            );
          }

          this.sent_docs_expire_email(driver);

          // ---------------- VEHICLE DOC CLEANUP ----------------
          if (vehicleDocs) {
            let docExpiryTypes = [...(driver.doc_expiry_type || [])];

            if (
              current_date > vehicleDocs.insurance_expiry_date &&
              current_date > vehicleDocs.registration_expiry_date
            ) {
              if (!docExpiryTypes.includes('vehicle_docs_expired')) {
                docExpiryTypes.push('vehicle_docs_expired');
              }

              await this.model.vehicle_detail.updateOne(
                { _id: vehicleDocs._id },
                {
                  insurance_expiry_date: null,
                  registration_expiry_date: null,
                },
              );
            } else if (current_date > vehicleDocs.insurance_expiry_date) {
              if (!docExpiryTypes.includes('licence_insurance_expired')) {
                docExpiryTypes.push('licence_insurance_expired');
              }

              await this.model.vehicle_detail.updateOne(
                { _id: vehicleDocs._id },
                {
                  insurance_expiry_date: null,
                },
              );
            } else if (current_date > vehicleDocs.registration_expiry_date) {
              if (!docExpiryTypes.includes('licence_registration_expired')) {
                docExpiryTypes.push('licence_registration_expired');
              }

              await this.model.vehicle_detail.updateOne(
                { _id: vehicleDocs._id },
                {
                  registration_expiry_date: null,
                },
              );
            }

            await this.model.drivers.updateOne(
              { _id: driver._id },
              { doc_expiry_type: docExpiryTypes },
            );
          }
        }
      }
    } catch (error) {
      throw error;
    }
  }

  // async sent_docs_expire_email(data) {
  //   try {
  //     const currentDir = __dirname;
  //     const cabAppDir = path.resolve(currentDir, '../../');
  //     console.log('hello', cabAppDir);

  //     let file_path = path.join(
  //       __dirname,
  //       '../../dist/email-template/docs-expired.hbs',
  //     );

  //     console.log('file_path', file_path);
  //     let html = fs.readFileSync(file_path, { encoding: 'utf-8' });

  //     // Compile the template

  //     const template = Handlebars.compile(html);
  //     const templatedata = {
  //       driverName: data.name,
  //     };
  //     const htmlToSend = template(templatedata);

  //     let mailData = {
  //       to: data.email,
  //       subject:
  //         'Action Required: Your Utrav Account is Inactive Due to Expired Documents',
  //       html: htmlToSend,
  //     };
  //     await this.commonService.sendmail(
  //       mailData.to,
  //       mailData.subject,
  //       null,
  //       mailData.html,
  //     );
  //   } catch (error) {
  //     throw error;
  //   }
  // }

  async sent_docs_expire_email(data) {
    try {
      const template = await this.model.EmailTemplateModel.findOne({
        name: 'docs-expired',
      });

      const language = this.commonService.getUserLanguage(null, data);
      const content = template[language] || template.english;

      const compiledTemplate = Handlebars.compile(content.body);
      const htmlToSend = compiledTemplate({
        driverName: data.name,
      });

      const subject = await this.commonService.addProductName(content.subject);

      await this.commonService.sendmail(
        data.email,
        subject ||
        'Action Required: Your Utrav Account is Inactive Due to Expired Documents',
        null,
        htmlToSend,
      );
    } catch (error) {
      throw error;
    }
  }

  // async edit_licence(body, driver_id) {
  //   try {
  //     await this.model.drivers.updateOne(
  //       { _id: driver_id },
  //       {
  //         licence_back_image: body.licence_back_image,
  //         licence_front_image: body.licence_front_image,
  //         is_approved: null,
  //         is_doc_update: true,
  //       },
  //     );

  //     return { message: 'successfully update' };
  //   } catch (error) {
  //     console.log('error', error);
  //     throw error;
  //   }
  // }

  async edit_licence(body: UpdateLicenceDto, driver_id: string) {
    try {
      const driver = await this.model.drivers.findById(driver_id).lean();
      if (!driver) throw new BadRequestException('Driver not found');
      if (body.aadhaar_number) {
        const existingAadhaar = await this.model.drivers.findOne({
          aadhaar_number: body.aadhaar_number,
          _id: { $ne: new Types.ObjectId(driver_id) },
        })

        if (existingAadhaar) {
          throw new HttpException({
            error_code: "DUPLICATE_AADHAAR",
            error_description: "Aadhaar number already exists.",
          }, HttpStatus.BAD_REQUEST);
        }
      }

      const update_data: any = {
        licence_expiry_date: body.licence_expiry_date,
        licence_front_image: body.licence_front_image,
        licence_back_image: body.licence_back_image,
        aadhaar_front_image: body.aadhaar_front_image,
        aadhaar_back_image: body.aadhaar_back_image,
        pan_front_image: body.pan_front_image,
        pan_back_image: body.pan_back_image,
        license_number: body.license_number,
        pan_number: body.pan_number,
        aadhaar_number: (body.aadhaar_number.replace(/\D/g, '')),
        is_approved: null,
        is_doc_update: true,
        updated_at: moment().valueOf(),
      };

      await this.model.drivers.updateOne({ _id: driver_id }, { $set: update_data });

      return { message: 'Documents updated successfully' };
    } catch (error) {
      if (error?.code === 11000 && error?.keyPattern?.aadhaar_number) {
        throw new HttpException(
          {
            error_code: 'DUPLICATE_AADHAAR',
            error_description: 'Aadhaar number already exists',
          },
          HttpStatus.CONFLICT,
        );
      }
      console.error('Error updating driver documents:', error);
      throw error;
    }
  }

  async DocUpdateHistory(driver_id, page, limit) {
    try {
      const driver_vehicle_history = await this.model.docsUpdateHistory
        .find({ driver_id: driver_id })
        .sort({ created_at: -1 }) // Sort by updatedAt field in descending order
        .skip((page - 1) * limit) // Skip documents for pagination
        .limit(limit)
        .populate({
          path: 'vehicle_detail_id',
          populate: {
            path: 'vehicle_id',
          },
        });

      const driver_vehicle_history_count = await this.model.docsUpdateHistory
        .countDocuments({ driver_id: driver_id })
        .sort({ created_at: -1 }) // Sort by updatedAt field in descending order
        .skip((page - 1) * limit) // Skip documents for pagination
        .limit(limit)
        .populate({
          path: 'vehicle_detail_id',
          populate: {
            path: 'vehicle_id',
          },
        });

      return {
        count: driver_vehicle_history_count,
        data: driver_vehicle_history,
      };
    } catch (error) {
      throw error;
    }
  }

  async GetOngoingBookings(driver_id) {
    try {
      let ongoingBookingExist = await this.model.booking.findOne({
        driver_id: driver_id,
        booking_status: BookingStatus.Accept,
      });
      if (ongoingBookingExist) {
        let customer = await this.model.customers.findOne({
          _id: ongoingBookingExist.customer_id,
        });
        const driver = await this.model.drivers.findOne(
          { _id: ongoingBookingExist.driver_id },
          { latitude: 1, longitude: 1, heading: 1, socket_id: 1 },
        );
        let data = {
          customer_socket_id: customer?.socket_id,
          driver: driver,
          booking: ongoingBookingExist,
        };
        return data;
      }
    } catch (error) {
      throw error;
    }
  }

  async generateMapImage(body: any) {
    try {
      const url = await this.commonService.generateStaticRouteImage(
        body.origin,
        body.destination,
        body.waypoints,
      );
      return url;
    } catch (error) {
      console.error('Error generating static route image:', error);
      return { staticMapUrl: null };
    }
  }

  async findDriversInSameCity(pick_up_lat: string, pick_up_long: string) {
    try {
      // Step 1: Reverse Geocode the pickup location to get the city name
      const pickupCity = await this.commonService.reverseGeocode(
        pick_up_lat,
        pick_up_long,
      );
      // Step 2: Find all active drivers
      const drivers = await this.model.drivers.find(
        {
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
        // Step 4: Compare the driver's city with the pickup city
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

  async driverPayoutList() {
    try {
      let amount_due_to_app = 0;
      let amount_due_to_driver = 0;
      let total_amount = 0;

      let driverData = [];
      const data = await this.model.payments.find();
      const uniqueDriverIds = new Set(
        data.map((fetchDriver) => fetchDriver.driver_id.toString()),
      );
      for (const driver of uniqueDriverIds) {
        let driver_data = await this.model.drivers.findOne({
          _id: driver,
        });
        const driver_online_payment = await this.model.payments.find({
          driver_id: driver,
          payment_type: Payment_type.Card,
        });
        const driver_cash_payment = await this.model.payments.find({
          driver_id: driver,
          payment_type: Payment_type.Cash,
        });
        for (const cash of driver_cash_payment) {
          amount_due_to_app = cash.commision_amount;
        }
        for (const online of driver_online_payment) {
          amount_due_to_driver = online.payout_amount;
        }
        total_amount = amount_due_to_driver - amount_due_to_app;
        driverData.push({
          driver_data,
          total_amount: total_amount,
        });
        return { data: driverData };
      }
    } catch (error) {
      throw error;
    }
  }

  async editCommision(body: EditCommission) {
    try {
      await this.model.drivers.updateOne(
        { _id: body.id },
        { commission: body.commission },
      );
      return {
        message: 'successfully updated',
      };
    } catch (error) {
      throw error;
    }
  }

  async driverPayoutTransactionExport(body) {
    try {
      let booking_data = [];
      let total_bookings = 0;
      let total_vat = 0;
      let payment_due_to_app = 0;
      let payment_due_to_driver = 0;
      let driver_name = '';
      let driver_phone = '';
      let driver_country_code = '';
      let payment_settled = '';

      let data = await this.model.driverPayoutHistory.findOne({ _id: body.id });
      let driver_detail = await this.model.drivers.findOne({
        _id: data.driver_id,
      });
      driver_name = driver_detail.name;
      driver_phone = driver_detail.phone;
      driver_country_code = driver_detail.country_code;

      let payment = await this.model.payments.find({
        driver_id: data.driver_id,
        created_at: { $gte: data.week_start, $lte: data.week_end },
      });

      let payment_cash = await this.model.payments.find({
        driver_id: data.driver_id,
        payment_type: 'cash',
        created_at: { $gte: data.week_start, $lte: data.week_end },
      });
      let payment_online = await this.model.payments.find({
        driver_id: data.driver_id,
        payment_type: { $ne: 'cash' },
        created_at: { $gte: data.week_start, $lte: data.week_end },
      });
      for (let cash of payment_cash) {
        let cash_booking = await this.model.booking.findOne({
          _id: cash.booking_id,
        });
        payment_due_to_app = cash_booking.gst + cash.commision_amount;
      }
      for (let online of payment_online) {
        let online_booking = await this.model.booking.findOne({
          _id: online.booking_id,
        });

        payment_due_to_driver =
          (online_booking?.gst || 0) + online.commision_amount;
      }
      for (const booking_payment of payment) {
        let booking = await this.model.booking.findOne({
          _id: booking_payment.booking_id,
        });
        total_bookings += 1;
        total_vat += booking?.gst || 0;
        booking_data.push({
          booking_id: booking.booking_id,
          payment_mode: booking.payment_method,
          trip_amount: booking.total_amount,
          vat: booking.gst,
          app_commission: booking_payment.commision_amount,
          driver_earning:
            booking.total_amount -
            (booking?.gst || 0) -
            booking_payment.commision_amount,
        });
      }
      if (payment_due_to_app <= payment_due_to_driver) {
        payment_settled = 'Yes';
      } else {
        if (driver_detail.pending_submit_cash > 0) {
          payment_settled = 'No';
        } else {
          payment_settled = 'Yes';
        }
      }
      return {
        driver_name: driver_name,
        driver_country_code: driver_country_code,
        driver_phone: driver_phone,
        total_bookings: total_bookings,
        total_vat: total_vat,
        payment_due_to_app: payment_due_to_app,
        payment_due_to_driver: payment_due_to_driver,
        payment_settled: payment_settled,
        booking_data: booking_data,
      };
    } catch (error) {
      throw error;
    }
  }

  async getDriverServiceType(fleet_id) {
    try {
      if (fleet_id) {
        const fleet = await this.model.Fleet.findById(fleet_id);
        return {
          service_type: fleet?.service_type,
        };
      } else {
        const config = await this.model.appConfiguration.findOne();
        return {
          service_type: config?.driver_service_type,
        };
      }
    } catch (error) {
      throw error;
    }
  }

  async driverTrackList(body, fleetId) {
    try {
      let response = [];
      let search = {};
      let query = {};

      if (fleetId) {
        query = {
          fleet_id: fleetId
        }
      }

      if (body.search) {
        search = {
          $or: [
            { name: { $regex: body?.search, $options: 'i' } },
            {
              $expr: {
                $regexMatch: {
                  input: { $concat: ['$country_code', '$phone'] },
                  regex: body?.search,
                  options: 'i',
                },
              },
            },
          ],
        };
      }
      // Fetch the drivers based on the condition
      let data = await this.model.drivers.find(
        { latitude: { $ne: null }, longitude: { $ne: null }, ...search, ...query },
        {
          name: 1,
          latitude: 1,
          longitude: 1,
          country_code: 1,
          phone: 1,
          status: 1,
          vehicle_type_id: 1,
        },
      );

      for (const driver_vehicle of data) {
        try {
          // Fetch vehicle type based on the vehicle detail
          let vehicle = await this.model.vehicleType.findOne({
            _id: driver_vehicle?.vehicle_type_id,
          });

          // Push the driver data along with vehicle details into response
          response.push({
            name: driver_vehicle.name,
            latitude: driver_vehicle.latitude,
            longitude: driver_vehicle.longitude,
            country_code: driver_vehicle.country_code,
            phone: driver_vehicle.phone,
            status: driver_vehicle.status,
            vehicle,
          });
        } catch (err) {
          console.error(
            'Error fetching vehicle data for driver:',
            driver_vehicle._id,
            err,
          );
          continue; // Skip this driver if there's an error
        }
      }

      return { data: response };
    } catch (error) {
      throw error;
    }
  }

  async getActiveDocuments(req: any, dto: GetPaginationDto) {
    try {
      const { pagination, limit } = dto;
      const language = req.headers['language'] || 'english';

      const conditions = {
        is_deleted: false,
        status: DocumentStatus.ACTIVE,
      };

      const options = await this.commonService.set_options(pagination, limit);
      const data = await this.model.documentType.find(conditions, {}, options);
      const count = await this.model.documentType.countDocuments(conditions);

      return {
        message: 'Data Found',
        data: {
          data,
          count,
        },
      };
    } catch (error) {
      throw error;
    }
  }

  async getWeeklySummary(driverId: string, weekStart: string) {
    if (!weekStart || !moment(weekStart, moment.ISO_8601, true).isValid()) {
      throw new BadRequestException(
        'Invalid week_start. Expected format: YYYY-MM-DD',
      );
    }
    // 1. Parse dates using Moment
    // WeekStart is expected to be the start date string (e.g. YYYY-MM-DD)
    const startDate = moment(weekStart, 'YYYY-MM-DD', true).startOf('day');
    const endDate = startDate.clone().add(6, 'days').endOf('day');

    const startTs = startDate.valueOf();
    const endTs = endDate.valueOf();

    const result_driver_id = new mongoose.Types.ObjectId(driverId);

    const paymentsForDriver = await this.model.payments
      .find({
        driver_id: result_driver_id,
        created_at: { $gte: startTs, $lte: endTs },
        status: 'completed',
      })
      .lean();

    // 2. Parallel Queries
    // using clean Promise.all
    const [payments, logs, bookings] = await Promise.all([
      // Payments
      this.model.payments
        .find({
          driver_id: result_driver_id,
          created_at: { $gte: startTs, $lte: endTs },
          status: 'completed',
        })
        .lean(),

      // Location Logs (Schema reference is 'Driver' - might need ObjectId, or String depending on populates, but usually ObjectId works for both in Find)
      this.model.DriverLocationLogs.find({
        driver_id: result_driver_id,
        created_at: { $gte: startTs, $lte: endTs },
      }).lean(),

      // Bookings
      this.model.booking
        .find({
          driver_id: result_driver_id,
          booking_status: 'completed',
          created_at: { $gte: startTs, $lte: endTs },
        })
        .lean(),
    ]);

    // 3. Initialize Structures
    const dayMap = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const dailyChart: any = {
      Mon: 0,
      Tue: 0,
      Wed: 0,
      Thu: 0,
      Fri: 0,
      Sat: 0,
      Sun: 0,
    };
    // UI expects full day names for breakdown
    const ridesBreakdown: any = {
      Monday: { total_rides: 0, rides: [] },
      Tuesday: { total_rides: 0, rides: [] },
      Wednesday: { total_rides: 0, rides: [] },
      Thursday: { total_rides: 0, rides: [] },
      Friday: { total_rides: 0, rides: [] },
      Saturday: { total_rides: 0, rides: [] },
      Sunday: { total_rides: 0, rides: [] },
    };
    const dayNameMap = [
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ];

    // 4. Calculate Earnings & Amount Breakdown
    let totalEarnings = 0;
    const amount = {
      cash_collected: 0,
      online_collected: 0,
      app_commission_paid: 0,
    };

    // Process Payments
    for (const payment of payments) {
      if (!payment.amount) continue;

      const pDate = moment(payment.created_at);
      const dayShort = dayMap[pDate.day()];

      // Total Earnings for Graph
      const payAmount = payment.amount || 0;
      dailyChart[dayShort] = (dailyChart[dayShort] || 0) + payAmount;
      totalEarnings += payAmount;

      // Breakdown
      if (payment.payment_type === 'cash') {
        amount.cash_collected += payAmount;
      } else {
        amount.online_collected += payAmount;
      }
      amount.app_commission_paid += payment.commision_amount || 0;
    }

    // 5. Process Bookings (Rides Count & Breakdown)
    const totalRides = bookings.length;

    const user = await this.model.drivers.findOne({ _id: driverId });

    for (const booking of bookings) {
      const bDate = moment(booking.created_at);
      const dayFull = dayNameMap[bDate.day()];

      let convertcurrencydata = {
        base_fee: booking.base_fee,
        coupon_discount: booking.coupon_discount,
        gst: booking.gst,
        total_amount: booking.total_amount,
        waiting_charge: booking.stop_charges,
      };
      const response = await this.bookingService.convert_currency(
        user.preferred_currency,
        convertcurrencydata,
      );

      const formattedBooking = {
        ...booking,
        base_fee: response.convertedBaseFee,
        total_amount: response.convertedTotalAmount,
        gst: response.convertedGstAmount,
        coupon_discount: response.convertedCouponAmount,
        stop_charges: response.convertedStopCharges,
      };

      if (ridesBreakdown[dayFull]) {
        ridesBreakdown[dayFull].rides.push(formattedBooking);
        ridesBreakdown[dayFull].total_rides += 1;
      }
    }

    // 6. Process Location Logs (Online Time & Kms)
    // Logs might use string or enum for phase. Schema checks.
    let totalOnlineMs = 0;
    let totalKmsOnRide = 0;

    for (const log of logs) {
      // Online Time
      if (log.start_time && log.end_time) {
        totalOnlineMs += log.end_time - log.start_time;
      }

      // Kms on Ride
      // Ensure specific checking for 'on_ride' phase
      if (log.phase === 'on_ride' && log.distance) {
        totalKmsOnRide += log.distance;
      }
    }

    // Format Online Time
    const duration = moment.duration(totalOnlineMs);
    const hours = Math.floor(duration.asHours());
    const mins = duration.minutes();
    const onlineTimeStr = `${hours} h ${mins} m`;

    return {
      week_range: {
        start: startTs,
        end: endTs,
        start_date: startDate.format('D MMM'),
        end_date: endDate.format('D MMM'),
      },
      weekly_total: parseFloat(totalEarnings.toFixed(2)),
      chart: dailyChart,
      stats: {
        online: onlineTimeStr,
        rides: totalRides,
        kms_on_ride: parseFloat(totalKmsOnRide.toFixed(2)),
      },
      amount_breakdown: {
        cash_collected: parseFloat(amount.cash_collected.toFixed(2)),
        online_collected: parseFloat(amount.online_collected.toFixed(2)),
        app_commission_paid: parseFloat(amount.app_commission_paid.toFixed(2)),
      },
      weekly_rides_breakdown: ridesBreakdown,
    };
  }
}
