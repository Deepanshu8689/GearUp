import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  CalculatePricingOnAdminDto,
  CreateBookingDto,
  RequestedBy,
  ScheduleBookingDto,
} from './dto/booking.dto';
import { DbService } from 'src/db/db.service';
import { CommonService } from 'src/common/common.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as moment from 'moment';
import * as momentTz from 'moment-timezone';
import { BookingAggregation } from './booking.aggregation';
import { Types } from 'mongoose';
import { BookingGateway } from './booking.gateway';
import { ActivityService } from 'src/activity/activity.service';
import { CouponType } from 'src/coupon/schema/coupon.schema';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';
import { LocationType } from 'src/service-location/schema/services-area.schema';
import {
  JobAssignmentAlgorithm,
  PayoutType,
} from 'src/configuration/schema/app-configuration.schema';
import { CentralPointStatus } from 'src/service-area/schema/services-area.schema';
import { UsersType } from 'src/auth/role/user.role';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';
import { BookingActivites } from 'src/activity/activity-Schema';
import { BookingStatus, BookingType, CommissionType, RequestType } from './schema/booking.schema';
import { BookingService } from './booking.service';
import { PaymentType } from 'src/payment/dto/payment.dto';
import { CompanyRoleType } from 'src/company/schema/company.schema';
import { config } from 'dotenv';

// Type Definitions
interface VehiclePricing {
  city_fees_unit: string;
  comfort_options: any;
  surcharge_price(surcharge_price: any): unknown;
  service_type: any;
  insurance_fees: number;
  airport_pickup_charges: number;
  airport_drop_charges: number;
  hourly_rate: number;
  hourly_max_km: number;
  hourly_km_rate: number;
  distance_price: number;
  base_fare: number;
  interncity_distance_price: number;
  intercity_base_fare: number;
  night_charges: number;
  stop_charges: number;
  city_fees: number;
  infrastructure_fees: number;
  app_commission_value: number;
  app_commission_unit: 'percentage' | 'fixed';
  intercity_commision_percentage: number;
  commission_percentage: number;
  vehicle_id?: any;
  vehicle_range: number;
  cancellation_charges: number;
  base_km: number;
  ac_extra_per_km: number;
}

interface BaseFeeResult {
  base_fee: number;
  return_trip_charges: number;
  insurance_fees: number;
  airport_drop_charges: number;
  airport_pickup_charges: number;
}

interface User {
  _id: Types.ObjectId;
  timeZone?: string;
}

interface BookingCalculation {
  driver_amount: number;
  app_amount: number;
  basic_trip_amount: number;
  payout_gst_amount: number;
  commission_gst_amount: number;
  city_fee: number;
  infrastructure_fee: number;
  insurance_fee: number;
  app_commission: number;
  app_commission_value: number;
  app_commission_unit: string;
  total_amount: number;
  surcharge_amount?: number;
}

interface TimeSlot {
  start_time: string;
  end_time: string;
}

interface SurchargeRecord {
  weekday?: string;
  date?: number;
  availibility_by_day?: {
    time_slots: TimeSlot[];
  };
  start_time?: string;
  end_time?: string;
  toObject?: () => any;
}

interface User {
  _id: Types.ObjectId;
  timeZone?: string;
  pending_amount?: number;
}

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
@Injectable()
export class CreateBookingService {
  private readonly logger = new Logger(CreateBookingService.name);

  @WebSocketServer() server: Server;

  constructor(
    private readonly model: DbService,
    private readonly commonService: CommonService,
    private readonly eventEmitter: EventEmitter2,
    private readonly bookingAggregation: BookingAggregation,
    private readonly bookingGateway: BookingGateway,
    private readonly activityService: ActivityService,
    private readonly cashfreeService: CashfreeService,
    private readonly bookingService: BookingService,
  ) { }

  // ==================== Utility Methods ====================

  private createBookingId(): string {
    const timestamp = Date.now().toString().slice(-5);
    const random = Math.floor(100 + Math.random() * 900);
    return `RC${timestamp}${random}`;
  }

  private async generateOtp(): Promise<number> {
    return Math.floor(1000 + Math.random() * 9000);
  }

  // ==================== Pricing Methods ====================

