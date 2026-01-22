import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import * as Handlebars from 'handlebars';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { DbService } from 'src/db/db.service';
import { CommonService } from 'src/common/common.service';
import { LocationType } from 'src/service-location/schema/services-area.schema';
import { CentralPointStatus } from 'src/service-area/schema/services-area.schema';
import { UsersType } from 'src/auth/role/user.role';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';
import { CalculateVehiclePriceDto, CancelBookingDto, CreateBookingDto } from 'src/booking/dto/booking.dto';
import { BookingFor, BookingStatus, BookingType, CommissionType, RequestedBy, RequestType } from 'src/booking/schema/booking.schema';
import { PipelineStage, Types } from 'mongoose';
import { BookingService } from 'src/booking/booking.service';
import { BookingActivites } from 'src/activity/activity-Schema';
import { ActivityService } from 'src/activity/activity.service';
import { JobAssignmentAlgorithm } from 'src/configuration/schema/app-configuration.schema';
import { DashboardCardsDuration, DashboardCardsFiltersDto } from './schema/agent.schema';
import * as moment from 'moment';
import { PaymentStatus } from 'src/payment/schema/payment.schema';
import { editProfileDto } from './dto/update-agent.dto';
import { BookingDto, ListAgentBookingDto, ScheduleBookingDto } from './dto/booking.dto';
import { CreateCustomerDto, GetCustomerQueryDto } from './dto/customer.dto';
import { PaymentService } from 'src/payment/payment.service';
import { MakePaymentDto, PaymentType } from 'src/payment/dto/payment.dto';
import { v4 as uuidv4 } from 'uuid';
import { ride_status } from 'src/driver/schema/driver.schema';
import { CreateBookingService } from 'src/booking/create.booking.service';
import { CouponType } from 'src/coupon/schema/coupon.schema';
import { StripeService } from 'src/common/helpers/stripe.service';
import { RazorpayService } from 'src/common/helpers/razorpay-helper.service';

Handlebars.registerHelper('addOne', function (value) {
  return parseInt(value) + 1;
});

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
  cancellation_charges: number;
  base_km: number;
}

interface BaseFeeResult {
  base_fee: number;
  return_trip_charges: number;
  insurance_fees: number;
  airport_drop_charges: number;
  airport_pickup_charges: number;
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
}

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})

@Injectable()
export class AgentService {

  constructor(
    private readonly model: DbService,
    private readonly commonService: CommonService,
    private readonly bookingService: BookingService,
    private readonly activityService: ActivityService,
    private readonly paymentService: PaymentService,
    private readonly createBookingService: CreateBookingService,
    private readonly stripeService: StripeService,
    private readonly razorpayService: RazorpayService,
    private readonly cashfreeService: CashfreeService
  ) { }

