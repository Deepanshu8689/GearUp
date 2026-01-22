import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { MakePaymentDto, PaymentType, transferMoneyDto } from './dto/payment.dto';
import { DbService } from 'src/db/db.service';
import { InjectStripe } from 'nestjs-stripe';
import Stripe from 'stripe';
import { CommonService } from 'src/common/common.service';
import { AddBankDto } from 'src/bank/dto/bank.dto';
import * as moment from 'moment';
import * as path from 'path';
import axios from 'axios';
import * as fs from 'fs';
import { log } from 'console';
import * as Handlebars from 'handlebars';
import { BookingService } from 'src/booking/booking.service';
import { BookingStatus, BookingType } from 'src/booking/schema/booking.schema';
import { MakePaymentDependency } from './stripe.interfaces';
import { Types } from 'mongoose';
import * as crypto from 'crypto';
import { RazorpayService } from 'src/common/helpers/razorpay-helper.service';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';
Handlebars;
@Injectable()
export class PaymentService {
  constructor(
    @InjectStripe() private readonly stripe: Stripe,
    private readonly model: DbService,
    private readonly commonService: CommonService,
    private readonly razorpayService: RazorpayService,
    private readonly cashfreeService: CashfreeService,
    private readonly bookingService: BookingService,
  ) {}
  async make_payment(body: MakePaymentDto, req) {
    try {
      let update_customer;
      const language = req.headers['language'];
      const booking = await this.model.booking.findOne({
        _id: body.booking_id,
      });
      const customer = await this.model.customers.findOne({
        _id: booking.customer_id,
      });

      const current_time = moment().valueOf();
      let scheduleBooking = false;

      const schedule_booking = await this.model.booking.findOne({
        driver_id: booking.driver_id,
        booking_type: BookingType.Schedule,
        schedule_date: {
          $lt: moment(current_time).add(15, 'minutes').valueOf(),
        },
      });

      if (schedule_booking) {
        await this.model.drivers.updateOne(
          { _id: schedule_booking.driver_id },
          { current_booking: schedule_booking._id },
        );
        await this.model.customers.updateOne(
          { _id: schedule_booking.customer_id },
          { current_booking: schedule_booking._id },
        );
        await this.model.booking.updateOne(
          { _id: schedule_booking._id },
          {
            is_ride_started: true,
            booking_type: BookingType.Current,
          },
        );
        scheduleBooking = true;
      }
      if (body.payment_type === PaymentType.Cash) {
        return await this.payment_with_cash(
          booking,
          language ?? customer?.preferred_language ?? 'english',
          scheduleBooking,
          schedule_booking,
        );
      }
      // STEP 1: Get payment_mode from app configuration
      const app_config = await this.model.appConfiguration.findOne();
      console.log(app_config);
      const payment_mode = app_config?.payment_mode?.toLowerCase() || 'stripe'; // default to stripe

      // STEP 2: Use switch for payment_mode only
      switch (payment_mode.toLowerCase()) {
        case 'stripe': {
          if (body.payment_type === PaymentType.Card) {
            if (!customer.customer_id) {
              const stripe_customer = await this.stripe.customers.create({
                name: customer.name,
                email: customer.email,
              });
              update_customer = await this.model.customers.findOneAndUpdate(
                { _id: customer._id },
                { customer_id: stripe_customer.id },
                { new: true },
              );
            }

            const total_amount_in_cents = Math.round(
              booking?.total_amount * 100,
            );

            const intent = await this.stripe.paymentIntents.create({
              amount: total_amount_in_cents,
              currency: 'usd',
              customer: customer?.customer_id || update_customer.customer_id,
              payment_method: body.payment_method_id,
              payment_method_options: {
                card: {
                  setup_future_usage: 'none',
                },
              },
              metadata: {
                type: PaymentType.Card,
                booking: body?.booking_id,
                user_id: String(customer?._id),
              },
            });
            let ephemeralKey;
            try {
              ephemeralKey = await this.stripe.ephemeralKeys.create(
                {
                  customer:
                    customer?.customer_id || update_customer.customer_id,
                },
                { apiVersion: '2025-02-24.acacia' },
              );
            } catch (error) {
              console.log(error, '<---empheralkey');
            }
            return {
              client_secret: intent?.client_secret,
              paymentIntent: intent.id,
              status: intent.status,
              requires_action: intent.status === 'requires_action',
              amount: parseFloat(booking?.total_amount.toFixed(2)),
              ephemeralKey: ephemeralKey?.secret ?? '',
              customer: customer?.customer_id || update_customer.customer_id,
            };
          } else if (body.payment_type === PaymentType.Wallet) {
            return await this.payment_with_wallet(
              customer,
              booking,
              language,
              scheduleBooking,
              schedule_booking,
            );
          } else {
            throw new HttpException(
              { error_description: 'Invalid Payment Type' },
              HttpStatus.BAD_REQUEST,
            );
          }
        }

        case 'razorpay': {
          if (body.payment_type === PaymentType.Card) {
            const total_amount_in_cents = Math.round(booking?.total_amount);
            const order = await this.razorpayService.createOrder(
              total_amount_in_cents,
              'INR',
            );

            await this.model.booking.updateOne(
              { _id: booking._id },
              { rzr_order_id: order?.id },
            );
            return {
              order_id: order?.id,
              amount: total_amount_in_cents * 100,
            };
          } else if (body.payment_type === PaymentType.Wallet) {
            const response = await this.payment_with_wallet(
              customer,
              booking,
              language,
              scheduleBooking,
              schedule_booking,
            );
            console.log('response', response);
            return response;
          } else {
            throw new HttpException(
              { error_description: 'Invalid Payment Type' },
              HttpStatus.BAD_REQUEST,
            );
          }
        }
        case 'cashfree': {
          if (body.payment_type === PaymentType.Card) {
            const customerForCashfree = {
              customer_id: String(customer?._id),
              customer_phone: '+' + customer?.country_code + customer?.phone,
              customer_email: customer?.email,
              customer_name: customer?.name,
            };
            const total_amount_in_cents = Math.round(booking?.total_amount);
            const order = await this.cashfreeService.createOrder(
              total_amount_in_cents,
              'INR',
              customerForCashfree,
            );
            console.log('cashfree order:::::::::::::::::::', order);

            await this.model.booking.updateOne(
              { _id: booking._id },
              { cashfree_order_id: order?.cf_order_id },
            );
            return {
              order_id: order.order_id,
              cf_order_id: order?.cf_order_id,
              payment_sessions_id: order?.payment_session_id,
              amount: total_amount_in_cents * 100,
            };
          } else if (body.payment_type === PaymentType.Wallet) {
            const response = await this.payment_with_wallet(
              customer,
              booking,
              language,
              scheduleBooking,
              schedule_booking,
            );
            console.log('response', response);
            return response;
          } else {
            throw new HttpException(
              { error_description: 'Invalid Payment Type' },
              HttpStatus.BAD_REQUEST,
            );
          }
        }

        default:
          throw new HttpException(
            { error_description: 'Invalid Payment Mode in App Config' },
            HttpStatus.BAD_REQUEST,
          );
      }
    } catch (error) {
      console.log(error, '<----from create intent for payment');
      throw error;
    }
  }