  async getPricingToConsider(
    lat: string,
    lng: string,
    vehicle_id: string,
    request_type: string,
  ): Promise<VehiclePricing> {
    try {
      const config = await this.model.appConfiguration.findOne();
      const vehiclePricing: any = await this.model.vehicle
        .findOne({ vehicle_id })
        .populate('vehicle_id')
        .lean();

      if (!config.use_service_area) {
        return vehiclePricing;
      }

      const service_area = await this.model.ServiceLocation.findOne({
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
        const serviceAreaPricing = await this.model.serviceAreaPricing
          .findOne({
            vehicle_id: vehiclePricing?.vehicle_id?._id,
            service_area_id: service_area?._id,
          })
          .populate('vehicle_id')
          .lean();

        if (serviceAreaPricing) {
          return {
            ...vehiclePricing,
            ...serviceAreaPricing,
          };
        }
      }

      return vehiclePricing;
    } catch (error) {
      this.logger.error('Error in getPricingToConsider', error);
      throw error;
    }
  }

  // ==================== Surcharge Methods ====================

  private async calculateWeekdays(
    dayName: string,
    current: moment.Moment,
  ): Promise<SurchargeRecord | null> {
    try {
      const record = await this.model.surchargeDates.findOne({
        weekday: dayName.toUpperCase(),
      });

      if (!record?.availibility_by_day?.time_slots?.length) {
        return null;
      }

      const startOfDay = current.clone().startOf('day');

      for (const slot of record.availibility_by_day.time_slots) {
        const [startHour, startMinute] = slot.start_time.split(':').map(Number);
        const [endHour, endMinute] = slot.end_time.split(':').map(Number);

        const start = startOfDay.clone().set({
          hour: startHour,
          minute: startMinute,
          second: 0,
          millisecond: 0,
        });

        const end = startOfDay.clone().set({
          hour: endHour,
          minute: endMinute,
          second: 0,
          millisecond: 0,
        });

        if (current.isBetween(start, end, undefined, '[)')) {
          return {
            ...record.toObject(),
            start_time: slot.start_time,
            end_time: slot.end_time,
          };
        }
      }

      return null;
    } catch (error) {
      this.logger.error('Error in calculateWeekdays', error);
      throw error;
    }
  }

  async checkSurchargeDate(
    vehicle_id: string,
    lat: number,
    long: number,
    timeZone: string = 'Asia/Kolkata',
    scheduleTime?: number,
  ): Promise<number | null> {
    try {
      const current = scheduleTime
        ? momentTz.tz(scheduleTime, timeZone)
        : momentTz.tz(timeZone);

      const dayName = current.format('dddd');
      const currentTime = current.format('HH:mm');

      const startOfDay = current.clone().startOf('day').valueOf();
      const endOfDay = current.clone().endOf('day').valueOf();

      // Weekday-based surcharge
      const weekdayRecord = await this.calculateWeekdays(dayName, current);

      // Date-based surcharge
      const dateRecord = await this.model.surchargeDates.findOne({
        date: { $gte: startOfDay, $lte: endOfDay },
      });

      const record = weekdayRecord ?? dateRecord;

      // Driver availability fallback
      if (!record) {
        const driverAvailabilitySurcharge =
          await this.model.surchargeDates.findOne({
            vehicle_id,
            no_of_driver: { $gte: 5 },
          });

        if (driverAvailabilitySurcharge) {
          const openHistory = await this.model.surchargeHistory.findOne({
            vehicle_id,
            end_time: null,
          });

          if (!openHistory) {
            await this.model.surchargeHistory.create({
              vehicle_id,
              start_time: moment().valueOf(),
            });
          }

          const vehicle = await this.model.vehicle.findOne({
            vehicle_id,
            is_active: true,
          });

          return Number(vehicle?.surcharge_price || 0);
        } else {
          await this.model.surchargeHistory.updateOne(
            { vehicle_id, end_time: null },
            { end_time: moment().valueOf() },
          );
        }

        return null;
      }

      // Apply surcharge if within time slot
      const { start_time, end_time } = record;

      if (currentTime >= start_time && currentTime <= end_time) {
        const vehicle = await this.model.vehicle.findOne({
          vehicle_id,
          is_active: true,
        });

        return parseInt(vehicle?.surcharge_price.toString()) ?? null;
      }

      return null;
    } catch (error) {
      this.logger.error('Error in checkSurchargeDate', error);
      throw error;
    }
  }


  calculate_according_to_kms(distance: number, pricing: any): number {
    // console.log("distanceee", distance)
    // console.log("pricingggggggggg", pricing)
    const fare = Number(pricing.base_fare || 0);
    // console.log("fare", fare)
    const twoPrice = fare + Number(pricing.base_fee_two_km);
    // console.log("twoPrice", twoPrice)
    const threePrice = twoPrice + Number(pricing.base_fee_three_km);
    // console.log("threePrice", threePrice)
    const fivePrice = threePrice + ((5 - 3) * Number(pricing.base_fee_five_km));
    // console.log("fivePrice", fivePrice)
    const eightPrice = fivePrice + ((8 - 5) * Number(pricing.base_fee_eight_km));
    // console.log("eightPrice", eightPrice)
    const twelvePrice = eightPrice + ((12 - 8) * Number(pricing.base_fee_twelve_km));
    // console.log("twelvePrice", twelvePrice)
    const twelvePlusPrice = twelvePrice + ((distance - 12) * Number(pricing.base_fee_upto_twelve_km));

    if (distance <= 1) {
      return fare;
    }
    if (distance > 1 && distance < 2) {
      return Number(twoPrice)
    }
    if (distance > 2 && distance < 3) {
      return Number(threePrice)
    }
    if (distance > 3 && distance < 5) {
      return Number(fivePrice)
    }
    if (distance > 5 && distance < 8) {
      return Number(eightPrice)
    }
    if (distance > 8 && distance < 12) {
      return Number(twelvePrice)
    }
    if (distance > 12) {
      return Number(twelvePlusPrice)
    }

    return Number(fare);
  }


  // ==================== Calculation Methods ====================

  async calculateBaseFee(
    body: CreateBookingDto | any,
    distance: number,
    vehicle_pricing: VehiclePricing,
  ): Promise<BaseFeeResult> {
    try {
      const insuranceFee = Number(vehicle_pricing?.insurance_fees) || 0;

      const airport_pickup_charges = body?.is_airport_pickup
        ? Number(vehicle_pricing?.airport_pickup_charges) || 0
        : 0;

      const airport_drop_charges = body?.is_airport_drop
        ? Number(vehicle_pricing?.airport_drop_charges) || 0
        : 0;

      switch (body.request_type) {
        case RequestType.Daily:
        case RequestType.Hourly: {

          const hourlyRate = Number(vehicle_pricing?.hourly_rate) || 0;
          const totalHours = body.request_type === RequestType.Daily ? 8 : Number(body?.total_hours) || 1;
          const maxKmPerHour = Number(vehicle_pricing?.hourly_max_km || 0);
          const totalKms = maxKmPerHour * totalHours;

          return {
            base_fee: hourlyRate * totalHours,
            return_trip_charges: 0,
            insurance_fees: insuranceFee * totalKms,
            airport_pickup_charges,
            airport_drop_charges,
          };
        }

        case RequestType.Parcel: {
          const perKmPrice = Number(vehicle_pricing?.distance_price) || 0;
          const baseKms = Number(vehicle_pricing?.base_km || 0);

          let base_fee = Number(vehicle_pricing?.base_fare || 0);
          if (distance > baseKms) {
            const extraKms = distance - baseKms;
            base_fee += extraKms * perKmPrice;
          }

          return {
            base_fee:
              base_fee,
            return_trip_charges: 0,
            insurance_fees: insuranceFee * distance,
            airport_pickup_charges,
            airport_drop_charges,
          };
        }
        case RequestType.Ride: {
          let base_fee = this.calculate_according_to_kms(distance, vehicle_pricing);
          // console.log("base feee according to kms", base_fee)

          if (body?.filter?.includes('ac')) {
            const acFees = distance * Number(vehicle_pricing?.ac_extra_per_km || 0);
            base_fee += acFees;
          }

          return {
            base_fee:
              base_fee,
            return_trip_charges: 0,
            insurance_fees: insuranceFee * distance,
            airport_pickup_charges,
            airport_drop_charges,
          };
        }

        case RequestType.intercity: {

          const perKmPrice =
            Number(vehicle_pricing?.interncity_distance_price || 0) || 0;
          const baseKms = Number(vehicle_pricing?.base_km || 0);

          let base_fee = Number(vehicle_pricing?.intercity_base_fare || 0);
          let acFees = 0;

          // if (distance > baseKms) {
          //   const extraKms = distance - baseKms;
          //   console.log("extraKms--------", extraKms)
          //   base_fee += extraKms * perKmPrice;
          // }
          base_fee += distance * perKmPrice;

          if (body?.filter?.includes('ac')) {
            acFees = distance * Number(vehicle_pricing?.ac_extra_per_km || 0);
            base_fee += acFees;
          }

          let return_trip_charges = 0;

          if (body?.return_trip) {
            const returnTripPrice = (distance * perKmPrice) + acFees;
            base_fee += returnTripPrice;
            return_trip_charges = returnTripPrice;
          }

          if (body?.night_stay) {
            base_fee += Number(vehicle_pricing?.night_charges || 0);
          }

          return {
            base_fee: base_fee,
            return_trip_charges,
            insurance_fees: insuranceFee * distance,
            airport_pickup_charges,
            airport_drop_charges,
          };
        }

        default:
          throw new HttpException(
            'Invalid request_type',
            HttpStatus.BAD_REQUEST,
          );
      }
    } catch (error) {
      throw new HttpException(
        error?.message || 'Failed to calculate base fee',
        error?.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async calculateCouponDiscount(
    coupon_id: string,
    base_fee: number,
    user_id: string,
    surcharge_amount: number,
    locationSurchargeMultiplier: number = 1,
  ): Promise<number> {
    try {
      let finalBaseFee = base_fee;

      if (surcharge_amount > 1) {
        finalBaseFee *= surcharge_amount;
      }

      if (locationSurchargeMultiplier > 1) {
        finalBaseFee *= locationSurchargeMultiplier;
      }

      const coupon: any = await this.model.coupons.findOne({ _id: coupon_id });

      if (!coupon) {
        return 0;
      }

      if (coupon.type === CouponType.OneTime) {
        await this.model.coupons.updateOne(
          { _id: coupon._id },
          {
            $addToSet: { used_by: user_id },
            $set: { date_of_use: Date.now() },
          },
        );
      }

      const discountAmount =
        (Number(coupon.discount_percentage || 0) / 100) * finalBaseFee;

      return Math.min(
        discountAmount,
        Number(coupon.maximum_discount_amount || 0),
      );
    } catch (error) {
      this.logger.error('Error in calculateCouponDiscount', error);
      throw error;
    }
  }

  async calculateBookingAmount(
    base_fee: number,
    coupon_amount: number,
    surcharge_amount: number = 1,
    locationSurchargeMultiplier: number = 1,
    commission_percentage: number = 10,
    pricing: VehiclePricing,
    insurance_fees: number = 0,
    is_airport_pickup: boolean,
    is_airport_drop: boolean,
    tip_amount: number = 0,
    payment_method: string,
  ): Promise<BookingCalculation> {
    try {
      const config = await this.model.appConfiguration.findOne().lean();

      const driverGstPct = Number(config?.tax?.payout_tax_percentage) || 0;
      const appGstPct = Number(config?.tax?.commission_tax_percentage) || 0;

      // const cityFee = Number(pricing?.city_fees) || 0;
      const infrastructureFee = Number(pricing?.infrastructure_fees) || 0;

      // Apply surcharge
      const surchargeMultiplier =
        (surcharge_amount || 1) * (locationSurchargeMultiplier || 1);

      console.log('surchargeMultiplier', surchargeMultiplier)

      const surcharge = (base_fee * surchargeMultiplier) - base_fee;

      const driverBaseAmount = base_fee * surchargeMultiplier;

      // Platform commission
      const platformCommission =
        this.commonService.calculatePlatformCommission(driverBaseAmount, {
          app_commission_value: pricing?.app_commission_value || 0,
          app_commission_unit: pricing?.app_commission_unit || 'percentage',
        });

      const cityFee =
        this.commonService.calculateCityFeeCommission(driverBaseAmount, {
          app_commission_value: pricing?.city_fees || 0,
          app_commission_unit: pricing?.city_fees_unit || 'fixed',
        });

      console.log('commission_percentage', commission_percentage)
      const commission_fee_percent = Number(commission_percentage) || 10;
      const commission = driverBaseAmount * commission_fee_percent / 100

      // App earnings before GST
      const appEarningBeforeGst = (platformCommission + infrastructureFee + commission) - coupon_amount;
      console.log('appEarningBeforeGst', appEarningBeforeGst)
      console.log('driverBaseAmount', appEarningBeforeGst)
      console.log('commission', commission)
      console.log('base_fee.....................', base_fee)

      // Driver payout before GST
      const driverPayout = base_fee + (surchargeMultiplier > 1 ? surcharge : 0) - commission;
      console.log('driverPayout', driverPayout)

      // GST calculations
      let payout_gst_amount = driverPayout * (driverGstPct / 100);
      let commission_gst_amount = (appEarningBeforeGst * (appGstPct / 100)) > 0 ? (appEarningBeforeGst * (appGstPct / 100)) : 0;

      if (payment_method === "cash") {
        payout_gst_amount = 0;
        commission_gst_amount = 0;
      }


      // Basic trip amount (before GST)
      // const basic_trip_amount =
      //   base_fee +
      //   (surchargeMultiplier > 1 ? surcharge : 0) -
      //   coupon_amount +
      //   platformCommission +
      //   infrastructureFee;

      const basic_trip_amount =
        base_fee +
        (surchargeMultiplier > 1 ? surcharge : 0) +
        platformCommission +
        infrastructureFee;

      // Final customer amount
      const total_amount =
        basic_trip_amount +
        insurance_fees +
        cityFee +
        (is_airport_pickup === true ? Number(pricing.airport_pickup_charges) : 0) +
        (is_airport_drop === true ? Number(pricing.airport_drop_charges) : 0) +
        payout_gst_amount +
        commission_gst_amount - coupon_amount + tip_amount; // apply discount

      console.log("total_amount....", {
        basic_trip_amount,
        insurance_fees,
        cityFee,
        airport_pickup_charges: (is_airport_pickup === true ? Number(pricing.airport_pickup_charges) : 0),
        airport_drop_charges: (is_airport_drop === true ? Number(pricing.airport_drop_charges) : 0),
        payout_gst_amount,
        commission_gst_amount
      })
      console.log('total_amount', total_amount)

      return {
        driver_amount: Number(driverPayout.toFixed(2)),
        app_amount: Number(appEarningBeforeGst.toFixed(2)),
        basic_trip_amount: Number(basic_trip_amount.toFixed(2)),
        payout_gst_amount: Number(payout_gst_amount.toFixed(2)),
        commission_gst_amount: Number(commission_gst_amount.toFixed(2)),
        city_fee: cityFee,
        infrastructure_fee: infrastructureFee,
        insurance_fee: insurance_fees,
        app_commission: Number(platformCommission.toFixed(2)),
        app_commission_value: pricing?.app_commission_value || 0,
        app_commission_unit: pricing?.app_commission_unit || 'percentage',
        total_amount: Number(total_amount.toFixed(2)),
        surcharge_amount: surcharge
      };
    } catch (error) {
      this.logger.error('Error in calculateBookingAmount', error);
      throw error;
    }
  }

  // ==================== Booking Creation Methods ====================

  private async saveBookingPayload(
    body: CreateBookingDto | any,
    calculation_data: BookingCalculation,
    coupon_amount: number,
    user_id: string,
    distance: number,
    base_fee: number,
    base_fee_discount: number,
    vehicle_pricing: VehiclePricing,
    dispatcher_id?: string,
    return_trip_charges: number = 0,
    insurance_fees: number = 0,
    airport_pickup_charges: number = 0,
    airport_drop_charges: number = 0,
    commission_percentage: number = 0,
    pending_amount: number = 0,
    vehicle_type_group?: string,
  ) {
    try {
      const booking_id = await this.createBookingId();
      const stops = body.stops || [];
      const otp = await this.generateOtp();
      const night_stay_charges = body?.night_stay
        ? Number(vehicle_pricing?.night_charges) || 0
        : 0;

      let is_ac_non_ac = false;
      const acRequired = body?.filter?.includes("ac") || body?.filter?.includes("both");

      if (acRequired) {
        is_ac_non_ac = true;
      }

      const base_fare = Number(base_fee);
      // Number(base_fee) -
      // Number(return_trip_charges) -
      // night_stay_charges -
      // Number(airport_pickup_charges) -
      // Number(airport_drop_charges);

      const config = await this.model.appConfiguration.findOne().lean();
      const isBroadcast =
        config?.job_asign_algorithm === JobAssignmentAlgorithm.Broadcast;

      const total_amount = Number(calculation_data?.total_amount?.toFixed(2)) + Number(pending_amount);

      const create_data: any = {
        request_type: body.request_type,
        sender_name: body.sender_name,
        sender_country_code: body.sender_country_code,
        sender_number: body.sender_number,
        receiver_name: body.receiver_name,
        receiver_country_code: body.receiver_country_code,
        receiver_number: body.receiver_number,
        parcel_details: body.parcel_details,
        booking_id,
        pickup_address: body.pickup_address,
        pickup_lat: body.pick_up_lat,
        pickup_long: body.pick_up_long,
        drop_address: body.drop_address,
        drop_lat: body.drop_lat,
        drop_long: body.drop_long,
        stops,
        vehicle_id: vehicle_type_group ? null : body.vehicle_id,
        vehicle_type_group: vehicle_type_group || null,
        vehicle_name: body.vehicle_name,
        payment_method: body.payment_method,
        coupon_id: body.coupon_id,
        base_fee: Number(base_fare.toFixed(2)),
        commission_gst_amount: calculation_data?.commission_gst_amount?.toFixed(2),
        payout_gst_amount: calculation_data?.payout_gst_amount?.toFixed(2),
        gst:
          parseFloat(calculation_data?.commission_gst_amount?.toFixed(2)) +
          parseFloat(calculation_data?.payout_gst_amount?.toFixed(2)),
        coupon_discount: coupon_amount?.toFixed(2),
        total_amount: total_amount.toFixed(2),
        distance_in_km: distance,
        schedule_date: body.scheduled_date ? body.scheduled_date : body.schedule_date,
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
            ? Number(vehicle_pricing?.hourly_max_km || 0) * Number(body?.total_hours || 0)
            : body?.request_type === 'daily' ? Number(vehicle_pricing?.hourly_max_km || 0) * Number(body?.total_hours || 0)
              : 0,
        ride_otp: otp,
        created_at: Date.now(),
        dispatcher_id,
        payment_method_id: body.payment_method_id,
        return_trip: body?.return_trip ?? false,
        night_stay: body?.night_stay ?? false,
        night_stay_charges: Number(night_stay_charges),
        return_trip_charges: Number(return_trip_charges),
        gender_prefrence: body?.gender_prefrence,
        total_rental_hours:
          body?.request_type === 'hourly' || body?.request_type === 'daily' ? body?.total_hours : 0,
        total_hours: (body?.request_type === 'hourly' || body?.request_type === 'daily') ? 1 : 0,
        app_commission: calculation_data?.app_commission,
        app_commission_value: calculation_data?.app_commission_value,
        app_commission_unit: calculation_data?.app_commission_unit,
        infrastructure_fees: vehicle_pricing?.infrastructure_fees || 0,
        insurance_fees: insurance_fees || 0,
        insurance_fees_multiplier: vehicle_pricing?.insurance_fees || 0,
        city_fees: calculation_data?.city_fee || 0,
        city_fees_unit: vehicle_pricing?.city_fees_unit || 'fixed',
        commission_percentage: Number(commission_percentage) || 0,
        airport_pickup_charges,
        airport_drop_charges,
        is_request_type_broadcast: isBroadcast,
        basic_trip_amount: Number(calculation_data?.basic_trip_amount.toFixed(2)),
        total_trip_price_to_be_paid_by_customer: calculation_data?.total_amount,
        company_id: body?.company_id ? new Types.ObjectId(body?.company_id) : null,
        company_client_id: body?.company_client_id ? new Types.ObjectId(body?.company_client_id) : null,
        requested_by: body.requested_by,
        cancellation_charges: vehicle_pricing?.cancellation_charges || 0,
        booking_for: body?.booking_for,
        tip_driver: Number(body?.tip || 0),
        is_ac_non_ac,
        cancellation_charges_applied: pending_amount,
      };

      if (body.requested_by !== RequestedBy.Driver) {
        create_data.customer_id = user_id;
      }

      const data = await this.model.booking.create(create_data);
      this.logger.log(`New booking created: ${data.booking_id}`);

      let {
        payout_amount
      } = await this.commonService.newCalculatePayout(data, false);

      await this.model.booking.updateOne({ _id: data._id }, { you_earn: payout_amount });

      return data;
    } catch (error) {
      this.logger.error('Error in saveBookingPayload', error);
      throw error;
    }
  }

  async createBooking(
    bookingDto: CreateBookingDto | ScheduleBookingDto,
    user_type: UsersType,
    user_id: string,
  ) {
    console.log('$$$$$$$$$$$$$$$$$$$$$$$$$$$$$');
    try {
      const { booking_type } = bookingDto;

      const customer: any = await this.model.customers.findById({
        _id: new Types.ObjectId(user_id),
      });

      const is_corporate_user = await this.model.CompanyRiderModel.findOne({
        user: new Types.ObjectId(user_id),
        is_deleted: false,
        is_active: true,
      });

      const corporate: any = await this.model.CompanyModel.findById({
        _id: is_corporate_user ? new Types.ObjectId(is_corporate_user?.company) : new Types.ObjectId(user_id),
      });

      // let user = user_type === UsersType.Customer ? customer : corporate;
      let user = customer;

      if (
        !bookingDto?.vehicle_id &&
        bookingDto?.requested_by === RequestedBy.Driver
      ) {
        user = await this.model.drivers.findById(user_id);
        bookingDto.vehicle_id = user?.vehicle_type_id;
      }

      if (bookingDto.vehicle_type_group && !bookingDto.vehicle_id) {
        const vehicleType = await this.model.vehicleType.find({
          vehicle_type_group: bookingDto.vehicle_type_group,
        }).lean();
        if (vehicleType) {
          // console.log("vehcieTYpessssss:", vehicleType)
          bookingDto.vehicle_id = vehicleType[0]?._id.toString();
        }
      }

      switch (booking_type) {
        case BookingType.Current:
          return await this.createCurrentBooking(bookingDto, user_type, user, is_corporate_user, corporate);

        case BookingType.Schedule:
          return await this.createScheduledBooking(bookingDto, user_type, user?._id.toString(), is_corporate_user, corporate);

        default:
          throw new BadRequestException('Invalid booking type');
      }
    } catch (error) {
      this.logger.error('Error in createBooking', error);
      throw error;
    }
  }

  async createScheduledBooking_(bookingDto: CreateBookingDto | ScheduleBookingDto) {
    try {
      // Implementation pending
      throw new HttpException(
        'Scheduled booking not implemented',
        HttpStatus.NOT_IMPLEMENTED,
      );
    } catch (error) {
      this.logger.error('Error in createScheduledBooking', error);
      throw error;
    }
  }


  getBookingAmount = async (bookingDto: CreateBookingDto, user: User): Promise<any> => {
      try {
        let distanceWithStops = 0;
        let commissionPercentage = 0;
        let couponAmount = 0;
        let baseFeeAfterDiscount = 0;
        const locationSurchargeMultiplier = 1;
  
        // Get pricing
        const vehiclePricing = await this.getPricingToConsider(
          bookingDto.pick_up_lat,
          bookingDto.pick_up_long,
          bookingDto.vehicle_id,
          bookingDto.request_type
        );
  
        // Calculate distance and commission based on request type
        switch (bookingDto.request_type) {
          case RequestType.Hourly:
            distanceWithStops = 0;
            commissionPercentage =
              Number(vehiclePricing?.commission_percentage) || 0;
            break;
  
          case RequestType.Parcel:
          case RequestType.Ride:
            distanceWithStops = await this.commonService.calculateDistanceWithStops(
              bookingDto.pick_up_lat,
              bookingDto.pick_up_long,
              bookingDto.drop_lat,
              bookingDto.drop_long,
              bookingDto.stops,
            );
            commissionPercentage =
              Number(vehiclePricing?.commission_percentage) || 0;
            break;
  
          case RequestType.intercity:
            distanceWithStops =
              await this.commonService.calculateDistanceWithStops(
                bookingDto.pick_up_lat,
                bookingDto.pick_up_long,
                bookingDto.drop_lat,
                bookingDto.drop_long,
                bookingDto.stops,
              );
            commissionPercentage =
              Number(vehiclePricing?.intercity_commision_percentage) || 0;
            break;
  
          default:
            throw new HttpException(
              'Invalid request_type',
              HttpStatus.BAD_REQUEST,
            );
        }
  
        // Calculate base fee
        const {
          base_fee,
          return_trip_charges,
          insurance_fees,
          airport_pickup_charges,
          airport_drop_charges,
        } = await this.calculateBaseFee(
          bookingDto,
          distanceWithStops,
          vehiclePricing,
        );
  
        // Calculate surcharge
        const surchargeMultiplier =
          Number(
            await this.checkSurchargeDate(
              bookingDto.vehicle_id,
              Number(bookingDto.pick_up_lat),
              Number(bookingDto.pick_up_long),
              user?.timeZone,
            ),
          ) || 1;
  
        // Apply coupon
        if (bookingDto?.coupon_id) {
          couponAmount = await this.calculateCouponDiscount(
            bookingDto.coupon_id,
            base_fee,
            user?._id?.toString(),
            surchargeMultiplier,
          );
        }
  
        baseFeeAfterDiscount = base_fee - couponAmount;
  
        // Final calculation
        const calculation_data = await this.calculateBookingAmount(
          base_fee,
          couponAmount,
          surchargeMultiplier,
          locationSurchargeMultiplier,
          commissionPercentage,
          vehiclePricing,
          Number(insurance_fees) || 0,
          bookingDto.is_airport_pickup,
          bookingDto.is_airport_drop,
          bookingDto.tip || 0,
          bookingDto.payment_method || ""
        );
  
        console.log('calculationData', calculation_data)
  
        return calculation_data;
  
      } catch (error) {
        this.logger.error('Error in createCurrentBooking', error);
        throw error;
      }
    }


  async createScheduledBooking(
    bookingDto: ScheduleBookingDto | any,
    user_type: UsersType,
    customer_id: string,
    is_corporate_user,
    corporate: any,
  ) {
    try {
      if (!bookingDto?.request_type) {
        throw new HttpException(
          'request_type is required',
          HttpStatus.BAD_REQUEST,
        );
      }

      const existingSchedules = await this.model.booking.find({
        customer_id,
        booking_type: 'schedule',
        booking_status: { $in: [BookingStatus.Accept, BookingStatus.Request, null] },
      });

      for (const booking of existingSchedules) {
        const scheduleTime = booking.schedule_date;
        const oneHour = 60 * 60 * 1000;

        if (
          bookingDto.scheduled_date >= scheduleTime - oneHour &&
          bookingDto.scheduled_date <= scheduleTime + oneHour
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

      let distanceWithStops = 0;

      switch (bookingDto.request_type) {
        case 'hourly':
          distanceWithStops = 0;
          break;

        case RequestType.Daily:
          distanceWithStops = 0;
          break;

        default:
          distanceWithStops =
            await this.commonService.calculateDistanceWithStops(
              bookingDto.pick_up_lat,
              bookingDto.pick_up_long,
              bookingDto.drop_lat,
              bookingDto.drop_long,
              bookingDto.stops,
            );
          break;
      }

      const vehiclePricing = await this.getPricingToConsider(
        bookingDto.pick_up_lat,
        bookingDto.pick_up_long,
        bookingDto.vehicle_id,
        bookingDto.request_type,
      );

      // if (distanceWithStops > 0 && vehiclePricing.vehicle_range && distanceWithStops > vehiclePricing.vehicle_range) {
      //   throw new HttpException('Distance exceeds vehicle range', HttpStatus.BAD_REQUEST);
      // }

      const {
        base_fee,
        return_trip_charges,
        insurance_fees,
        airport_drop_charges,
        airport_pickup_charges,
      } = await this.calculateBaseFee(
        bookingDto,
        distanceWithStops,
        vehiclePricing,
      );

      console.log('base_fee', base_fee)

      const user: any = await this.model.customers.findById(
        new Types.ObjectId(customer_id),
      );
      const company = await this.model.CompanyModel.findById(
        new Types.ObjectId(user?._id),
      );
      // bookingDto.company_id = user_type === UsersType.Company ? company._id.toString() : null;
      bookingDto.company_id = corporate ? corporate?._id : null;

      const surcharge_amount = await this.checkSurchargeDate(
        bookingDto.vehicle_id,
        Number(bookingDto.pick_up_lat),
        Number(bookingDto.pick_up_long),
        (user && user.timeZone) ? user.timeZone : company?.timezone,
        bookingDto.scheduled_date,
      );

      let couponAmount = 0;

      if (bookingDto.coupon_id) {
        couponAmount = await this.calculateCouponDiscount(
          bookingDto.coupon_id,
          base_fee,
          customer_id,
          surcharge_amount,
        );
      }

      let commission_percentage = 0;

      switch (bookingDto.request_type) {
        case 'intercity':
          commission_percentage =
            vehiclePricing?.intercity_commision_percentage || 0;
          break;

        default:
          console.log('vehiclePricing?.commission_percentage', vehiclePricing)
          commission_percentage =
            vehiclePricing?.commission_percentage || 0;
          break;
      }

      console.log('couponAmount', couponAmount)
      const calculationData = await this.calculateBookingAmount(
        base_fee,
        couponAmount,
        Number(surcharge_amount) || 1,
        1, // location surcharge multiplier
        commission_percentage,
        vehiclePricing,
        Number(insurance_fees) || 0,
        bookingDto.is_airport_pickup,
        bookingDto.is_airport_drop,
        bookingDto.tip || 0,
        bookingDto.payment_method
      );

      console.log('calculationData', calculationData)

      if (bookingDto.payment_method === PaymentType.Pass) {
        const passStatus =
          await this.commonService.checkHaveActivePassForBooking(
            bookingDto.vehicle_id,
            {
              vehicle_id: bookingDto.vehicle_id,
              time: bookingDto.scheduled_date,
            },
          );

        if (!passStatus?.isAvailable) {
          throw new HttpException(
            {
              error_code: 'No active pass available for this booking.',
              error_description:
                'No active pass available for this booking.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      if (bookingDto.payment_method === PaymentType.Credit && is_corporate_user && calculationData.total_amount > is_corporate_user?.credit_limit_left.day) {
        throw new HttpException(
          'Oops! You have insufficient credit limit.',
          HttpStatus.BAD_REQUEST,
        );
      }

      if (bookingDto.payment_method === PaymentType.Credit && is_corporate_user && corporate.credit_limit && corporate.wallet_balance) {
        const total = (Number(corporate.credit_limit) + Number(corporate.wallet_balance)) - Number(corporate.hold_balance);
        if (calculationData.total_amount > total) {
          throw new HttpException(
            'Oops! You have insufficient balance in your company account.',
            HttpStatus.BAD_REQUEST,
          );
        }
        corporate.hold_balance = Number(corporate.hold_balance) + Number(calculationData.total_amount);
        await corporate.save();

      }

      if (bookingDto.payment_method === PaymentType.Wallet && user_type === UsersType.Company && !is_corporate_user) {
        console.log("INNNNNNNNNNNNNNNNNNNNNNNNNn", user_type)
        const total = (Number(corporate.credit_limit) + Number(corporate.wallet_balance)) - Number(corporate.hold_balance || 0);
        if (calculationData.total_amount > total)
          throw new HttpException(
            'Oops! You have insufficient balance in your company account.',
            HttpStatus.BAD_REQUEST,
          );

        // corporate.hold_balance = Number(corporate.hold_balance) + Number(calculationData.total_amount);
        // await corporate.save();
      }

      if (bookingDto.request_type === RequestType.Daily) {
        let first_booking: any = null;

        console.log('bookingDto.request_type', bookingDto.request_type);
        console.log('bookingDto?.daily_ride_schedule', bookingDto?.daily_ride_schedule?.scheduled_times);

        for (const element of bookingDto?.daily_ride_schedule?.scheduled_times || []) {
          console.log('element', element)
          bookingDto.schedule_date = element.pickup_time;
          bookingDto.total_hours = element.rental_hour;

          const booking = await this.saveBookingPayload(
            bookingDto,
            calculationData,
            couponAmount,
            user && user._id ? user._id.toString() : null,
            distanceWithStops,
            base_fee,
            0,
            vehiclePricing,
            undefined,
            return_trip_charges,
            insurance_fees,
            airport_pickup_charges,
            airport_drop_charges,
            commission_percentage,
            0, // pending_amount
            null
          );

          // save first booking
          if (!first_booking) {
            first_booking = booking;
          }

          if (user && user._id && bookingDto.payment_method !== PaymentType.Wallet) {
            await this.activityService.logActivity({
              userId: customer_id,
              action: BookingActivites.Create,
              resource: 'Booking',
              description: 'Daily booking created',
              booking_id: String(booking._id),
              payload: { created_by: 'customer' },
            });
          }
        }

        return first_booking;
      }

      const booking = await this.saveBookingPayload(
        bookingDto,
        calculationData,
        couponAmount,
        // (user && user._id) ? user._id.toString() : corporate?._id.toString(),
        (user && user._id) ? user._id.toString() : null,
        distanceWithStops,
        base_fee,
        0, // baseFeeAfterDiscount
        vehiclePricing,
        undefined,
        return_trip_charges,
        insurance_fees,
        airport_pickup_charges,
        airport_drop_charges,
        commission_percentage,
        0, // pending_amount
        null
      );

      // if (bookingDto.payment_method === PaymentType.Credit && is_corporate_user && corporate.credit_limit && corporate.wallet_balance) {
      //   await this.model.wallet.create({
      //     company_id: corporate._id,
      //     booking_id: booking._id,
      //     amount: booking.total_amount,
      //     status: 'deduct',
      //   });
      // }

      if (bookingDto.payment_method === PaymentType.Wallet && user_type === UsersType.Company && !is_corporate_user) {
        await this.model.wallet.create({
          company_id: corporate._id,
          booking_id: booking._id,
          amount: booking.total_amount,
          status: 'deduct',
        });

        if (Number(corporate.wallet_balance) > Number(calculationData.total_amount)) {
          corporate.wallet_balance = Number(corporate.wallet_balance) - Number(calculationData.total_amount)
        } else {
          corporate.credit_limit = Number(corporate.credit_limit) - Number(calculationData.total_amount)
        }

        await corporate.save();
      }

      if ((user && user._id) && bookingDto.payment_method !== PaymentType.Wallet) {
        await this.activityService.logActivity({
          userId: customer_id,
          action: BookingActivites.Create,
          resource: 'Booking',
          description: 'Booking created',
          booking_id: String(booking._id),
          payload: { created_by: 'customer' },
        });
      }

      if ((corporate && corporate._id) && bookingDto.payment_method === PaymentType.Wallet) {
        await this.activityService.logActivityCompany({
          companyId: corporate?._id,
          action: BookingActivites.Create,
          resource: 'Booking',
          description: 'Booking created',
          booking_id: String(booking._id),
          payload: { created_by: 'customer' },
        });
      }

      return booking;
    } catch (error) {
      this.logger.error('Error in createScheduledBooking', error);
      throw error;
    }
  }

  async createCurrentBooking(
    bookingDto: CreateBookingDto | ScheduleBookingDto,
    user_type: UsersType,
    user: User,
    is_corporate_user,
    corporate
  ) {
    try {

      console.log("booking dto ------------------", bookingDto)
      let distanceWithStops = 0;
      let commissionPercentage = 0;
      let couponAmount = 0;
      let baseFeeAfterDiscount = 0;
      const locationSurchargeMultiplier = 1;

      // Get pricing
      const vehiclePricing: any = await this.getPricingToConsider(
        bookingDto.pick_up_lat,
        bookingDto.pick_up_long,
        bookingDto.vehicle_id,
        bookingDto.request_type,
      );

      // Calculate distance and commission based on request type
      switch (bookingDto.request_type) {
        case RequestType.Hourly:
          distanceWithStops = 0;
          commissionPercentage =
            Number(vehiclePricing?.commission_percentage) || 0;
          break;

        case RequestType.Parcel:
        case RequestType.Ride:
          distanceWithStops =
            await this.commonService.calculateDistanceWithStops(
              bookingDto.pick_up_lat,
              bookingDto.pick_up_long,
              bookingDto.drop_lat,
              bookingDto.drop_long,
              bookingDto.stops,
            );
          commissionPercentage =
            Number(vehiclePricing?.commission_percentage) || 0;
          break;

        case RequestType.intercity:
          distanceWithStops =
            await this.commonService.calculateDistanceWithStops(
              bookingDto.pick_up_lat,
              bookingDto.pick_up_long,
              bookingDto.drop_lat,
              bookingDto.drop_long,
              bookingDto.stops,
            );
          commissionPercentage =
            Number(vehiclePricing?.intercity_commision_percentage) || 0;
          break;

        default:
          throw new HttpException(
            'Invalid request_type',
            HttpStatus.BAD_REQUEST,
          );
      }

      // if (distanceWithStops > 0 && vehiclePricing.vehicle_range && distanceWithStops > vehiclePricing.vehicle_range) {
      //   throw new HttpException('Distance exceeds vehicle range', HttpStatus.BAD_REQUEST);
      // }

      // Calculate base fee
      const {
        base_fee,
        return_trip_charges,
        insurance_fees,
        airport_pickup_charges,
        airport_drop_charges,
      } = await this.calculateBaseFee(
        bookingDto,
        distanceWithStops,
        vehiclePricing,
      );

      // Calculate surcharge
      const surchargeMultiplier =
        Number(
          await this.checkSurchargeDate(
            bookingDto.vehicle_id,
            Number(bookingDto.pick_up_lat),
            Number(bookingDto.pick_up_long),
            user?.timeZone,
          ),
        ) || 1;

      // Apply coupon
      if (bookingDto?.coupon_id) {
        couponAmount = await this.calculateCouponDiscount(
          bookingDto.coupon_id,
          base_fee,
          user?._id?.toString(),
          surchargeMultiplier,
        );
      }

      baseFeeAfterDiscount = base_fee - couponAmount;

      // Final calculation
      const calculationData = await this.calculateBookingAmount(
        base_fee,
        couponAmount,
        surchargeMultiplier,
        locationSurchargeMultiplier,
        commissionPercentage,
        vehiclePricing,
        Number(insurance_fees) || 0,
        bookingDto.is_airport_pickup,
        bookingDto.is_airport_drop,
        bookingDto.tip || 0,
        bookingDto.payment_method
      );

      console.log('calculationData', calculationData)

      if (bookingDto.payment_method === PaymentType.Credit && is_corporate_user && calculationData.total_amount > is_corporate_user?.credit_limit_left.day) {
        throw new HttpException(
          'Oops! You have insufficient credit limit.',
          HttpStatus.BAD_REQUEST,
        );
      }

      if (bookingDto.payment_method === PaymentType.Credit && is_corporate_user && corporate.credit_limit && corporate.wallet_balance) {
        const total = (Number(corporate.credit_limit) + Number(corporate.wallet_balance));
        if (calculationData.total_amount > total)
          throw new HttpException(
            'Oops! You have insufficient balance in your company account.',
            HttpStatus.BAD_REQUEST,
          );

        corporate.hold_balance = Number(corporate.hold_balance) + Number(calculationData.total_amount);
        await corporate.save();
      }

      if (bookingDto.payment_method === PaymentType.Wallet && user_type === UsersType.Company && !is_corporate_user) {
        const total = (Number(corporate.credit_limit) + Number(corporate.wallet_balance)) - Number(corporate.hold_balance || 0);
        if (calculationData.total_amount > total)
          throw new HttpException(
            'Oops! You have insufficient balance in your company account.',
            HttpStatus.BAD_REQUEST,
          );

        // corporate.hold_balance = Number(corporate.hold_balance) + Number(calculationData.total_amount);
        // await corporate.save();
      }

      const pendingAmount = user.pending_amount;

      // Create booking
      const booking = await this.saveBookingPayload(
        bookingDto,
        calculationData,
        couponAmount,
        user?._id?.toString(),
        distanceWithStops,
        base_fee,
        baseFeeAfterDiscount,
        vehiclePricing,
        undefined,
        return_trip_charges,
        insurance_fees,
        airport_pickup_charges,
        airport_drop_charges,
        commissionPercentage,
        pendingAmount,
        bookingDto.vehicle_type_group
      );

      // if (bookingDto.payment_method === PaymentType.Credit && is_corporate_user && corporate.credit_limit && corporate.wallet_balance) {
      //   await this.model.wallet.create({
      //     company_id: corporate._id,
      //     booking_id: booking._id,
      //     amount: booking.total_amount,
      //     status: 'deduct',
      //   });

      //   is_corporate_user.credit_limit_left.day = booking.total_amount;
      //   await is_corporate_user.save();
      // }

      if (bookingDto.payment_method === PaymentType.Wallet && user_type === UsersType.Company && !is_corporate_user) {
        await this.model.wallet.create({
          company_id: corporate._id,
          booking_id: booking._id,
          amount: booking.total_amount,
          status: 'deduct',
        });

        if (Number(corporate.wallet_balance) > Number(calculationData.total_amount)) {
          corporate.wallet_balance = Number(corporate.wallet_balance) - Number(calculationData.total_amount)
        } else {
          corporate.credit_limit = Number(corporate.credit_limit) - Number(calculationData.total_amount)
        }

        await corporate.save();
      }

      // Log activity
      const createdByMap = {
        [RequestedBy.Driver]: 'driver',
        [RequestedBy.Customer]: 'customer',
        [RequestedBy.Company]: 'company',
      };

      const createdBy = createdByMap[bookingDto.requested_by] || 'customer';

      await this.activityService.logActivity({
        ...(bookingDto.requested_by === RequestedBy.Driver
          ? { driverId: String(user?._id) }
          : bookingDto.payment_method === PaymentType.Wallet
            ? { companyId: String(user?._id) }
            : { userId: String(user?._id) }),
        action: BookingActivites.Create,
        resource: 'Booking',
        description: `Booking created by ${createdBy}`,
        booking_id: String(booking?._id),
        payload: {
          created_by: createdBy,
          requested_by: bookingDto.requested_by,
          created_via: 'app',
        },
      });

      if (createdBy === 'customer') await this.model.customers.updateOne(
        { _id: booking.customer_id },
        { current_booking: booking._id },
      );

      this.bookingService.send_ride_request_to_drivers(booking, user?._id).then(() => {
        this.logger.log("Push sent to nearest drivers");
        this.logger.log("Push sent to nearest drivers for booking ::", booking.booking_id);
      }).catch((error) => {
        this.logger.error("Error sending push to nearest drivers", error);
      });

      return booking;
    } catch (error) {
      this.logger.error('Error in createCurrentBooking', error);
      throw error;
    }
  }


  async calculatePricingOnAdmin(dto: CalculatePricingOnAdminDto) {
    const {
      vehicle_id,
      distance_in_km,
      apply_surcharge
    } = dto
    try {
      const vehiclePricing: any = await this.model.vehicle
        .findOne({ _id: new Types.ObjectId(vehicle_id) })
        .populate('vehicle_id')
        .lean();

      const body = {
        request_type: RequestType.Ride,
        is_airport_pickup: true,
        is_airport_drop: true
      }

      // Calculate base fee
      const {
        base_fee,
        return_trip_charges,
        insurance_fees,
        airport_pickup_charges,
        airport_drop_charges,
      } = await this.calculateBaseFee(
        body,
        distance_in_km,
        vehiclePricing,
      );

      // Calculate surcharge
      const surchargeMultiplier = apply_surcharge ? Number(vehiclePricing?.surcharge_price) : 1;
      // Number(
      //   await this.checkSurchargeDate(
      //     vehicle_id,
      //     null,
      //     null,
      //     null,
      //   ),
      // ) || 1;

      const locationSurchargeMultiplier = 1;
      // Final calculation
      const calculationData = await this.calculateBookingAmount(
        base_fee,
        0,
        surchargeMultiplier,
        locationSurchargeMultiplier,
        vehiclePricing?.commission_percentage,
        vehiclePricing,
        Number(insurance_fees) || 0,
        true,
        true,
        0,
        ""
      );

      const comission_fee = 10 * Number(calculationData?.basic_trip_amount) / 100;
      const charges_per_km = Number(distance_in_km) * Number(vehiclePricing?.distance_price);
      const driver_payment = base_fee + charges_per_km + (base_fee * surchargeMultiplier);

      // console.log('vehiclePricing........................', vehiclePricing)

      return {
        base_fee: base_fee,
        charges_per_km: charges_per_km,
        surcharge: base_fee * surchargeMultiplier,
        platform_fee: calculationData?.app_commission,
        infrastructure_fee: calculationData?.infrastructure_fee,
        basic_trip_amount: calculationData?.basic_trip_amount,
        insurance_fee: calculationData?.insurance_fee,
        city_fee: calculationData?.city_fee,
        airport_pickup_charges: vehiclePricing?.airport_pickup_charges,
        gst_for_driver: calculationData?.payout_gst_amount,
        gst_for_app: calculationData?.commission_gst_amount,
        total_trip_price_to_be_paid_by_customer: calculationData?.total_amount,
        comission_fee: comission_fee,
        driver_payment: driver_payment,
        app_payment_infrafee: calculationData?.app_commission + calculationData?.infrastructure_fee,
        total_trip_price_to_be_paid_by_customer_driver_payment: driver_payment + calculationData?.insurance_fee + calculationData?.payout_gst_amount,
        insurance_fee_app_payment: calculationData?.app_commission + calculationData?.infrastructure_fee,
        total_trip_price_to_be_paid_by_customer_app_payment: calculationData?.app_commission + calculationData?.infrastructure_fee + calculationData?.city_fee + calculationData?.commission_gst_amount,
      }
    } catch (error) {
      this.logger.error('Error in calculatePricingOnAdmin', error);
      throw error;
    }
  }


}