  private async calculateCouponDiscount(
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
      console.error('Error in calculateCouponDiscount', error);
      throw error;
    }
  }


  private async generateOtp(): Promise<number> {
    return Math.floor(1000 + Math.random() * 9000);
  }

  private async saveBookingPayload(
    body: BookingDto | any,
    calculation_data: BookingCalculation,
    coupon_amount: number,
    agent_customer_id: string,
    agent_id: string,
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
    agent_commission_percentage: string = '18'
  ) {
    try {
      const booking_id = await this.createBookingId();
      const stops = body.stops || [];
      const otp = await this.generateOtp();
      const night_stay_charges = body?.night_stay
        ? Number(vehicle_pricing?.night_charges) || 0
        : 0;

      const base_fare = Number(base_fee);
      // Number(base_fee) -
      // Number(return_trip_charges) -
      // night_stay_charges -
      // Number(airport_pickup_charges) -
      // Number(airport_drop_charges);

      const config = await this.model.appConfiguration.findOne().lean();
      const isBroadcast =
        config?.job_asign_algorithm === JobAssignmentAlgorithm.Broadcast;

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
        agent_customer_id,
        agent_id,
        vehicle_id: body.vehicle_id,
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
        total_amount: calculation_data?.total_amount?.toFixed(2),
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
          body?.request_type === 'hourly' ? body?.total_hours : 0,
        total_hours: 0,
        app_commission: calculation_data?.app_commission,
        app_commission_value: calculation_data?.app_commission_value,
        app_commission_unit: calculation_data?.app_commission_unit,
        infrastructure_fees: vehicle_pricing?.infrastructure_fees || 0,
        insurance_fees: insurance_fees || 0,
        insurance_fees_multiplier: vehicle_pricing?.insurance_fees || 0,
        city_fees: calculation_data?.city_fee || 0,
        city_fees_unit: vehicle_pricing?.city_fees_unit || 'fixed',
        agent_commission_percentage: agent_commission_percentage,
        commission_percentage: Number(commission_percentage) || 0,
        airport_pickup_charges,
        airport_drop_charges,
        is_request_type_broadcast: isBroadcast,
        basic_trip_amount: Number(calculation_data?.basic_trip_amount.toFixed(2)),
        total_trip_price_to_be_paid_by_customer: calculation_data?.total_amount,
        requested_by: body.requested_by,
        cancellation_charges: vehicle_pricing?.cancellation_charges || 0,
        booking_for: BookingFor.AgentCustomer,
      };

      const data = await this.model.booking.create(create_data);
      console.log(`New booking created: ${data.booking_id}`);

      let {
        payout_amount
      } = await this.commonService.newCalculatePayout(data, false);

      await this.model.booking.updateOne({ _id: data._id }, { you_earn: payout_amount });

      return data;
    } catch (error) {
      console.error('Error in saveBookingPayload', error);
      throw error;
    }
  }

  async findAll(query: any) {
    try {
      const { status, search } = query;
      const page = query.page;
      const limit = query.limit;

      const filter: any = {
        is_deleted: false,
      };

      if (status === 'active') {
        filter.is_active = true;
        filter.is_block = false;
        filter.is_email_verify = true;
        filter.is_requested = false;
        filter.is_rejected = false;
      } else if (status === 'blocked') {
        filter.is_block = true;
      } else if (status === 'requested') {
        filter.is_requested = true;
        filter.is_rejected = false;
        filter.is_email_verify = true;
      } else if (status === 'deleted') {
        filter.isDeleted = true
      } else if (status === 'rejected') {
        filter.is_rejected = true;
        filter.is_requested = false;
      }

      if (search) {
        filter.$or = [
          { name: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
          { phone: { $regex: search, $options: 'i' } },
        ];
      }

      const activeCount = await this.model.agents.countDocuments({ is_active: true, is_block: false, is_requested: false, is_rejected: false, is_email_verify: true });
      const blockedCount = await this.model.agents.countDocuments({ is_block: true });
      const requestedCount = await this.model.agents.countDocuments({ is_requested: true, is_rejected: false, is_email_verify: true });
      const deletedCount = await this.model.agents.countDocuments({ isDeleted: true });
      const rejectedCount = await this.model.agents.countDocuments({ is_rejected: true });

      const options = await this.commonService.set_options(page, limit);

      const [data, total] = await Promise.all([
        this.model.agents.find(filter, {}, options),
        this.model.agents.countDocuments(filter),
      ]);

      return {
        message: 'Agent list fetched successfully',
        data,
        pagination: {
          total,
          page: Number(page) || 1,
          limit: Number(limit) || 10,
          totalPages: Math.ceil(total / (Number(limit) || 10)),
          activeCount,
          blockedCount,
          requestedCount,
          deletedCount,
          rejectedCount
        },
      };
    } catch (error) {
      throw error;
    }
  }

  getStartTime(date: string | Date): Date {
    return moment(date).startOf('day').toDate();
  }

  getEndTime(date: string | Date): Date {
    return moment(date).endOf('day').toDate();
  }

  getStartOfDuration(duration: DashboardCardsDuration): number {
    return moment().startOf(duration).valueOf();
  }

  getEndOfDuration(duration: DashboardCardsDuration): number {
    return moment().endOf(duration).valueOf();
  }

  getStartOfWeek(): Date {
    return moment().startOf('week').toDate();
  }

  getEndOfWeek(): Date {
    return moment().endOf('week').toDate();
  }

  private async calculateBaseFee(body, distance, vehicle_pricing): Promise<{ base_fee: number, return_trip_charges: number, insurance_fees: number, airport_drop_charges: number, airport_pickup_charges: number }> {

    const insurance_fees = Number(vehicle_pricing?.insurance_fees) || 0;
    let airport_pickup_charges = 0, airport_drop_charges = 0;

    if (body?.is_airport_pickup) {
      airport_pickup_charges = Number(vehicle_pricing?.airport_pickup_charges) || 0;
    }

    if (body?.is_airport_drop) {
      airport_drop_charges = Number(vehicle_pricing?.airport_drop_charges) || 0;
    }

    if (body.request_type === "hourly") {

      const hourly_rate = Number(vehicle_pricing.hourly_rate || 0);
      const total_hours = Number(body.total_hours || 1);
      const totalKms = Number(vehicle_pricing.hourly_max_km || 0) * Number(body?.total_hours || 1);

      return {
        base_fee: (hourly_rate * total_hours) + airport_pickup_charges + airport_drop_charges,
        return_trip_charges: 0,
        insurance_fees: insurance_fees * totalKms,
        airport_drop_charges,
        airport_pickup_charges
      };

    }

    if (body.request_type === "parcel" || body.request_type === "ride") {
      const total_km_price = Math.round(distance * vehicle_pricing.distance_price);
      return {
        base_fee: Number(vehicle_pricing.base_fare) + Number(total_km_price) + airport_pickup_charges + airport_drop_charges,
        return_trip_charges: 0,
        insurance_fees: insurance_fees * distance,
        airport_pickup_charges,
        airport_drop_charges
      };
    }

    if (body.request_type === "intercity") {
      let return_trip_charges = 0;
      const total_km_price = Math.round(distance * Number(vehicle_pricing.interncity_distance_price));

      let base_fee = Number(vehicle_pricing.intercity_base_fare) + Number(total_km_price);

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
        airport_drop_charges
      };
    }

    throw new HttpException("Invalid request_type", HttpStatus.BAD_REQUEST);
  }

  async getPricingToConsider(lat: string, lng: string, vehicle_id: string, request_type: string) {
    try {

      const config = await this.model.appConfiguration.findOne();
      const vehiclePricing: any = await this.model.vehicle.findOne({ vehicle_id: vehicle_id }).populate('vehicle_id').lean();

      if (!config.use_service_area) {
        return vehiclePricing;
      }

      let service_area = await this.model.ServiceLocation.findOne({
        type: LocationType.POLYGON,
        status: CentralPointStatus.ACTIVE,
        location: {
          $geoIntersects: {
            $geometry: {
              type: "Point",
              coordinates: [
                Number(lng),
                Number(lat)
              ]
            }
          }
        }
      });

      if (service_area) {
        let serviceAreaPricing = await this.model.serviceAreaPricing.findOne({
          vehicle_id: vehiclePricing?.vehicle_id?._id,
          service_area_id: service_area?._id
        }).populate('vehicle_id').lean();

        if (!serviceAreaPricing) {
          return vehiclePricing;
        }

        return {
          ...vehiclePricing,
          ...serviceAreaPricing
        };

      } else {
        return vehiclePricing;
      }
    } catch (error) {
      console.log('error', error);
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
    const customUniqueId = `RC${sevenDigitNumber}`;

    return customUniqueId;
  }

  async createBooking(
    bookingDto: BookingDto | ScheduleBookingDto,
    user_id: string,
    req: any,
  ) {
    try {
      const { booking_type } = bookingDto;


      switch (booking_type) {
        case BookingType.Current:
          return await this.createCurrentBooking(bookingDto as BookingDto, user_id, req);

        case BookingType.Schedule:
          return await this.createScheduledBooking(bookingDto as ScheduleBookingDto, user_id, req);

        default:
          throw new BadRequestException('Invalid booking type');
      }
    } catch (error) {
      console.error('Error in createBooking', error);
      throw error;
    }
  }

  async createScheduledBooking(bookingDto: ScheduleBookingDto | any, user_id: string, req: any) {
    try {

      if (!bookingDto?.request_type) {
        throw new HttpException(
          'request_type is required',
          HttpStatus.BAD_REQUEST,
        );
      }
      const agent_customer_id = bookingDto.agent_customer_id
      const agent_id = user_id

      const existingSchedules = await this.model.booking.find({
        agent_customer_id,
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

      const agent_customer: any = await this.model.agentCustomers.findById(
        new Types.ObjectId(agent_customer_id),
      );
      const agent = await this.model.agents.findById(
        new Types.ObjectId(agent_id),
      );
      bookingDto.agent_id = agent ? agent_id : null;

      const surcharge_amount = await this.createBookingService.checkSurchargeDate(
        bookingDto.vehicle_id,
        Number(bookingDto.pick_up_lat),
        Number(bookingDto.pick_up_long),
        agent?.timezone,
        bookingDto.scheduled_date,
      );

      let couponAmount = 0;

      if (bookingDto.coupon_id) {
        couponAmount = await this.calculateCouponDiscount(
          bookingDto.coupon_id,
          base_fee,
          agent_customer_id,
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

      const calculationData = await this.createBookingService.calculateBookingAmount(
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

      const booking = await this.saveBookingPayload(
        bookingDto,
        calculationData,
        couponAmount,
        agent_customer_id,
        agent_id,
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
        agent.commission_percentage
      );
      const agent_commission = Number(agent?.commission_percentage) || 0;
      console.log("agent_commission-------------------->", agent_commission)
      const subtractValue = booking?.app_commission + booking?.infrastructure_fees;
      console.log("subtractValue-------------------->", subtractValue)
      const commissionAmount = +((booking?.basic_trip_amount - subtractValue) * agent_commission / 100).toFixed(2);
      console.log("commissionAmount-------------------->", commissionAmount)
      const finalAmount = +(booking?.total_amount - commissionAmount).toFixed(2);
      console.log("finalAmount-------------------->", finalAmount)

      await this.model.booking.updateOne({ _id: booking?._id }, { agent_commission: commissionAmount });

      const activity_data: any = {
        agentId: user_id,
        action: BookingActivites.Create,
        resource: 'Booking',
        description: 'Booking created',
        booking_id: booking?._id,
        payload: {
          created_by: "agent"
        }
      };

      await this.activityService.logActivity(activity_data);

      const payload = {
        booking_id: String(booking._id),
        payment_method_id: booking.payment_method_id,
        payment_type: PaymentType.Card,
        final_Amount: finalAmount,
        agent_commission: commissionAmount
      }

      return {
        message: 'Booking successfully created',
        data: booking,
        payload: payload
      };

    } catch (error) {
      console.error('Error in createScheduledBooking', error);
      throw error;
    }
  }


  async createCurrentBooking(bookingDto: BookingDto, user_id: string, req: any) {
    try {

      const agent_customer = await this.model.agentCustomers.findOne({ _id: bookingDto.agent_customer_id });
      const agent = await this.model.agents.findOne({ _id: user_id });

      let distanceWithStops = 0;
      let commissionPercentage = 0;
      let couponAmount = 0;
      let baseFeeAfterDiscount = 0;
      const locationSurchargeMultiplier = 1;

      // Get pricing
      const vehiclePricing = await this.createBookingService.getPricingToConsider(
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

      // Calculate base fee
      const {
        base_fee,
        return_trip_charges,
        insurance_fees,
        airport_pickup_charges,
        airport_drop_charges,
      } = await this.createBookingService.calculateBaseFee(
        bookingDto,
        distanceWithStops,
        vehiclePricing,
      );

      // Calculate surcharge
      const surchargeMultiplier =
        Number(
          await this.createBookingService.checkSurchargeDate(
            bookingDto.vehicle_id,
            Number(bookingDto.pick_up_lat),
            Number(bookingDto.pick_up_long),
            agent?.timezone,
          ),
        ) || 1;

      // Apply coupon
      if (bookingDto?.coupon_id) {
        couponAmount = await this.createBookingService.calculateCouponDiscount(
          bookingDto.coupon_id,
          base_fee,
          agent?._id?.toString(),
          surchargeMultiplier,
        );
      }

      baseFeeAfterDiscount = base_fee - couponAmount;

      // Final calculation
      const calculationData = await this.createBookingService.calculateBookingAmount(
        base_fee,
        couponAmount,
        surchargeMultiplier,
        locationSurchargeMultiplier,
        commissionPercentage,
        vehiclePricing,
        Number(insurance_fees) || 0,
        bookingDto.is_airport_pickup,
        bookingDto.is_airport_drop,
        0,
        ""
      );

      console.log('calculationData', calculationData)

      // if (bookingDto.payment_method === PaymentType.Credit && is_corporate_user && calculationData.total_amount > is_corporate_user?.credit_limit_left.day) {
      //   throw new HttpException(
      //     'Oops! You have insufficient credit limit.',
      //     HttpStatus.BAD_REQUEST,
      //   );
      // }

      // if (bookingDto.payment_method === PaymentType.Credit && is_corporate_user && corporate.credit_limit && corporate.wallet_balance) {
      //   const total = (Number(corporate.credit_limit) + Number(corporate.wallet_balance));
      //   if (calculationData.total_amount > total)
      //     throw new HttpException(
      //       'Oops! You have insufficient balance in your company account.',
      //       HttpStatus.BAD_REQUEST,
      //     );

      //   corporate.hold_balance = Number(corporate.hold_balance) + Number(calculationData.total_amount);
      //   await corporate.save();
      // }

      // if (bookingDto.payment_method === PaymentType.Wallet && user_type === UsersType.Company && !is_corporate_user) {
      //   const total = (Number(corporate.credit_limit) + Number(corporate.wallet_balance)) - Number(corporate.hold_balance || 0);
      //   if (calculationData.total_amount > total)
      //     throw new HttpException(
      //       'Oops! You have insufficient balance in your company account.',
      //       HttpStatus.BAD_REQUEST,
      //     );

      //   // corporate.hold_balance = Number(corporate.hold_balance) + Number(calculationData.total_amount);
      //   // await corporate.save();
      // }

      // Create booking
      const booking = await this.saveBookingPayload(
        bookingDto,
        calculationData,
        couponAmount,
        bookingDto?.agent_customer_id,
        user_id,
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
        agent?.commission_percentage
      );

      const agent_commission = Number(agent?.commission_percentage) || 0;
      console.log("agent_commission-------------------->", agent_commission)
      const subtractValue = booking?.app_commission + booking?.infrastructure_fees;
      console.log("subtractValue-------------------->", subtractValue)
      const commissionAmount = +((booking?.basic_trip_amount - subtractValue) * agent_commission / 100).toFixed(2);
      console.log("commissionAmount-------------------->", commissionAmount)
      const finalAmount = +(booking?.total_amount - commissionAmount).toFixed(2);
      console.log("finalAmount-------------------->", finalAmount)

      await this.model.booking.updateOne({ _id: booking?._id }, { agent_commission: commissionAmount });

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

      // Log activity
      const createdByMap = {
        [RequestedBy.Driver]: 'driver',
        [RequestedBy.Customer]: 'customer',
        [RequestedBy.Company]: 'company',
        [RequestedBy.Agent]: 'agent',
      };

      const createdBy = createdByMap[bookingDto.requested_by] || 'agent';

      const activity_data: any = {
        agentId: user_id,
        action: BookingActivites.Create,
        resource: 'Booking',
        description: 'Booking created',
        booking_id: booking?._id,
        payload: {
          created_by: createdBy,
          requested_by: bookingDto.requested_by,
          created_via: 'web',
        },
      };

      await this.activityService.logActivity(activity_data);
      const payload = {
        booking_id: String(booking._id),
        payment_method_id: booking.payment_method_id,
        payment_type: PaymentType.Card,
        final_Amount: finalAmount,
        agent_commission: commissionAmount
      }

      return {
        message: 'Booking successfully created',
        data: booking,
        payload: payload
      };

    } catch (error) {
      console.log("error in create booking----------------->", error)
      throw error;
    }
  }

  async updateCommission(user_id: string, body) {
    try {
      console.log("user_id in update commission----------------->", body)
      const agent = await this.model.agents.findById(user_id);
      if (!agent) {
        throw new HttpException(
          'Agent not found',
          HttpStatus.BAD_REQUEST
        )
      }
      agent.commission_percentage = body.commission_percentage;
      console.log("agent in update commission----------------->", agent)
      await agent.save();
      return agent;
    } catch (error) {
      throw error
    }
  }

  async createCustomer(createCustomerDto: CreateCustomerDto, user_id: string) {
    try {
      const { name, phone_number, country_code, email } = createCustomerDto;

      let agentCustomer = await this.model.agentCustomers.findOne({
        agent: new Types.ObjectId(user_id),
        phone_number: phone_number
      });

      if (agentCustomer) {
        return agentCustomer;
      }

      agentCustomer = await this.model.agentCustomers.create({
        agent: new Types.ObjectId(user_id),
        name,
        phone_number,
        country_code,
        email,
      });
      return agentCustomer;
    } catch (error) {
      throw error;
    }
  }

  async makePayment(body: MakePaymentDto, req) {
    return this.paymentService.newMakePayment(body, req);
  }

  async getAgentBookingDetails(req: any, bookingId: string) {
    try {
      const matchCondition = {
        $match: {
          _id: new Types.ObjectId(bookingId),
        },
      };

      const bookings = await this.model.booking.aggregate([
        matchCondition,
        {
          $lookup: {
            from: 'agentcustomers',
            let: { id: '$agent_customer_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                  email: 1,
                  phone_number: 1,
                  country_code: 1,
                },
              },
            ],
            as: 'agent_customer_id',
          },
        },
        { $unwind: { path: '$agent_customer_id', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'agents',
            let: { id: '$agent_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                  email: 1,
                  phone: 1,
                  country_code: 1,
                },
              },
            ],
            as: 'agent_id',
          },
        },
        { $unwind: { path: '$agent_id', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'vehicle_types',
            let: { id: '$vehicle_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  vehicle_type: 1,
                  image: 1,
                },
              },
            ],
            as: 'vehicle_id',
          },
        },
        { $unwind: { path: '$vehicle_id', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'vehicle_details',
            let: { id: '$vehicleDetail_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  number: 1
                },
              },
            ],
            as: 'vehicleDetail_id',
          },
        },
        { $unwind: { path: '$vehicleDetail_id', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'companyclients',
            let: { id: '$company_client_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                  email: 1,
                  phone: 1,
                  country_code: 1,
                },
              },
            ],
            as: 'companyclient',
          },
        },
        { $unwind: { path: '$companyclient', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'drivers',
            let: { id: '$driver_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                  email: 1,
                  phone: 1,
                  country_code: 1,
                },
              },
            ],
            as: 'driver',
          },
        },
        { $unwind: { path: '$driver', preserveNullAndEmptyArrays: true } },
      ]);

      return {
        message: `Booking's details fetched successfully`,
        data: bookings[0] || {},
      };
    } catch (error) {
      throw error;
    }
  }

  async getAgentBookings(req: any, query: ListAgentBookingDto) {
    try {
      const user_id = query?.agent_id || req?.payload?.user_id;

      const page = Math.max(Number(query.page) || 1, 1);
      const limit = Math.max(Number(query.limit) || 10, 1);
      const skip = (page - 1) * limit;

      const matchCondition = {
        $match: {
          agent_id: new Types.ObjectId(user_id),
          payment_confirmed: true,
          // ...(query.agent_id && { agent_id: new Types.ObjectId(query.agent_id) }),
          // ...(query.agent_customer_id && { agent_customer_id: new Types.ObjectId(query.agent_customer_id) })
        },
      };

      const bookings = await this.model.booking.aggregate([
        matchCondition,
        {
          $lookup: {
            from: 'agentcustomers',
            let: { id: '$agent_customer_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                  email: 1,
                  phone_number: 1,
                  country_code: 1,
                },
              },
            ],
            as: 'agent_customer_id',
          },
        },
        { $unwind: { path: '$agent_customer_id', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'agents',
            let: { id: '$agent_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                  email: 1,
                  phone_number: 1,
                  country_code: 1,
                },
              },
            ],
            as: 'agent_id',
          },
        },
        { $unwind: { path: '$agent_id', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'companyclients',
            let: { id: '$company_client_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                },
              },
            ],
            as: 'companyclient',
          },
        },
        { $unwind: { path: '$companyclient', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            agent_customer_id: 1,
            agent_id: 1,
            companyclient: 1,
            booking_id: 1,
            pickup_address: 1,
            drop_address: 1,
            request_type: 1,
            created_at: 1,
            status: 1,
            total_amount: 1,
            payment_status: 1,
            booking_status: 1,
            booking_type: 1,
            schedule_date: 1
          }
        },
        {
          $facet: {
            data: [
              { $sort: { _id: -1 } },
              { $skip: skip },
              { $limit: limit },
            ],
            count: [
              { $count: 'total' },
            ],
          },
        },
      ]);

      const total = bookings[0]?.count[0]?.total || 0;

      return {
        message: 'Agent bookings fetched successfully',
        data: bookings[0]?.data || [],
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      throw error;
    }
  }

  async getAgentEarnings(req: any, query: ListAgentBookingDto) {
    try {
      const user_id = query?.agent_id || req?.payload?.user_id;

      const page = Math.max(Number(query.page) || 1, 1);
      const limit = Math.max(Number(query.limit) || 10, 1);
      const skip = (page - 1) * limit;

      const matchCondition = {
        $match: {
          agent_id: new Types.ObjectId(user_id),
          payment_confirmed: true,
          booking_status: BookingStatus.Completed
          // ...(query.agent_id && { agent_id: new Types.ObjectId(query.agent_id) }),
          // ...(query.agent_customer_id && { agent_customer_id: new Types.ObjectId(query.agent_customer_id) })
        },
      };

      const bookings = await this.model.booking.aggregate([
        matchCondition,
        {
          $lookup: {
            from: 'agentcustomers',
            let: { id: '$agent_customer_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                  email: 1,
                  phone_number: 1,
                  country_code: 1,
                },
              },
            ],
            as: 'agent_customer_id',
          },
        },
        { $unwind: { path: '$agent_customer_id', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'agents',
            let: { id: '$agent_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                  email: 1,
                  phone_number: 1,
                  country_code: 1,
                },
              },
            ],
            as: 'agent_id',
          },
        },
        { $unwind: { path: '$agent_id', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'companyclients',
            let: { id: '$company_client_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                },
              },
            ],
            as: 'companyclient',
          },
        },
        { $unwind: { path: '$companyclient', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            agent_customer_id: 1,
            agent_id: 1,
            companyclient: 1,
            booking_id: 1,
            pickup_address: 1,
            drop_address: 1,
            request_type: 1,
            created_at: 1,
            status: 1,
            total_amount: 1,
            agent_commission: 1,
            payment_status: 1,
            booking_status: 1,
            booking_type: 1
          }
        },
        {
          $facet: {
            data: [
              { $sort: { _id: -1 } },
              { $skip: skip },
              { $limit: limit },
            ],
            count: [
              { $count: 'total' },
            ],
          },
        },
      ]);

      const total = bookings[0]?.count[0]?.total || 0;

      return {
        message: 'Agent bookings fetched successfully',
        data: bookings[0]?.data || [],
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      throw error;
    }
  }


  async getEarnings(id: string) {
    try {
      const bookings = await this.model.booking.find({
        agent_id: new Types.ObjectId(id),
        booking_status: "completed"
      });

      const total_bookings = bookings.length;
      const total_revenue = bookings.reduce((acc, booking) => acc + (booking.total_amount || 0), 0);
      let total_earnings = bookings.reduce((acc, booking) => acc + (booking.commission_percentage || 0), 0);
      // Re-reading logic: "agent explicitly manages the amount from customer".
      // Agent earnings = Total Amount Customer Paid - Amount Agent Owes Driver/App.
      // Assuming commission_percentage is a percentage (e.g. 10 for 10%). 
      // If agent earns based on this percentage of the trip:
      total_earnings = bookings.reduce((acc, b) => acc + ((b.total_amount || 0) * (b.commission_percentage || 0) / 100), 0);

      return {
        total_bookings,
        total_earnings,
        total_revenue
      };
    } catch (error) {
      throw error;
    }
  }


  async updateProfile(id: string, body: editProfileDto) {
    try {
      return await this.model.agents.findByIdAndUpdate(id, body, { new: true });
    } catch (error) {
      throw error;
    }
  }

  getDashboardCards = async (user_id: string, filters: DashboardCardsFiltersDto): Promise<any> => {
    try {
      const { duration = DashboardCardsDuration.MONTH } = filters;
      const start_date = this.getStartOfDuration(duration);
      const end_date = this.getEndOfDuration(duration);
      // const matchStage: Record<string, any> = {
      //   agent_id: user_id,
      //   createdAt: {
      //     $gte: start_date,
      //     $lte: end_date,
      //   }
      // };

      const agentObjectId = new Types.ObjectId(user_id);
      const count = await this.model.booking.countDocuments({
        agent_id: agentObjectId,
        created_at: { $gte: start_date, $lte: end_date }
      });

      console.log('matching bookings:', count);

      const pipeline: PipelineStage[] = [
        {
          $match: {
            agent_id: agentObjectId,
            created_at: {
              $gte: start_date,
              $lte: end_date
            }
          }
        },
        {
          $group: {
            _id: '$agent_id',
            totalBookings: {
              $sum: {
                // $cond: [{ $eq: ['$requested_by', 'agent'] }, 1, 0]
                $cond: [{
                  $and: [
                    { $eq: ["$requested_by", "agent"] },
                    { $eq: ['$payment_confirmed', true] }
                  ]
                }, 1, 0]
                // $cond: [{ $ne: ['$payment_status', 'pending'] }, 1, 0]
              }
            },
            totalEarnings: {
              $sum: {
                $cond: [{
                  $and: [
                    { $eq: ["$requested_by", "agent"] },
                    { $eq: ["$payment_confirmed", true] },
                    { $ne: ["$booking_status", "failed"] }
                  ]
                }, '$agent_commission', 0]
                // $cond: [{ $eq: ['$payment_confirmed', true] }, '$agent_commission', 0]
              }
            },
            completedRides: {
              $sum: {
                $cond: [{ $eq: ['$booking_status', 'completed'] }, 1, 0]
              }
            },
            // scheduledRides: {
            // 	$sum: {
            // 		$cond: [{ $eq: ['$bookingType', BookingType.SCHEDULE] }, 1, 0]
            // 	}
            // }
            scheduledRides: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$booking_type', 'schedule'] },
                      { $ne: ['$payment_status', 'pending'] }
                    ]
                  },
                  1,
                  0
                ]
              }
            }
          }
        }
      ];

      const [result] = await this.model.booking.aggregate(pipeline);
      console.log("results::", result)

      return {
        totalBookings: result?.totalBookings ?? 0,
        totalEarnings: Math.round(result?.totalEarnings || 0),
        completedRides: result?.completedRides ?? 0,
        scheduledRides: result?.scheduledRides ?? 0
      };
    } catch (error) {
      throw error;
    }
  }


  async getCustomers(user_id: string, query: GetCustomerQueryDto) {
    try {
      // console.log("user_id::", user_id)
      // const customers = await this.model.agentCustomers.find({ agent: new Types.ObjectId(user_id) }).sort({ created_at: -1 });
      // if (customers.length === 0) {
      //   return {
      //     message: "No customers found"
      //   };
      // }
      const { search = '', page = 1, limit = 10 } = query;

      const skip = (page - 1) * limit;

      const searchFilter =
        search
          ? {
            $or: [
              { name: { $regex: search, $options: 'i' } },
              { email: { $regex: search, $options: 'i' } },
              { phone_number: { $regex: search, $options: 'i' } },
            ],
          }
          : {};

      const filterQuery = {
        agent: new Types.ObjectId(user_id),
        ...searchFilter,
      };

      const [list, total] = await Promise.all([
        this.model.agentCustomers.find(filterQuery)
          .skip(skip)
          .limit(Number(limit))
          .sort({ created_at: -1 })
          .lean(),

        this.model.agentCustomers.countDocuments(filterQuery),
      ]);

      return {
        message: 'Agent Customers fetched successfully',
        data: list || [],
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      throw error;
    }
  }

  async getProfile(user_id: string) {
    try {
      const profile = await this.model.agents.findById(user_id);
      if (!profile) {
        return {
          message: "No profile found"
        };
      }
      return profile;
    } catch (error) {
      throw error;
    }
  }

  async availableRides(body: CalculateVehiclePriceDto, user_id: string) {
    try {
      let user = await this.model.agents.findById({ _id: new Types.ObjectId(user_id) })
      let distance = await this.commonService.calculateDistanceWithStops(
        body.pick_up_lat,
        body.pick_up_long,
        body.drop_lat,
        body.drop_long,
        body.stops,
      );
      const availableVehicleIds: any = await this.bookingService.check_rides_under_5km_radius(
        body.pick_up_lat,
        body.pick_up_long,
        body.filter,
        body.gender_prefrence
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
        const surcharge_valid: any = await this.bookingService.check_surcharge_date(
          vehicle.vehicle_id,
          body.pick_up_lat,
          body.pick_up_long,
          user.timezone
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
        let response = await this.bookingService.convert_currency(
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

  async blockAgent(id: string, body: any) {
    try {
      console.log("body in block agent ", body)
      const status = body.status === 'block' ? true : false
      const agent = await this.model.agents.findByIdAndUpdate(
        { _id: new Types.ObjectId(id) },
        { is_block: status },
        { new: true }
      )

      return {
        message: "Agent blocked successfully",
        agent
      }
    } catch (error) {
      throw error;
    }
  }

  async deleteAgent(id: string) {
    try {
      const agent = await this.model.agents.findByIdAndUpdate(
        { _id: new Types.ObjectId(id) },
        {
          is_deleted: true,
          is_active: false,
        },
        { new: true }
      )

      return {
        message: "Agent deleted successfully"
      }
    } catch (error) {
      throw error;
    }
  }

  async approveAgent(id: string, payload: any) {
    try {

      console.log("payload in approve agent ", payload)
      const status = payload.status === 'approve' ? (
        {
          is_active: true,
          is_requested: false,
        }
      ) : (
        {
          is_active: false,
          is_rejected: true
        }
      )
      const agent = await this.model.agents.findByIdAndUpdate(
        { _id: new Types.ObjectId(id) },
        status,
        { new: true }
      )

      return {
        message: "Agent approved successfully",
        agent
      }
    } catch (error) {
      throw error;
    }
  }

  async getAgent(id: string) {
    try {
      const agent = await this.model.agents.findById(id)
      return agent
    } catch (error) {
      throw error
    }
  }

  async createAgent(createAgentDto: editProfileDto) {
    try {
      const agent = await this.model.agents.create({
        ...createAgentDto,
        is_active: true,
        is_requested: false,
        is_email_verify: true,
        is_phone_verify: true,
        created_at: new Date(),
      })
      return agent
    } catch (error) {
      throw error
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

        await this.commonService.updateDriverLocationLogs(payload?.user_id);
        const booking = await this.model.booking.findOne({
          _id: booking_id
        });

        if (booking?.is_request_type_broadcast) {
          cancelled_booking = await this.model.booking.findOneAndUpdate({
            _id: booking_id
          }, {
            cancelled_by: payload.scope,
            cancelled_reason: body.cancelled_reason,
            booking_status: null,
            ride_status: null,
            is_ride_started: false,
            booking_type: 'current',
            commission_type: CommissionType?.Commission
          }, { new: true });
          await this.model.agentCustomers.updateOne(
            { _id: cancelled_booking.agent_customer_id },
            { current_booking: cancelled_booking?._id },
          );
        } else {
          cancelled_booking = await this.model.booking.findOneAndUpdate({
            _id: booking_id
          }, {
            cancelled_by: payload.scope,
            cancelled_reason: body.cancelled_reason,
            booking_status: BookingStatus.Cancelled,
            booking_type: 'cancelled',
          }, { new: true });
          await this.model.agentCustomers.updateOne(
            { _id: cancelled_booking.agent_customer_id },
            { current_booking: null },
          );
        }

      } else if (payload.scope === 'agent') {

        const booking = await this.model.booking.findOne({ _id: booking_id });
        await this.commonService.updateDriverLocationLogs(booking?.driver_id);
        const customer = await this.model.agentCustomers.findOne({ _id: booking?.agent_customer_id });
        customer.current_booking = null;

        // if booking is cancelled by customer (and is not on pass model) after driver reached the pickup point then apply cancellation charges on customer
        // if (booking?.ride_status === "reached_at_pickup" && booking?.payment_method !== "pass") {

        //   customer.pending_amount = Number(customer?.pending_amount || 0) + Number(booking?.cancellation_charges);

        // }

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

      await this.model.drivers.updateOne(
        { _id: cancelled_booking.driver_id },
        { current_booking: null, ride_status: ride_status.free },
      );

      const booking = await this.model.booking.findOne({ _id: booking_id });


      const activity_data: any = {
        ...(payload?.scope === 'driver' ? { driverId: payload?.user_id } : { agentId: payload?.user_id }),
        action: BookingActivites.Cancel,
        booking_id: booking_id,
        resource: 'Booking',
        description: 'Booking Cancelled',
        payload: {
          cancelled_by: payload?.scope,
          cancelled_reason: body?.cancelled_reason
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
        this.bookingService.rebroadcastBooking(cancelled_booking, cancelled_booking?.agent_id);
      }

      const sendTo =
        req?.payload?.user_id == cancelled_booking.customer_id
          ? cancelled_booking?.driver_id
          : cancelled_booking?.agent_id;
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

  async cancelBooking(
    agent_id: string,
    booking_id: string,
    req: any,
  ) {


    try {
      const booking = await this.model.booking.findOne({ _id: booking_id });
      const agent = await this.model.agents.findOne({ _id: agent_id });

      if (!booking || !agent) {
        throw new Error("Booking or Agent not found");
      }

      let language = req.headers['language'] || 'english';
      let key_1 = 'cancelled_booking';

      const cancel_booking_msg = await this.commonService.localization(
        language,
        key_1,
      );

      const refundAmount = this.commonService.calculateAgentPayableAmount(booking);
      console.log("refundAmount : ", refundAmount)

      const refund = await this.commonService.refund(booking, refundAmount);

      return {
        message: cancel_booking_msg[language],
        refund
      }

    } catch (error) {
      console.log("error in cancel booking ", error)
      throw error
    }

  }

  // async refund(
  //   booking,
  //   refundAmount: number,
  // ) {

  //   const payment_gateway = booking?.payment_gateway?.toLowerCase() || 'stripe';
  //   let refund;

  //   switch (payment_gateway) {
  //     case 'stripe':

  //       console.log("refund amount in stripe : ", refundAmount)
  //       refund = await this.stripeService.createRefund(booking.stripe_intent_id, refundAmount);
  //       console.log("refund in stripe : ", refund)
  //       booking.cancelled_by = 'agent';
  //       booking.cancelled_reason = 'Booking Cancelled by Agent';
  //       booking.booking_status = BookingStatus.Cancelled;
  //       booking.refund_confirmed = true;
  //       await booking.save();
  //       break;
  //     case 'razorpay':

  //       refund = await this.razorpayService.createRefund(booking.payment_id, refundAmount);
  //       console.log("refund in razorpay : ", refund)
  //       booking.cancelled_by = 'agent';
  //       booking.cancelled_reason = 'Booking Cancelled by Agent';
  //       booking.booking_status = BookingStatus.Cancelled;
  //       booking.refund_confirmed = true;
  //       await booking.save();

  //       break;
  //     case 'cashfree':

  //       refund = await this.cashfreeService.createRefund(booking.cashfree_refund_id, refundAmount, booking.booking_id);
  //       console.log("refund in cashfree : ", refund)
  //       booking.cancelled_by = 'agent';
  //       booking.cancelled_reason = 'Booking Cancelled by Agent';
  //       booking.booking_status = BookingStatus.Cancelled;
  //       booking.refund_confirmed = true;
  //       await booking.save();

  //       break;
  //   }

  //   return refund;

  // }

}