  async payment_with_cash(
    booking,
    language,
    scheduleBooking,
    schedule_booking,
  ) {
    try {
      // ================= CALCULATE FARE =================
      const {
        admin_commission_amount,
        commission_type,
        payout_amount,
        commission_gst,
        payout_gst,
        app_commission,
        isPass,
        payoutOwnerId,
        payoutTo,
      } = await this.commonService.calculateFare(booking);

      // ================= PAYMENTS =================
      await this.model.payments.findOneAndUpdate(
        { booking_id: booking._id },
        {
          $set: {
            customer_id: booking.customer_id,
            [payoutTo === 'driver' ? 'driver_id' : 'fleet_id']: payoutOwnerId,
            amount: booking.total_amount,
            commision_amount: admin_commission_amount.toFixed(2),
            payout_amount: payout_amount.toFixed(2),
            status: 'completed',
            payment_type: 'cash',
            pending_amount_status: isPass ? 'no_due' : 'due',
          },
          $setOnInsert: {
            booking_id: booking._id,
            created_at: Date.now(),
          },
        },
        { upsert: true },
      );

      await this.model.driverEarnings.findOneAndUpdate(
        { booking_id: booking._id },
        {
          $set: {
            customer_id: booking.customer_id,
            driver_id: booking.driver_id,
            booking_amount: booking.total_amount,
            admin_comission_amount: admin_commission_amount.toFixed(2),
            amount: payout_amount.toFixed(2),
          },
          $setOnInsert: { booking_id: booking._id },
        },
        { upsert: true },
      );

      await this.model.booking.updateOne(
        { _id: booking._id },
        {
          payment_confirmed: true,
          gst: commission_gst + payout_gst,
          commission_gst_amount: commission_gst,
          payout_gst_amount: payout_gst,
          app_commission,
          commission_type,
        },
      );

      this.commonService.getReciept(
        booking._id.toString(),
        booking?.timeZone || 'Asia/Kolkata',
      );

      // ================= SESSIONS =================
      const driverSessions = await this.model.sessions.find({
        user_id: booking.driver_id,
        scope: 'driver',
      });

      // =================================================
      // SCHEDULE BOOKING FLOW
      // =================================================
      if (scheduleBooking === true) {
        const customerSessions = await this.model.sessions.find({
          user_id: schedule_booking.customer_id,
          scope: 'customer',
        });

        const driverTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: 'DRIVER_RIDE_COMPLETED_NEXT_SCHEDULED',
          }).lean();

        const customerTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: 'CUSTOMER_NEXT_SCHEDULED_RIDE_REMINDER',
          }).lean();

        const lang = driverTemplate?.[language] ? language : 'english';

        for (const fcm of driverSessions) {
          await this.commonService.send_notification(
            {
              title: driverTemplate[lang].title,
              message: driverTemplate[lang].body,
            },
            fcm.fcm_token,
            {
              booking: schedule_booking,
              type: 'dispatcher_request',
              title: driverTemplate[lang].title,
              body: driverTemplate[lang].body,
            },
          );
        }

        for (const fcm of customerSessions) {
          await this.commonService.send_notification(
            {
              title: customerTemplate[lang].title,
              message: customerTemplate[lang].body,
            },
            fcm.fcm_token,
            {
              booking: schedule_booking,
              type: 'dispatcher_request',
              title: customerTemplate[lang].title,
              body: customerTemplate[lang].body,
            },
          );
        }
      }
      // =================================================
      // NORMAL RIDE COMPLETION FLOW
      // =================================================
      else {
        await this.model.customers.updateOne(
          { _id: booking.customer_id },
          { current_booking: null },
        );

        await this.model.drivers.updateOne(
          { _id: booking.driver_id },
          { current_booking: null, ride_status: 'free' },
        );

        const paymentDoneTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: 'PAYMENT_DONE',
          }).lean();

        const lang = paymentDoneTemplate?.[language] ? language : 'english';

        for (const fcm of driverSessions) {
          await this.commonService.send_notification(
            {
              title: paymentDoneTemplate[lang].title,
              message: paymentDoneTemplate[lang].body,
            },
            fcm.fcm_token,
            {
              type: 'payment_done',
              title: paymentDoneTemplate[lang].title,
              body: paymentDoneTemplate[lang].body,
            },
          );
        }
      }

      // ================= IMMEDIATE PAYOUT =================
      const config = await this.model.appConfiguration.findOne({});
      if (config?.payout_mode === 'IMMEDIATE' && payoutTo === 'driver') {
        this.commonService.transferImmediatePayout(booking._id);
      }

      // ================= API RESPONSE =================
      const completedTemplate =
        await this.model.NotificationTemplateModel.findOne({
          key: 'PAYMENT_COMPLETED',
        }).lean();

      const lang = completedTemplate?.[language] ? language : 'english';

      return {
        message: completedTemplate?.[lang]?.body || 'Payment completed',
      };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async payment_with_wallet(
    customer,
    booking,
    language,
    scheduleBooking,
    schedule_booking,
  ) {
    try {
      // ================= WALLET CHECK =================
      if (customer.wallet_balance < booking.total_amount) {
        const insufficientTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: 'INSUFFICIENT_WALLET_FUNDS',
          }).lean();

        const lang = insufficientTemplate?.[language] ? language : 'english';

        throw new HttpException(
          {
            error_code: insufficientTemplate[lang].title,
            error_description: insufficientTemplate[lang].body,
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      // ================= WALLET DEDUCTION =================
      await this.model.wallet.create({
        customer_id: customer._id,
        booking_id: booking._id,
        amount: booking.total_amount,
        status: 'deduct',
      });

      const [addMoney, deductMoney] = await Promise.all([
        this.model.wallet.find({ customer_id: customer._id, status: 'add' }),
        this.model.wallet.find({ customer_id: customer._id, status: 'deduct' }),
      ]);

      const total_wallet_balance = (
        addMoney.reduce((s, a) => s + a.amount, 0) -
        deductMoney.reduce((s, d) => s + d.amount, 0)
      ).toFixed(2);

      await this.model.customers.updateOne(
        { _id: customer._id },
        { wallet_balance: total_wallet_balance },
      );

      // ================= FARE CALCULATION =================
      const {
        admin_commission_amount,
        commission_type,
        payout_amount,
        commission_gst,
        payout_gst,
        app_commission,
        isPass,
        payoutOwnerId,
        payoutTo,
      } = await this.commonService.calculateFare(booking);

      // ================= DRIVER EARNINGS =================
      await this.model.driverEarnings.findOneAndUpdate(
        { booking_id: booking._id },
        {
          $set: {
            customer_id: booking.customer_id,
            driver_id: booking.driver_id,
            booking_amount: booking.total_amount,
            admin_comission_amount: admin_commission_amount.toFixed(2),
            amount: payout_amount.toFixed(2),
          },
          $setOnInsert: { booking_id: booking._id },
        },
        { upsert: true },
      );

      // ================= PAYMENTS =================
      await this.model.payments.findOneAndUpdate(
        { booking_id: booking._id },
        {
          $set: {
            customer_id: customer._id,
            [payoutTo === 'driver' ? 'driver_id' : 'fleet_id']: payoutOwnerId,
            amount: booking.total_amount,
            commision_amount: admin_commission_amount.toFixed(2),
            payout_amount: payout_amount.toFixed(2),
            status: 'completed',
            payment_type: 'wallet',
            pending_amount_status: isPass ? 'no_due' : 'due',
          },
          $setOnInsert: {
            booking_id: booking._id,
            created_at: Date.now(),
          },
        },
        { upsert: true },
      );

      // ================= BOOKING UPDATE =================
      await this.model.booking.updateOne(
        { _id: booking._id },
        {
          payment_confirmed: true,
          gst: commission_gst + payout_gst,
          commission_gst_amount: commission_gst,
          payout_gst_amount: payout_gst,
          app_commission,
          commission_type,
        },
      );

      this.commonService.getReciept(
        booking._id.toString(),
        customer?.timeZone || 'Asia/Kolkata',
      );

      // ================= SESSIONS =================
      const driverSessions = await this.model.sessions.find({
        user_id: booking.driver_id,
        scope: 'driver',
      });

      // =================================================
      // SCHEDULE BOOKING FLOW
      // =================================================
      if (scheduleBooking === true) {
        const customerSessions = await this.model.sessions.find({
          user_id: schedule_booking.customer_id,
          scope: 'customer',
        });

        const driverTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: 'DRIVER_RIDE_COMPLETED_NEXT_SCHEDULED',
          }).lean();

        const customerTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: 'CUSTOMER_NEXT_SCHEDULED_RIDE_REMINDER',
          }).lean();

        const lang = driverTemplate?.[language] ? language : 'english';

        for (const fcm of driverSessions) {
          await this.commonService.send_notification(
            {
              title: driverTemplate[lang].title,
              message: driverTemplate[lang].body,
            },
            fcm.fcm_token,
            {
              booking: schedule_booking,
              type: 'dispatcher_request',
              title: driverTemplate[lang].title,
              body: driverTemplate[lang].body,
            },
          );
        }

        for (const fcm of customerSessions) {
          await this.commonService.send_notification(
            {
              title: customerTemplate[lang].title,
              message: customerTemplate[lang].body,
            },
            fcm.fcm_token,
            {
              booking: schedule_booking,
              type: 'dispatcher_request',
              title: customerTemplate[lang].title,
              body: customerTemplate[lang].body,
            },
          );
        }
      }
      // =================================================
      // NORMAL RIDE COMPLETION FLOW
      // =================================================
      else {
        await this.model.customers.updateOne(
          { _id: booking.customer_id },
          { current_booking: null },
        );

        await this.model.drivers.updateOne(
          { _id: booking.driver_id },
          { current_booking: null, ride_status: 'free' },
        );

        const paymentDoneTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: 'PAYMENT_DONE',
          }).lean();

        const lang = paymentDoneTemplate?.[language] ? language : 'english';

        for (const fcm of driverSessions) {
          await this.commonService.send_notification(
            {
              title: paymentDoneTemplate[lang].title,
              message: paymentDoneTemplate[lang].body,
            },
            fcm.fcm_token,
            {
              type: 'payment_done',
              title: paymentDoneTemplate[lang].title,
              body: paymentDoneTemplate[lang].body,
            },
          );
        }
      }

      // ================= IMMEDIATE PAYOUT =================
      const config = await this.model.appConfiguration.findOne({});
      if (config?.payout_mode === 'IMMEDIATE' && payoutTo === 'driver') {
        this.commonService.transferImmediatePayout(booking._id);
      }

      const completedTemplate =
        await this.model.NotificationTemplateModel.findOne({
          key: 'PAYMENT_COMPLETED',
        }).lean();

      const lang = completedTemplate?.[language] ? language : 'english';

      return {
        message: completedTemplate[lang].body,
      };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  verifyAddedAmount = async (
    customer_id: Types.ObjectId,
    razorpay_payment_id: string,
    razorpay_order_id: string,
    razorpay_signature: string,
  ) => {
    // try {
    const secret = process.env.RAZORPAY_KEY_SECRET;

    const body = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(body)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      throw new BadRequestException('Payment verification failed');
    }
    const booking = await this.model.booking.findOne({
      rzr_order_id: razorpay_order_id,
    });
    if (booking) {
      const customer = await this.model.customers.findOne({
        _id: booking.customer_id,
      });
      let current_time = moment().valueOf();
      let scheduleBooking = false;
      // Adjust the time window as needed
      let schedule_booking = await this.model.booking.findOne({
        driver_id: booking.driver_id,
        booking_type: BookingType.Schedule,
        schedule_date: {
          // $gte: moment(current_time).subtract(15, 'minutes').valueOf(), // current time
          $lt: moment(current_time).add(15, 'minutes').valueOf(),
        },
      });

      if (schedule_booking) {
        // Update driver's current booking
        await this.model.drivers.updateOne(
          { _id: schedule_booking.driver_id },
          { current_booking: schedule_booking._id },
        );

        // Update customer's current booking
        await this.model.customers.updateOne(
          { _id: schedule_booking.customer_id },
          { current_booking: schedule_booking._id },
        );
        await this.model.booking.updateOne(
          { _id: schedule_booking._id },
          { is_ride_started: true, booking_type: BookingType.Current },
        );
        // Set scheduleBooking to true if a scheduled booking is found
        scheduleBooking = true;
      }
      await this.payment_with_card(
        body,
        booking,
        customer,
        customer.preferred_language ?? 'english',
        scheduleBooking,
        schedule_booking,
      );
    }

    return { message: 'payment completed' };
  };

  async payment_with_card(
    body,
    booking,
    customer,
    language,
    scheduleBooking,
    schedule_booking,
  ) {
    try {
      // ================= FARE CALCULATION =================
      const {
        admin_commission_amount,
        commission_type,
        payout_amount,
        commission_gst,
        payout_gst,
        app_commission,
        isPass,
        payoutOwnerId,
        payoutTo,
      } = await this.commonService.calculateFare(booking);

      // ================= PAYMENTS =================
      await this.model.payments.findOneAndUpdate(
        { booking_id: booking._id },
        {
          $set: {
            customer_id: customer._id,
            [payoutTo === 'driver' ? 'driver_id' : 'fleet_id']: payoutOwnerId,
            amount: booking.total_amount,
            commision_amount: admin_commission_amount.toFixed(2),
            payout_amount: payout_amount.toFixed(2),
            status: 'completed',
            payment_type: 'card',
            pending_amount_status: isPass ? 'no_due' : 'due',
          },
          $setOnInsert: {
            booking_id: booking._id,
            created_at: Date.now(),
          },
        },
        { upsert: true },
      );

      // ================= DRIVER EARNINGS =================
      await this.model.driverEarnings.findOneAndUpdate(
        { booking_id: booking._id },
        {
          $set: {
            customer_id: booking.customer_id,
            driver_id: booking.driver_id,
            booking_amount: booking.total_amount,
            admin_comission_amount: admin_commission_amount.toFixed(2),
            amount: payout_amount.toFixed(2),
          },
          $setOnInsert: { booking_id: booking._id },
        },
        { upsert: true },
      );

      // ================= BOOKING UPDATE =================
      await this.model.booking.updateOne(
        { _id: booking._id },
        {
          payment_confirmed: true,
          gst: commission_gst + payout_gst,
          commission_gst_amount: commission_gst,
          payout_gst_amount: payout_gst,
          app_commission,
          commission_type,
        },
      );

      this.commonService.getReciept(
        booking._id.toString(),
        customer?.timeZone || 'Asia/Kolkata',
      );

      // ================= SESSIONS =================
      const driverSessions = await this.model.sessions.find({
        user_id: booking.driver_id,
        scope: 'driver',
      });

      // =================================================
      // SCHEDULE BOOKING FLOW
      // =================================================
      if (scheduleBooking === true) {
        const customerSessions = await this.model.sessions.find({
          user_id: schedule_booking.customer_id,
          scope: 'customer',
        });

        const driverTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: 'DRIVER_RIDE_COMPLETED_NEXT_SCHEDULED',
          }).lean();

        const customerTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: 'CUSTOMER_NEXT_SCHEDULED_RIDE_REMINDER',
          }).lean();

        const lang = driverTemplate?.[language] ? language : 'english';

        for (const fcm of driverSessions) {
          await this.commonService.send_notification(
            {
              title: driverTemplate[lang].title,
              message: driverTemplate[lang].body,
            },
            fcm.fcm_token,
            {
              booking: schedule_booking,
              type: 'dispatcher_request',
              title: driverTemplate[lang].title,
              body: driverTemplate[lang].body,
            },
          );
        }

        for (const fcm of customerSessions) {
          await this.commonService.send_notification(
            {
              title: customerTemplate[lang].title,
              message: customerTemplate[lang].body,
            },
            fcm.fcm_token,
            {
              booking: schedule_booking,
              type: 'dispatcher_request',
              title: customerTemplate[lang].title,
              body: customerTemplate[lang].body,
            },
          );
        }
      }

      // =================================================
      // NORMAL RIDE COMPLETION FLOW
      // =================================================
      else {
        await this.model.customers.updateOne(
          { _id: booking.customer_id },
          { current_booking: null },
        );

        await this.model.drivers.updateOne(
          { _id: booking.driver_id },
          { current_booking: null, ride_status: 'free' },
        );

        const paymentDoneTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: 'PAYMENT_DONE',
          }).lean();

        const lang = paymentDoneTemplate?.[language] ? language : 'english';

        for (const fcm of driverSessions) {
          await this.commonService.send_notification(
            {
              title: paymentDoneTemplate[lang].title,
              message: paymentDoneTemplate[lang].body,
            },
            fcm.fcm_token,
            {
              type: 'payment_done',
              title: paymentDoneTemplate[lang].title,
              body: paymentDoneTemplate[lang].body,
            },
          );
        }
      }

      // ================= IMMEDIATE PAYOUT =================
      const config = await this.model.appConfiguration.findOne({});
      if (config?.payout_mode === 'IMMEDIATE' && payoutTo === 'driver') {
        this.commonService.transferImmediatePayout(booking._id);
      }

      // ================= API RESPONSE =================
      const completedTemplate =
        await this.model.NotificationTemplateModel.findOne({
          key: 'PAYMENT_COMPLETED',
        }).lean();

      const lang = completedTemplate?.[language] ? language : 'english';

      return {
        message: completedTemplate[lang].body,
      };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }
}