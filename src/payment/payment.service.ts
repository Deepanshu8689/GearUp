import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  MakePaymentDto,
  PaymentType,
  transferMoneyDto,
} from './dto/payment.dto';
import { DbService } from 'src/db/db.service';
import { InjectStripe } from 'nestjs-stripe';
import Stripe from 'stripe';
import { CommonService } from 'src/common/common.service';
import { AddBankDto } from 'src/bank/dto/bank.dto';
import * as moment from 'moment';
import * as path from 'path';
import axios from 'axios';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { log } from 'console';
import * as Handlebars from 'handlebars';
import { BookingService } from 'src/booking/booking.service';
import { BookingStatus, BookingType, PaymentMode, RequestType } from 'src/booking/schema/booking.schema';
import { MakePaymentDependency } from './stripe.interfaces';
import { Types } from 'mongoose';
import { Request, Response } from 'express';
import { StripeService } from 'src/common/helpers/stripe.service';
import { RazorpayService } from 'src/common/helpers/razorpay-helper.service';
import {
  SubscriptionCategory,
  SubscriptionType,
} from 'src/payout-subscription/schema/Subscription.schema';
import {
  AirportChargesPayout,
  ServiceTypeForDrivers,
  TransactionFeesPayBy,
} from 'src/configuration/schema/app-configuration.schema';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';

enum Gateway {
  Stripe = 'stripe',
  Razorpay = 'razorpay',
  Cashfree = 'cashfree',
}

@Injectable()
export class PaymentService {
  constructor(
    // @InjectStripe() private readonly stripe: Stripe,
    private readonly model: DbService,
    private readonly commonService: CommonService,
    private readonly bookingService: BookingService,
    private readonly stripeService: StripeService,
    private readonly razorpayService: RazorpayService,
    private readonly cashfreeService: CashfreeService,
  ) { }
  // async make_payment(body: MakePaymentDto, req) {
  //   try {
  //     let language = req.headers['language'] || 'english';
  //     const booking = await this.model.booking.findOne({
  //       _id: body.booking_id,
  //     });
  //     const customer = await this.model.customers.findOne({
  //       _id: booking.customer_id,
  //     });
  //     let current_time = moment().valueOf();
  //     let scheduleBooking = false;
  //     // Adjust the time window as needed
  //     let schedule_booking = await this.model.booking.findOne({
  //       driver_id: booking.driver_id,
  //       booking_type: BookingType.Schedule,
  //       schedule_date: {
  //         // $gte: moment(current_time).subtract(15, 'minutes').valueOf(), // current time
  //         $lt: moment(current_time).add(15, 'minutes').valueOf(),
  //       },
  //     });

  //     console.log('schedule_booking.................', schedule_booking);

  //     if (schedule_booking) {
  //       // Update driver's current booking
  //       await this.model.drivers.updateOne(
  //         { _id: schedule_booking.driver_id },
  //         { current_booking: schedule_booking._id },
  //       );

  //       // Update customer's current booking
  //       await this.model.customers.updateOne(
  //         { _id: schedule_booking.customer_id },
  //         { current_booking: schedule_booking._id },
  //       );
  //       await this.model.booking.updateOne(
  //         { _id: schedule_booking._id },
  //         { is_ride_started: true, booking_type: BookingType.Current },
  //       );
  //       // Set scheduleBooking to true if a scheduled booking is found
  //       scheduleBooking = true;
  //     }
  //     if (body.payment_type === 'cash') {
  //       const response = await this.payment_with_cash(
  //         booking,
  //         language,
  //         scheduleBooking,
  //         schedule_booking,
  //       );
  //       return response;
  //     } else if (body.payment_type === 'card') {
  //       const response = await this.payment_with_card(
  //         body,
  //         booking,
  //         customer,
  //         language,
  //         scheduleBooking,
  //         schedule_booking,
  //       );
  //       return response;
  //     } else if (body.payment_type === 'wallet') {
  //       const response = await this.payment_with_wallet(
  //         customer,
  //         booking,
  //         language,
  //         scheduleBooking,
  //         schedule_booking,
  //       );
  //       console.log('response', response);
  //       return response;
  //     }
  //   } catch (error) {
  //     console.log('error', error);
  //     throw error;
  //   }
  // }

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
      const company = await this.model.CompanyModel.findOne({
        _id: booking.company_id,
      });

      const current_time = moment().valueOf();
      let scheduleBooking = false;

      const schedule_booking = await this.model.booking.findOne({
        driver_id: booking.driver_id,
        booking_type: BookingType.Schedule,
        booking_status: BookingStatus.Accept,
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
        return await this.commonService.payment_with_cash(
          booking,
          language ?? customer?.preferred_language ?? 'english',
          scheduleBooking,
          schedule_booking,
        );
      }

      if (body.payment_type === PaymentType.Credit) {
        return await this.payment_with_credit(
          company,
          booking,
          language,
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
              const stripe_customer = await this.stripeService.createCustomer({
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

            const intent = await this.stripeService.createPaymentIntent({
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
              ephemeralKey = await this.stripeService.createEphemeralKey(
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
          } else if (body?.payment_type === PaymentType.Pass) {
            return await this.payment_with_pass(
              body,
              booking,
              customer,
              language,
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
            const notes = {
              purpose: 'booking_payment',
              booking: body?.booking_id,
              user_id: String(customer?._id),
            };
            const total_amount_in_cents = Math.round(booking?.total_amount);
            const order = await this.razorpayService.createOrder(
              total_amount_in_cents,
              'INR',
              notes,
            );

            await this.model.booking.updateOne(
              { _id: booking._id },
              { rzr_order_id: order?.id },
            );

            return {
              order_id: order?.id,
              amount: total_amount_in_cents * 100,
            };
          } else if (body?.payment_type === PaymentType.Pass) {
            return await this.payment_with_pass(
              body,
              booking,
              customer,
              language,
            );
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
            const notes = {
              purpose: 'booking_payment',
              booking: body?.booking_id,
              user_id: String(customer?._id),
            };

            const customerForCashfree = {
              customer_id: String(customer?._id),
              customer_phone: '+' + customer?.country_code + customer?.phone,
              customer_email: customer?.email,
              customer_name: customer?.name,
            };

            console.log('amount to be paid ---------', booking?.total_amount);

            // const total_amount_in_cents = Math.round(booking?.total_amount);
            const order = await this.cashfreeService.createOrder(
              booking?.total_amount,
              'INR',
              customerForCashfree,
              notes,
            );
            console.log('cashfree order:::::::::::::::::::', order);

            await this.model.booking.updateOne(
              { _id: booking._id },
              {
                cashfree_order_id: order?.cf_order_id,
                cashfree_refund_id: order?.order_id,
              },
            );

            return {
              order_id: order.order_id,
              cf_order_id: order?.cf_order_id,
              payment_sessions_id: order?.payment_session_id,
              amount: order?.order_amount,
            };
          } else if (body?.payment_type === PaymentType.Pass) {
            return await this.payment_with_pass(
              body,
              booking,
              customer,
              language,
            );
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

  async newMakePayment(body: MakePaymentDto, req) {
    try {
      console.log("INNNNNNNNN..........newMakePayment");

      const language = req?.headers?.['language'];
      const booking = await this.model.booking.findOne({ _id: body.booking_id });
      const customer = await this.model.customers.findOne({ _id: booking.customer_id });
      const company = await this.model.CompanyModel.findOne({ _id: booking.company_id });
      const agent = await this.model.agents.findOne({ _id: booking.agent_id });

      // check is any booking scheduled ?
      const { isBookingScheduled, scheduledBooking } =
        await this.commonService.isAnyBookingScheduled(booking.driver_id, booking.agent_customer_id);

      switch (body?.payment_type) {
        case PaymentType.Card: {
          if (booking.agent_id && booking.requested_by === 'agent') {
            return await this.createPaymentOrder(body, booking, agent);
          }
          return await this.createPaymentOrder(body, booking, customer);
        }

        case PaymentType.Cash:
        case PaymentType.Credit:
        case PaymentType.Pass:
        case PaymentType.Wallet: {
          return await this.commonService.finishPayment(
            body?.payment_type,
            booking,
            company || customer,
            language || 'english',
            isBookingScheduled,
            scheduledBooking,
          );
        }

        default: {
          throw new HttpException(
            {
              error_code: 'INVALID_PAYMENT_TYPE',
              error_description: 'Invalid payment type.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async createPaymentOrder(body: MakePaymentDto, booking, customer) {
    try {
      const app_config = await this.model.appConfiguration.findOne();
      const booking_type = booking.requested_by === 'agent' ? 'agent' : 'customer';

      const payment_mode = app_config?.payment_mode?.toLowerCase() || 'stripe'; // default to stripe

      // STEP 2: Use switch for payment_mode only

      const pendingAmount = Number(customer?.pending_amount || 0);

      switch (payment_mode.toLowerCase()) {
        case Gateway?.Stripe: {
          let update_customer;

          if (!customer.customer_id) {
            const stripe_customer = await this.stripeService.createCustomer({
              name: customer.name,
              email: customer.email,
            });

            if (booking_type === 'agent') {
              update_customer = await this.model.agents.findOneAndUpdate(
                { _id: customer._id },
                { customer_id: stripe_customer.id },
                { new: true },
              );
            } else {
              update_customer = await this.model.customers.findOneAndUpdate(
                { _id: customer._id },
                { customer_id: stripe_customer.id },
                { new: true },
              );
            }
          }

          let total_amount_in_cents;
          console.log("agent------->", booking_type)
          if (booking_type === 'agent') {
            const agent_commission = booking.agent_commission;
            const finalAmount = +(booking?.total_amount - agent_commission).toFixed(2);

            console.log('agent_commission: ', agent_commission);
            console.log('booking?.total_amount: ', booking?.total_amount);
            console.log('finalAmount: ', finalAmount);

            total_amount_in_cents = Math.round((finalAmount) * 100);
          }
          else {
            total_amount_in_cents = Math.round((booking?.total_amount) * 100);
          }

          console.log("total_amount_in_cents------->", total_amount_in_cents)

          const paymentStatement = this.getPaymentDescription(booking);

          const intent = await this.stripeService.createPaymentIntent({
            amount: total_amount_in_cents,
            currency: 'usd',
            customer: customer?.customer_id || update_customer.customer_id,
            payment_method: body.payment_method_id,
            payment_method_options: {
              card: {
                setup_future_usage: 'none',
              },
            },
            description: paymentStatement,
            metadata: {
              type: PaymentType.Card,
              booking: body?.booking_id,
              user_id: String(customer?._id),
            },
          });

          let ephemeralKey;

          try {
            ephemeralKey = await this.stripeService.createEphemeralKey(
              {
                customer: customer?.customer_id || update_customer.customer_id,
              },
              { apiVersion: '2025-02-24.acacia' },
            );
          } catch (error) {
            console.log(error, '<---empheralkey');
          }

          await this.model.booking.updateOne(
            { _id: booking._id },
            {
              stripe_intent_id: intent.id,
              payment_gateway: PaymentMode.Stripe
            },
          );


          return {
            client_secret: intent?.client_secret,
            paymentIntent: intent.id,
            status: intent.status,
            requires_action: intent.status === "requires_action",
            amount: parseFloat((booking?.total_amount + pendingAmount).toFixed(2)),
            ephemeralKey: ephemeralKey?.secret ?? "",
            customer: customer?.customer_id || update_customer.customer_id
          };
        }

        case Gateway?.Razorpay: {
          const notes = {
            purpose: 'booking_payment',
            booking: body?.booking_id,
            user_id: String(customer?._id),
          }
          let total_amount_in_cents;
          if (booking_type === 'agent') {
            if (!booking || typeof booking.total_amount !== 'number') {
              throw new Error('Invalid booking amount');
            }
            const agent_commission = booking.agent_commission;
            const finalAmount = +(booking?.total_amount - agent_commission).toFixed(2);

            console.log('agent_commission: ', agent_commission);
            console.log('booking?.total_amount: ', booking?.total_amount);
            console.log('finalAmount: ', finalAmount);

            total_amount_in_cents = Math.round((finalAmount));
          }
          else {
            total_amount_in_cents = Math.round((booking?.total_amount));
          }
          const order = await this.razorpayService.createOrder(total_amount_in_cents, "INR", notes);
          console.log("Oredr---------------", order)
          await this.model.booking.updateOne(
            { _id: booking._id },
            {
              rzr_order_id: order?.id,
              payment_gateway: PaymentMode.Razorpay
            },
          );

          return {
            order_id: order?.id,
            amount: total_amount_in_cents
          };
        }

        case Gateway?.Cashfree: {
          const notes = {
            purpose: 'booking_payment',
            booking: body?.booking_id,
            user_id: String(customer?._id),
          };

          const customerForCashfree = {
            customer_id: String(customer?._id),
            customer_phone: '+' + customer?.country_code + customer?.phone,
            customer_email: customer?.email,
            customer_name: customer?.name,
          };

          let total_amount;
          console.log("agent------->", booking_type)
          if (booking_type === 'agent') {
            const agent_commission = booking.agent_commission;
            const finalAmount = +(booking?.total_amount - agent_commission).toFixed(2);

            console.log('agent_commission: ', agent_commission);
            console.log('booking?.total_amount: ', booking?.total_amount);
            console.log('finalAmount: ', finalAmount);

            total_amount = finalAmount;
          }
          else {
            total_amount = booking?.total_amount;
          }

          const order = await this.cashfreeService.createOrder(total_amount, 'INR', customerForCashfree, notes);

          await this.model.booking.updateOne(
            { _id: booking._id },
            {
              cashfree_order_id: order?.cf_order_id,
              cashfree_refund_id: order?.order_id,
              payment_gateway: PaymentMode.Cashfree
            },
          );

          return {
            order_id: order.order_id,
            cf_order_id: order?.cf_order_id,
            payment_sessions_id: order?.payment_session_id,
            amount: order?.order_amount,
          };
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async finishPaymentForAgent(
    paymentType: PaymentType,
    booking,
    payer, // agent
    language: string,
    isBookingScheduled: boolean,
    scheduledBooking?,
    payment_id?
  ) {

    console.log("finishPaymentForAgent----------------", booking)
    await this.model.payments.findOneAndUpdate(
      { booking_id: booking._id },
      {
        $set: {
          agent_id: payer._id,
          amount: booking.total_amount,
          agent_commission: booking.agent_commission,
          status: 'completed',
          payment_type: paymentType,
          pending_amount_status: 'due',
          tip_amount: Number(booking?.tip_amount || 0),
          created_at: Date.now(),
        },
        $setOnInsert: {
          booking_id: booking._id,
        },
      },
      { upsert: true },
    );

    const confirmedBooking = await this.model.booking.findByIdAndUpdate(
      { _id: booking._id },
      {
        payment_confirmed: true,
        payment_id: payment_id,
        driver_id: null,
        booking_status: null
      },
      { new: true }
    );


    const agentCustomer = await this.model.agentCustomers.findOneAndUpdate(
      { _id: booking.agent_customer_id },
      { current_booking: confirmedBooking._id },
      { new: true }
    );

    if (confirmedBooking.booking_type === BookingType.Current) {
      this.bookingService.send_ride_request_to_drivers(confirmedBooking, agentCustomer._id).then(() => {
        console.log("Push sent to nearest drivers");
      }).catch((error) => {
        console.log("Error sending push to nearest drivers", error);
      });
    }

    this.commonService.getReciept(
      booking._id.toString(),
      payer?.timeZone || payer?.timezone || 'Asia/Kolkata',
    );

    if (!isBookingScheduled) {
      await this.model.agentCustomers.updateOne(
        { _id: booking.agent_customer_id },
        { current_booking: null },
      );
    }

    if (isBookingScheduled) {

      const customerSessions = await this.model.sessions.find({
        user_id: scheduledBooking.agent_id,
        scope: 'agent',
      });

    }

    const completed = await this.commonService.localization(
      language,
      'payment_completed',
    );

    return { message: completed?.[language] };
  }

  private getPaymentDescription(booking) {

    let rideType = "Local Ride";

    switch (booking?.request_type) {

      case RequestType.Ride: {
        rideType = "Local Ride";
        break;
      }

      case RequestType.Parcel: {
        rideType = "Parcel delivery";
        break;
      }

      case RequestType.Hourly: {
        rideType = "Hourly Rental Ride";
        break;
      }

      case RequestType.intercity: {
        rideType = "Intercity Ride";
        break;
      }

      default: {
        rideType = "Ride";
        break;
      }

    }

    return `${rideType}: Booking id: #${booking?.booking_id} From ${booking?.pickup_address} To ${booking?.drop_address}`;

  }

  async Add_money_to_wallet(
    amount,
    customer_id,
    currency,
    currency_convert_amount,
  ) {
    try {
      let total_add_amount = 0;
      let total_deduct_amount = 0;
      if (currency === 'INR') {
        await this.model.wallet.create({
          customer_id: customer_id,
          amount: currency_convert_amount,
          status: 'add',
          created_at: Date.now(),
        });
      } else if (currency === 'USD') {
        await this.model.wallet.create({
          customer_id: customer_id,
          amount: amount,
          status: 'add',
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
      return { message: 'payment completed' };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async add_money_to_wallet_company(
    amount,
    company_id,
    currency,
    currency_convert_amount,
  ) {
    try {
      let total_add_amount = 0;
      let total_deduct_amount = 0;
      if (currency === 'INR') {
        await this.model.wallet.create({
          company_id: company_id,
          amount: currency_convert_amount,
          status: 'add',
          created_at: Date.now(),
        });
      } else if (currency === 'USD') {
        await this.model.wallet.create({
          company_id: company_id,
          amount: amount,
          status: 'add',
          created_at: Date.now(),
        });
      }
      const add_money = await this.model.wallet.find({
        company_id: company_id,
        status: 'add',
      });
      const deduct_money = await this.model.wallet.find({
        company_id: company_id,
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
      await this.model.CompanyModel.updateOne(
        { _id: company_id },
        { wallet_balance: total_wallet_balance },
      );
      return { message: 'payment completed' };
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
      if (customer.wallet_balance >= booking.total_amount) {
        // ================= EXISTING LOGIC (UNCHANGED) =================
        let total_add_amount = 0;
        let total_deduct_amount = 0;

        await this.model.wallet.create({
          customer_id: customer._id,
          booking_id: booking._id,
          amount: booking.total_amount,
          status: 'deduct',
        });

        const add_money = await this.model.wallet.find({
          customer_id: customer.id,
          status: 'add',
        });

        const deduct_money = await this.model.wallet.find({
          customer_id: customer.id,
          status: 'deduct',
        });

        for (const add of add_money) total_add_amount += add.amount;
        for (const deduct of deduct_money) total_deduct_amount += deduct.amount;

        const total_wallet_balance = (
          total_add_amount - total_deduct_amount
        ).toFixed(2);

        await this.model.customers.updateOne(
          { _id: customer._id },
          { wallet_balance: total_wallet_balance },
        );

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
              created_at: Date.now(),
              booking_id: booking._id,
            },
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
          booking?._id?.toString(),
          customer?.timeZone || 'Asia/Kolkata',
        );

        const driverSessions = await this.model.sessions.find({
          user_id: booking.driver_id,
          scope: 'driver',
        });

        // ================= SCHEDULE / NORMAL FLOW =================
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

          for (const fcm of driverSessions) {
            await this.commonService.send_notification(
              {
                title: driverTemplate[language].title,
                message: driverTemplate[language].body,
              },
              fcm.fcm_token,
              {
                booking: schedule_booking,
                type: 'dispatcher_request',
                title: driverTemplate[language].title,
                body: driverTemplate[language].body,
              },
            );
          }

          for (const fcm of customerSessions) {
            await this.commonService.send_notification(
              {
                title: customerTemplate[language].title,
                message: customerTemplate[language].body,
              },
              fcm.fcm_token,
              {
                booking: schedule_booking,
                type: 'dispatcher_request',
                title: customerTemplate[language].title,
                body: customerTemplate[language].body,
              },
            );
          }
        } else {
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

          for (const fcm of driverSessions) {
            await this.commonService.send_notification(
              {
                title: paymentDoneTemplate[language].title,
                message: paymentDoneTemplate[language].body,
              },
              fcm.fcm_token,
              {
                type: 'payment_done',
                title: paymentDoneTemplate[language].title,
                body: paymentDoneTemplate[language].body,
              },
            );
          }
        }

        const config = await this.model.appConfiguration.findOne({});
        if (config?.payout_mode === 'IMMEDIATE' && payoutTo === 'driver') {
          this.commonService.transferImmediatePayout(booking?._id);
        }

        const localization = await this.commonService.localization(
          language,
          'payment_completed',
        );

        return { message: localization[language] };
      } else {
        // ================= INSUFFICIENT WALLET FUNDS (FIXED) =================
        const template = await this.model.NotificationTemplateModel.findOne({
          key: 'INSUFFICIENT_WALLET_FUNDS',
        }).lean();

        if (!template || !template[language]) {
          throw new Error('INSUFFICIENT_WALLET_FUNDS template not found');
        }

        throw new HttpException(
          {
            error_code: template[language].title,
            error_description: template[language].body,
          },
          HttpStatus.BAD_REQUEST,
        );
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async payment_with_card(
    body,
    booking,
    customer,
    language,
    scheduleBooking,
    schedule_booking,
  ) {
    try {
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

      await this.model.payments.findOneAndUpdate(
        { booking_id: booking?._id },
        {
          $set: {
            customer_id: customer._id,
            [payoutTo === 'fleet' ? 'fleet_id' : 'driver_id']: payoutOwnerId,
            amount: booking.total_amount,
            commision_amount: admin_commission_amount.toFixed(2),
            payout_amount: payout_amount.toFixed(2),
            status: 'completed',
            payment_type: 'card',
            created_at: Date.now(),
            pending_amount_status: isPass ? 'no_due' : 'due',
          },
          $setOnInsert: {
            booking_id: booking._id,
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
            admin_comission_amount: admin_commission_amount,
            amount: payout_amount,
          },
          $setOnInsert: {
            booking_id: booking._id,
          },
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
        booking?._id?.toString(),
        customer?.timeZone || 'Asia/Kolkata',
      );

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

        for (const fcm of driverSessions) {
          await this.commonService.send_notification(
            {
              title: driverTemplate[language].title,
              message: driverTemplate[language].body,
            },
            fcm.fcm_token,
            {
              booking: schedule_booking,
              type: 'dispatcher_request',
              title: driverTemplate[language].title,
              body: driverTemplate[language].body,
            },
          );
        }

        for (const fcm of customerSessions) {
          await this.commonService.send_notification(
            {
              title: customerTemplate[language].title,
              message: customerTemplate[language].body,
            },
            fcm.fcm_token,
            {
              booking: schedule_booking,
              type: 'dispatcher_request',
              title: customerTemplate[language].title,
              body: customerTemplate[language].body,
            },
          );
        }

        // =================================================
        // NORMAL RIDE COMPLETION FLOW
        // =================================================
      } else {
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

        for (const fcm of driverSessions) {
          await this.commonService.send_notification(
            {
              title: paymentDoneTemplate[language].title,
              message: paymentDoneTemplate[language].body,
            },
            fcm.fcm_token,
            {
              type: 'payment_done',
              title: paymentDoneTemplate[language].title,
              body: paymentDoneTemplate[language].body,
            },
          );
        }
      }

      const config = await this.model.appConfiguration.findOne({});
      if (config?.payout_mode === 'IMMEDIATE' && payoutTo === 'driver') {
        this.commonService.transferImmediatePayout(booking?._id);
      }

      const localization = await this.commonService.localization(
        language,
        'payment_completed',
      );

      return { message: localization[language] };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async payment_with_pass(body, booking, customer, language) {
    try {
      const passAvailability =
        await this.commonService.checkHaveActivePassForBooking(customer._id, {
          vehicle_id: booking.vehicle_id,
          time: booking?.schedule_date
            ? booking?.schedule_date
            : booking?.created_at,
        });

      if (!passAvailability?.isAvailable) {
        throw new HttpException(
          {
            error_code: 'No active pass available for this booking.',
            error_description: 'No active pass available for this booking.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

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

      await this.model.payments.findOneAndUpdate(
        { booking_id: booking?._id },
        {
          $set: {
            customer_id: customer._id,
            [payoutTo === 'fleet' ? 'fleet_id' : 'driver_id']: payoutOwnerId,
            amount: booking.total_amount,
            commision_amount: admin_commission_amount.toFixed(2),
            payout_amount: payout_amount.toFixed(2),
            status: 'completed',
            payment_type: 'pass',
            created_at: Date.now(),
            pass_id: passAvailability?.pass?._id,
            pending_amount_status: isPass ? 'no_due' : 'due',
          },
          $setOnInsert: {
            booking_id: booking._id,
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
            admin_comission_amount: admin_commission_amount,
            amount: payout_amount,
          },
          $setOnInsert: {
            booking_id: booking._id,
          },
        },
        { upsert: true },
      );

      await this.model.booking.updateOne(
        { _id: booking._id },
        {
          payment_confirmed: true,
          gst: commission_gst + payout_gst,
          payout_gst_amount: payout_gst,
          commission_gst_amount: commission_gst,
          app_commission,
          commission_type,
        },
      );

      this.commonService.getReciept(
        booking?._id?.toString(),
        customer?.timeZone || 'Asia/Kolkata',
      );

      const driverSessions = await this.model.sessions.find({
        user_id: booking.driver_id,
        scope: 'driver',
      });

      await this.model.customers.updateOne(
        { _id: booking.customer_id },
        { current_booking: null },
      );

      await this.model.drivers.updateOne(
        { _id: booking.driver_id },
        { current_booking: null, ride_status: 'free' },
      );

      // ---------------- PAYMENT DONE NOTIFICATION ----------------
      const paymentDoneTemplate =
        await this.model.NotificationTemplateModel.findOne({
          key: 'PAYMENT_DONE',
        }).lean();

      if (!paymentDoneTemplate || !paymentDoneTemplate[language]) {
        throw new Error('PAYMENT_DONE notification template not found');
      }

      for (const fcmTokens of driverSessions) {
        await this.commonService.send_notification(
          {
            title: paymentDoneTemplate[language].title,
            message: paymentDoneTemplate[language].body,
          },
          fcmTokens.fcm_token,
          {
            type: 'payment_done',
            title: paymentDoneTemplate[language].title,
            body: paymentDoneTemplate[language].body,
          },
        );
      }
      // -----------------------------------------------------------

      const config = await this.model.appConfiguration.findOne({});
      if (config?.payout_mode === 'IMMEDIATE' && payoutTo === 'driver') {
        this.commonService.transferImmediatePayout(booking?._id);
      }

      const localization = await this.commonService.localization(
        language,
        'payment_completed',
      );

      return { message: localization[language] };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async payment_with_credit(
    company,
    booking,
    language: string | number,
    scheduleBooking: boolean,
    schedule_booking,
  ) {
    try {
      const total_amount_have = company.credit_limit + company.wallet_balance;
      if (total_amount_have >= booking.total_amount) {
        let total_add_amount = 0;
        let total_deduct_amount = 0;

        await this.model.wallet.create({
          company_id: company._id,
          booking_id: booking._id,

          amount: booking.total_amount,
          status: 'deduct',
        });

        //update customer wallet balance
        const add_money = await this.model.wallet.find({
          company_id: company._id,
          status: 'add',
        });

        const deduct_money = await this.model.wallet.find({
          company_id: company._id,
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
          { _id: company._id },
          { wallet_balance: total_wallet_balance },
        );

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

        await this.model.driverEarnings.findOneAndUpdate(
          {
            booking_id: booking._id,
          },
          {
            $set: {
              customer_id: booking.customer_id,
              driver_id: booking.driver_id,
              booking_amount: booking.total_amount,
              admin_comission_amount: admin_commission_amount.toFixed(2),
              amount: payout_amount.toFixed(2),
            },
            $setOnInsert: {
              booking_id: booking._id,
            },
          },
          {
            upsert: true,
          },
        );

        await this.model.payments.findOneAndUpdate(
          {
            booking_id: booking._id,
          },
          {
            $set: {
              company_id: company._id,
              [payoutTo === 'driver' ? 'driver_id' : 'fleet_id']: payoutOwnerId,
              amount: booking.total_amount,
              commision_amount: admin_commission_amount.toFixed(2),
              payout_amount: payout_amount.toFixed(2),
              status: 'completed',
              payment_type: 'credit',
              pending_amount_status: isPass ? 'no_due' : 'due',
            },
            $setOnInsert: {
              created_at: Date.now(),
              booking_id: booking._id,
            },
          },
          {
            upsert: true,
          },
        );

        await this.model.booking.updateOne(
          { _id: booking._id },
          {
            payment_confirmed: true,
            gst: commission_gst + payout_gst,
            commission_gst_amount: commission_gst,
            payout_gst_amount: payout_gst,
            app_commission: app_commission,
            commission_type: commission_type,
          },
        );

        this.commonService.getReciept(
          booking?._id?.toString(),
          company?.timezone || 'Asia/Kolkata',
        );

        const fcm_token = await this.model.sessions.find({
          user_id: booking.driver_id,
          scope: 'driver',
        });

        if (scheduleBooking === true) {
          const cus_fcm_token = await this.model.sessions.find({
            user_id: schedule_booking.customer_id,
            scope: 'customer',
          });

          for (const fcmTokens of fcm_token) {
            let pushData = {
              title:
                'Ride completed. Your next scheduled ride will start shortly',
              message: `The payment for your completed ride has been processed successfully. Your next scheduled ride is set to start soon. Please be prepared.`,
            };
            let data_push = {
              booking: schedule_booking,
              type: 'dispatcher_request',
              title:
                'Ride completed. Your next scheduled ride will start shortly',
              body: `The payment for your completed ride has been processed successfully. Your next scheduled ride is set to start soon. Please be prepared.`,
            };
            this.commonService.send_notification(
              pushData,
              fcmTokens.fcm_token,
              data_push,
            );
          }

          for (const fcmTokens of cus_fcm_token) {
            let pushData = {
              title: 'Get ready! Your next scheduled ride is starting soon',
              message:
                'Your next scheduled ride is just around the corner. Please be prepared for pickup shortly. We look forward to serving you again!',
            };
            let data_push = {
              booking: schedule_booking,
              type: 'dispatcher_request',
              title: 'Get ready! Your next scheduled ride is starting soon',
              body: 'Your next scheduled ride is just around the corner. Please be prepared for pickup shortly. We look forward to serving you again!',
            };
            this.commonService.send_notification(
              pushData,
              fcmTokens.fcm_token,
              data_push,
            );
          }
        } else {
          await this.model.customers.updateOne(
            { _id: booking.customer_id },
            { current_booking: null },
          );
          await this.model.drivers.updateOne(
            { _id: booking.driver_id },
            { current_booking: null, ride_status: 'free' },
          );
          const key1 = 'payment_done_title';
          const key2 = 'payment_done_description';
          const payment_done_title = await this.commonService.localization(
            language,
            key1,
          );
          const payment_done_description =
            await this.commonService.localization(language, key2);

          for (const fcmTokens of fcm_token) {
            let pushData = {
              title: payment_done_title[language],
              message: payment_done_description[language],
            };
            let data_push = {
              type: 'payment_done',
              title: payment_done_title[language],
              body: payment_done_description[language],
            };
            this.commonService.send_notification(
              pushData,
              fcmTokens.fcm_token,
              data_push,
            );
          }
        }

        const config = await this.model.appConfiguration.findOne({});

        if (config?.payout_mode === 'IMMEDIATE' && payoutTo === 'driver') {
          this.commonService.transferImmediatePayout(booking?._id);
        }

        const key = 'payment_completed';
        const localization = await this.commonService.localization(
          language,
          key,
        );
        return { message: localization[language] };
      } else {
        const key1 = 'insufficient_fund_title';
        const key2 = 'insufficient_fund_descrpition';
        const insufficient_fund_title = await this.commonService.localization(
          language,
          key1,
        );
        const insufficient_fund_descrpition =
          await this.commonService.localization(language, key2);
        throw new HttpException(
          {
            error_code: insufficient_fund_title[language],
            error_description: insufficient_fund_descrpition[language],
          },
          HttpStatus.BAD_REQUEST,
        );
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async addBank(body: AddBankDto, name: string, currency) {
    try {
      return await this.stripeService.createToken({
        bank_account: {
          country: body.country,
          currency: currency,
          account_holder_name: name,
          account_holder_type: 'individual',
          routing_number: body.routing_number,
          account_number: body.account_number,
        },
      });
    } catch (error) {
      console.log(error);
      throw error;
    }
  }

  async uploadStripeDoc(file_url: any) {
    var buffer = await axios.get(file_url, { responseType: 'arraybuffer' });
    var file = await this.stripeService.createFile({
      purpose: 'identity_document',
      file: {
        data: buffer.data,
        name: file_url,
        type: 'application/octet-stream',
      },
    });
    return file;
  }

  async calculateFleetPayoutData(fleetId: string) {
    const [payments, cashPayments, referralsAdded, referralsDeducted] =
      await Promise.all([
        this.model.payments.find({
          fleet_id: fleetId,
          payout_to_driver: 'pending',
        }),
        this.model.payments.find({
          fleet_id: fleetId,
          payout_to_driver: 'pending',
          payment_type: 'cash',
        }),
        this.model.wallet.find({
          fleet_id: fleetId,
          wallet_type: { $in: ['from_driver_refer', 'for_owner_refer'] },
          status: 'add',
        }),
        this.model.wallet.find({
          fleet_id: fleetId,
          wallet_type: { $in: ['from_driver_refer', 'for_owner_refer'] },
          status: 'deduct',
        }),
      ]);

    const referralAdded = referralsAdded.reduce(
      (sum, r) => sum + Number(r?.amount || 0),
      0,
    );

    const referralDeducted = referralsDeducted.reduce(
      (sum, r) => sum + Number(r?.amount || 0),
      0,
    );

    const finalReferralAmount = referralAdded - referralDeducted;

    let totalBaseFare = 0;
    let totalTip = 0;
    let totalToll = 0;
    let totalPayoutAmount = 0;
    let totalEarningAmount = 0;
    let totalCommissionAmount = 0;
    let numberOfTrips = 0;
    let totalCashEarning = 0;

    let unpaidCash = 0;
    let settledCash = 0;
    let amountPaid = 0;

    const bookingIds = payments.map(p => p?.booking_id);
    const bookingDocs = await this.model.booking.find({ _id: { $in: bookingIds } });

    const bookingMap: any = {};
    bookingDocs.forEach((b) => (bookingMap[b._id?.toString()] = b));

    for (const c of cashPayments) {
      totalCashEarning += Number(c?.amount || 0);

      if (c.pending_amount_status !== 'no_due') {
        unpaidCash += Number(c?.amount || 0);
      } else {
        settledCash += Number(c?.payout_amount || 0);
      }
    }

    for (const p of payments) {
      const b = bookingMap[p?.booking_id?.toString()];

      numberOfTrips++;

      totalBaseFare += Number(b?.base_fee || 0);
      totalTip += Number(b?.tip_driver || 0);
      totalToll += Number(b?.toll_price || 0);

      totalEarningAmount += Number(p?.amount || 0);
      totalCommissionAmount += Number(p?.commision_amount || 0);

      if (p.payout_to_driver === 'completed' && p.payment_type !== 'cash') {
        amountPaid += Number(p?.payout_amount || 0);
      }
    }

    const calculatedAmount =
      (totalEarningAmount - totalCommissionAmount + finalReferralAmount) -
      amountPaid -
      settledCash;

    let netPayout = 0;
    let driverOwes = false;
    let pendingSubmitCash: any = 0;

    if (calculatedAmount < unpaidCash) {
      driverOwes = true;
      pendingSubmitCash = (unpaidCash - calculatedAmount).toFixed(2);
      netPayout = 0;
    } else {
      netPayout = calculatedAmount - unpaidCash;
    }

    totalPayoutAmount = netPayout;

    return {
      payments,
      cashPayments,
      finalReferralAmount,
      totalPayoutAmount,
      totalEarningAmount,
      totalCommissionAmount,
      totalBaseFare,
      totalTip,
      totalToll,
      totalCashEarning,
      numberOfTrips,
      netPayout,
      driverOwes,
      pendingSubmitCash,
    };
  }

  async AddAccount(
    body: AddBankDto,
    bank_token_id: string,
    user: any,
    driver_customer_id,
    file_id,
  ) {
    try {
      console.log('hgfhfgh', body.ssn_last4_number);

      await this.uploadStripeDoc(
        process.env.Url + '/' + process.env.FOLDER + '/' + body.file,
      );
      let payload1: any = {
        type: 'custom',
        country: body.country,
        email: user.email || user.temp_email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        business_type: 'individual',
        individual: {
          ssn_last_4: body.ssn_last4_number,
          address: {
            city: body?.address?.city || user?.address?.city,
            country: body?.country || user?.address?.country,
            postal_code:
              body?.address?.postal_code || user?.address?.postal_code,
            line1: body?.address?.line1 || user?.address?.line1,
            state: body?.address?.state || user?.address?.state,
          },
          email: user?.email,
          phone:
            `${body?.country_code}${body?.phone}` ||
            `${user?.country_code}${user?.phone}`,
          first_name: body.first_name || user?.name,
          last_name: body.last_name,
          dob: {
            day: moment(body?.date_of_birth || user?.date_of_birth).format(
              'DD',
            ),
            month: moment(body?.date_of_birth || user?.date_of_birth).format(
              'MM',
            ),
            year: moment(body?.date_of_birth || user?.date_of_birth).format(
              'YYYY',
            ),
          },
          verification: {
            document: {
              front: file_id || 'file_1OVDMwFfj22JfyvLVALrdvrO',
            },
          },
        },
        metadata: {
          customer_id: driver_customer_id,
        },
        business_profile: {
          url: 'https://staging.nearmerv.com',
          name: `${body?.first_name}`,
          support_email: user?.email || user?.temp_email,
          mcc: '5734',
        },
        company: {
          name: `${user.name}`,
          tax_id: '123456789',
        },
        external_account: bank_token_id,
        tos_acceptance: {
          date: Math.floor(moment().valueOf() / 1000),
          ip: '192.168.1.41',
        },
      };
      return await this.stripeService.createAccount(payload1);
    } catch (error) {
      console.log(error);
      throw error;
    }
  }

  async uploadDoc(file) {
    try {
      file = process.env.Url + '/' + process.env.FOLDER + '/' + file;
      var buffer = await axios.get(file, { responseType: 'arraybuffer' });
      return await this.stripeService.createFile({
        purpose: 'identity_document',
        file: {
          data: buffer?.data,
          name: file,
          type: 'application/octet-stream',
        },
      });
    } catch (err) {
      console.log(err);
      throw err;
    }
  }

  async transferMoney() {
    try {
      // 1️⃣ Find all drivers who have pending payouts
      const driversWithPending = await this.model.payments.find(
        { payout_to_driver: 'pending' },
        { driver_id: 1 },
      );

      const uniqueDriverIds = [
        ...new Set(driversWithPending.map((d) => d.driver_id.toString())),
      ];

      // 2️⃣ Process each driver
      for (const driverId of uniqueDriverIds) {
        const driver = await this.model.drivers.findById(driverId);
        if (!driver) continue;

        const bank = await this.model.banks.findOne({ driver_id: driverId });
        if (!bank) {
          console.log(`Driver ${driverId} does not have a bank account`);
          continue;
        }

        // 3️⃣ Calculate payout (NO date logic)
        const payout =
          await this.commonService.calculateDriverPayoutData(driverId);

        if (!payout.payments.length) continue;

        const {
          payments,
          finalReferralAmount,
          totalEarningAmount,
          numberOfTrips,
          totalBaseFare,
          totalTip,
          totalToll,
          totalCommissionAmount,
          totalCashEarning,
          netPayout,
          driverOwes,
          pendingSubmitCash,
        } = payout;

        // ---------------- DRIVER OWES MONEY ----------------
        if (driverOwes) {
          await this.model.drivers.updateOne(
            { _id: driverId },
            {
              pending_submit_cash: pendingSubmitCash,
              status: 'offline',
              pending_submit_cash_upated_at: Date.now(),
            },
          );

          this.commonService.sent_email_driver_for_pay_Commision(
            driver,
            totalEarningAmount,
            numberOfTrips,
            totalBaseFare,
            totalTip,
            totalToll,
            totalCommissionAmount,
            totalCashEarning,
            pendingSubmitCash,
          );

          if (finalReferralAmount > 0) {
            await this.model.wallet.create({
              driver_id: driverId,
              wallet_type: 'from_driver_refer',
              amount: finalReferralAmount,
              status: 'deduct',
              created_at: Date.now(),
              updated_at: Date.now(),
            });
          }

          await this.model.payments.updateMany(
            { _id: { $in: payments.map((p) => p._id) } },
            {
              payout_to_driver: 'completed',
              pending_amount_status: 'due',
              payout_initiated: Date.now(),
            },
          );

          continue;
        }

        try {
          console.log(`Transfering ${netPayout} to driver ${driverId}`);

          // ---------------- PAY DRIVER ----------------
          const transfer = await this.commonService.transferMoneyToDriver(
            netPayout,
            bank.account_id,
          );

          console.log('Transfer created ----> ', transfer);

          if (!transfer) continue;

          this.commonService.sent_payout_email(
            payments,
            driver,
            totalEarningAmount,
            numberOfTrips,
            totalBaseFare,
            totalTip,
            totalToll,
            totalCommissionAmount,
            totalCashEarning,
            netPayout,
            bank.account_number,
          );

          if (finalReferralAmount > 0) {
            await this.model.wallet.create({
              driver_id: driverId,
              wallet_type: 'from_driver_refer',
              amount: finalReferralAmount,
              status: 'deduct',
              created_at: Date.now(),
              updated_at: Date.now(),
            });
          }

          await this.model.payments.updateMany(
            { _id: { $in: payments.map((p) => p._id) } },
            {
              payout_to_driver: 'completed',
              pending_amount_status: 'no_due',
              payout_initiated: Date.now(),
            },
          );

          console.log(`Payout completed ---->`, transfer);
        } catch (error) {
          console.error('transferMoney error:', error);
          throw error;
        }
      }
    } catch (error) {
      console.error('transferMoney error:', error);
      throw error;
    }
  }

  async transferMoneyToFleet() {
    try {
      const fleetsWithPending = await this.model.payments.find(
        { payout_to_driver: 'pending' },
        { fleet_id: 1 },
      );

      const uniqueFleetIds = [
        ...new Set(fleetsWithPending.map((f) => f.fleet_id.toString())),
      ];

      for (const fleetId of uniqueFleetIds) {
        const fleet = await this.model.Fleet.findById(fleetId);
        if (!fleet) continue;

        const bank = await this.model.banks.findOne({ fleet_id: fleetId });
        if (!bank) {
          console.log(`Fleet ${fleetId} does not have a bank account`);
          continue;
        }

        // 🔥 Calculate payout using helper
        const payout = await this.calculateFleetPayoutData(fleetId);
        if (!payout.payments.length) continue;

        const {
          payments,
          finalReferralAmount,
          totalEarningAmount,
          numberOfTrips,
          totalBaseFare,
          totalTip,
          totalToll,
          totalCommissionAmount,
          totalCashEarning,
          netPayout,
          driverOwes,
          pendingSubmitCash,
        } = payout;

        // -------- FLEET OWES MONEY --------
        if (driverOwes) {
          await this.model.Fleet.updateOne(
            { _id: fleetId },
            {
              pending_submit_cash: pendingSubmitCash,
              pending_submit_cash_upated_at: Date.now(),
            },
          );

          this.commonService.sent_email_driver_for_pay_Commision(
            fleet,
            totalEarningAmount,
            numberOfTrips,
            totalBaseFare,
            totalTip,
            totalToll,
            totalCommissionAmount,
            totalCashEarning,
            pendingSubmitCash,
          );

          if (finalReferralAmount > 0) {
            await this.model.wallet.create({
              fleet_id: fleetId,
              wallet_type: 'from_driver_refer',
              amount: finalReferralAmount,
              status: 'deduct',
              created_at: Date.now(),
              updated_at: Date.now(),
            });
          }

          await this.model.payments.updateMany(
            { _id: { $in: payments.map((p) => p._id) } },
            {
              payout_to_driver: 'completed',
              pending_amount_status: 'due',
              payout_initiated: Date.now(),
            },
          );

          continue;
        }

        try {
          console.log(`Paying ${netPayout} to fleet ${fleetId}`);

          // -------- PAY FLEET --------
          const transfer = await this.commonService.transferMoneyToDriver(
            netPayout,
            bank.account_id,
          );

          console.log(`Transfer created ---->`, transfer);

          if (!transfer) continue;

          this.commonService.sent_payout_email(
            payments,
            fleet,
            totalEarningAmount,
            numberOfTrips,
            totalBaseFare,
            totalTip,
            totalToll,
            totalCommissionAmount,
            totalCashEarning,
            netPayout,
            bank.account_number,
          );

          if (finalReferralAmount > 0) {
            await this.model.wallet.create({
              fleet_id: fleetId,
              wallet_type: 'from_driver_refer',
              amount: finalReferralAmount,
              status: 'deduct',
              created_at: Date.now(),
              updated_at: Date.now(),
            });
          }

          await this.model.payments.updateMany(
            { _id: { $in: payments.map((p) => p._id) } },
            {
              payout_to_driver: 'completed',
              pending_amount_status: 'no_due',
              payout_initiated: Date.now(),
            },
          );

          console.log(`Payout completed ---->`, transfer);
        } catch (error) {
          console.log('Error in transferMoneyToFleet', error);
        }
      }
    } catch (error) {
      console.error('transferMoneyToFleet error:', error);
      throw error;
    }
  }

  async checkGatewayBalance() {
    try {
      const config = await this.model.appConfiguration.findOne();
      const payment_mode = config?.payment_mode?.toLowerCase() || 'stripe';

      let balance: any = 0;

      switch (payment_mode?.toLowerCase()) {
        case 'razorpay': {
          const balance = await this.razorpayService.getRazorpayBalance();
          return parseFloat((balance.balance / 100).toFixed(2));
        }
        case 'stripe': {
          balance = await this.stripeService.reterieveBalance();
          break;
        }
        case 'cashfree': {
          balance = await this.cashfreeService.getPayoutBalance();
          break;
        }
        default: {
          console.log('No payment mode selected');
          return 0;
        }
      }
      console.log('balance...', balance.available[0].amount);
      let amount = parseFloat((balance.available[0].amount / 100).toFixed(2));
      return amount;
    } catch (error) {
      console.error('Error retrieving balance:', error);
    }
  }

  async driverPendingPaymentUpdate(driver_id, week_start, week_end) {
    try {
      console.log('driverpendingPayment...............');

      const data = await this.model.payments.find({
        driver_id: driver_id,
        created_at: {
          $gte: week_start,
          $lte: week_end,
        },
      });
      await this.model.drivers.updateOne(
        { _id: driver_id },
        { pending_submit_cash: 0, pending_submit_cash_upated_at: null },
      );
      for (const payment_data of data) {
        console.log('driverpendingPayment...............', payment_data);
        await this.model.payments.updateOne(
          { _id: payment_data._id },
          {
            pending_amount_pay_on: Date.now(),
            pending_amount_status: 'no_due',
          },
        );
      }
      return { message: 'payment succesfully completed' };
    } catch (error) {
      throw error;
    }
  }

  async fleetPendingPaymentUpdate(fleet_id, week_start, week_end) {
    try {
      console.log('driverpendingPayment...............');

      const data = await this.model.payments.find({
        fleet_id: fleet_id,
        created_at: {
          $gte: week_start,
          $lte: week_end,
        },
      });

      await this.model.Fleet.updateOne(
        { _id: fleet_id },
        { pending_submit_cash: 0, pending_submit_cash_upated_at: null },
      );

      for (const payment_data of data) {
        console.log('fleetpendingPayment...............', payment_data);

        await this.model.payments.updateOne(
          { _id: payment_data._id },
          {
            pending_amount_pay_on: Date.now(),
            pending_amount_status: 'no_due',
          },
        );
      }
      return { message: 'payment succesfully completed' };
    } catch (error) {
      throw error;
    }
  }

  async handleRazorpayWebhook(req: Request, signature: string) {
    try {
      const config = await this.model.appConfiguration.findOne();
      const secret = config?.razorpay?.webhook || '';
      const body = JSON.stringify(req.body);

      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(body)
        .digest('hex');

      console.log('Expected Signature:', expectedSignature);
      console.log('Received Signature:', signature);

      if (expectedSignature !== signature) {
        throw new HttpException(
          { error_description: 'Invalid Signature' },
          HttpStatus.BAD_REQUEST,
        );
      }

      const event = req.body.event;

      console.log(event);

      switch (event) {
        case 'payment.captured': {
          const paymentDetails = req.body.payload.payment.entity;
          console.log("payment details: ", paymentDetails);

          if (paymentDetails?.notes?.purpose === 'booking_payment') {
            const booking = await this.model.booking.findById({
              _id: new Types.ObjectId(paymentDetails?.notes?.booking),
            });

            if (booking) {
              const customer = await this.model.customers.findOne({
                _id: booking.customer_id,
              });

              const company = await this.model.CompanyModel.findOne({
                _id: booking.company_id,
              });

              const agent = await this.model.agents.findOne({
                _id: booking.agent_id
              });

              const { isBookingScheduled, scheduledBooking } = await this.commonService.isAnyBookingScheduled(booking?.driver_id, booking?.agent_customer_id);
              if (booking.requested_by === 'agent') {
                await this.finishPaymentForAgent(
                  PaymentType?.Card,
                  booking,
                  agent,
                  customer?.preferred_language ?? 'english',
                  isBookingScheduled,
                  scheduledBooking,
                  paymentDetails?.id
                );
              } else {
                await this.commonService.finishPayment(
                  PaymentType?.Card,
                  booking,
                  company || customer,
                  customer?.preferred_language ?? 'english',
                  isBookingScheduled,
                  scheduledBooking,
                );
              }

            }

          } else if (
            paymentDetails?.notes?.purpose === "wallet_recharge"
          ) {
            if (paymentDetails?.notes?.company_id) {
              await this.add_money_to_wallet_company(
                paymentDetails?.amount / 100,
                paymentDetails?.notes?.company_id,
                paymentDetails?.currency,
                paymentDetails?.notes?.currency_convert_amount
              );
            } else {
              await this.Add_money_to_wallet(
                paymentDetails?.amount / 100,
                paymentDetails?.notes?.customer_id,
                paymentDetails?.currency,
                paymentDetails?.notes?.currency_convert_amount
              );
            }
          } else if (
            paymentDetails?.notes?.purpose === "driver_payment"
          ) {
            await this.driverPendingPaymentUpdate(
              paymentDetails?.notes?.user_id,
              paymentDetails?.notes?.week_start,
              paymentDetails?.notes?.week_end,
            );
          } else if (paymentDetails?.notes?.purpose === 'fleet_payment') {
            await this.fleetPendingPaymentUpdate(
              paymentDetails?.notes?.user_id,
              paymentDetails?.notes?.week_start,
              paymentDetails?.notes?.week_end,
            );
          } else if (paymentDetails?.notes?.type === PaymentType.Pass) {
            await this.purchasePass(
              paymentDetails?.notes?.user_id,
              paymentDetails?.notes?.passTypeId,
              Number(paymentDetails?.notes?.amount),
            );
          } else if (paymentDetails?.notes?.type === PaymentType.Subscription) {
            await this.purchaseSubscription(
              paymentDetails?.notes?.user_id,
              paymentDetails?.notes?.subscriptionId,
              Number(paymentDetails?.notes?.amount),
            );
          } else if (paymentDetails?.notes?.type === 'FleetPass') {
            await this.purchaseFleetSubscription(
              paymentDetails?.notes?.user_id,
              paymentDetails?.notes?.subscriptionId,
              Number(paymentDetails?.notes?.amount),
            );
          }
          break;
        }
        case 'refund.processed':
          console.log('Refund Processed:', req.body.payload.refund.entity);
          // booking.cancelled_by = 'agent';
          // booking.cancelled_reason = 'Booking Cancelled by Agent';
          // booking.booking_status = BookingStatus.Cancelled;
          // booking.refund_confirmed = true;
          // await booking.save();
          break;

        default:
          console.log('Unhandled event:', event);
      }

      return {
        received: true,
      };
    } catch (error) {
      console.error('Webhook Error:', error);
      throw error;
    }
  }

  async purchasePass(customerId: string, passTypeId: string, amount: number) {
    try {
      const pass = await this.model.PassType.findById(passTypeId);

      if (!pass) {
        return;
      }

      const currentTime: number = moment().utc().valueOf();

      console.log('currentTime', currentTime);

      const expiryTime = await this.getPassExpiry(pass?.category);

      console.log('expiryTime', expiryTime);

      await this.model.UserPass.create({
        customerId: customerId,
        passTypeId: passTypeId,
        amount,
        startDate: currentTime,
        endDate: expiryTime,
      });
    } catch (error) {
      throw error;
    }
  }

  async purchaseSubscription(
    customerId: string,
    subscriptionTypeId: string,
    amount: number,
  ) {
    try {
      const subscription =
        await this.model.Subscription.findById(subscriptionTypeId);

      if (!subscription) {
        return;
      }

      const currentTime: number = moment().utc().valueOf();

      console.log('currentTime', currentTime);

      let expiryTime = moment().utc().add(1, 'months').valueOf();

      if (subscription?.category === SubscriptionCategory.Daily) {
        expiryTime = moment().utc().add(1, 'days').valueOf();
      }

      console.log('expiryTime', expiryTime);

      await this.model.DriverSubscription.create({
        driverId: customerId,
        subscriptionId: subscriptionTypeId,
        amount,
        startDate: currentTime,
        endDate: expiryTime,
        limit:
          subscription?.type === SubscriptionType.Limited
            ? subscription?.limit
            : 0,
        type: subscription?.type,
        category: subscription?.category,
      });
    } catch (error) {
      throw error;
    }
  }

  async purchaseFleetSubscription(
    customerId: string,
    subscriptionTypeId: string,
    amount: number,
  ) {
    try {
      console.log('purchasing fleet subscription.');

      const subscription =
        await this.model.FleetPass.findById(subscriptionTypeId);

      console.log('subscription', subscription);

      if (!subscription) {
        return;
      }

      const currentTime: number = moment().utc().valueOf();

      console.log('currentTime', currentTime);

      let expiryTime = moment().utc().add(1, 'months').valueOf();

      if (subscription?.category === SubscriptionCategory.Daily) {
        expiryTime = moment().utc().add(1, 'days').valueOf();
      }

      console.log('expiryTime', expiryTime);

      await this.model.FleetSubscription.create({
        fleetId: customerId,
        passId: subscriptionTypeId,
        amount,
        startDate: currentTime,
        endDate: expiryTime,
        limit:
          subscription?.type === SubscriptionType.Limited
            ? subscription?.limit
            : 0,
        type: subscription?.type,
        category: subscription?.category,
      });

      console.log('fleet subscription created successfully.');
    } catch (error) {
      throw error;
    }
  }

  async getPassExpiry(passCategory: string) {
    const currentTime = moment().utc();

    switch (passCategory) {
      case 'daily':
        return currentTime.clone().add(1, 'days').valueOf();
      case 'weekly':
        return currentTime.clone().add(1, 'weeks').valueOf();
      case 'monthly':
        return currentTime.clone().add(1, 'months').valueOf();
      case 'yearly':
        return currentTime.clone().add(1, 'years').valueOf();
      default:
        return currentTime.valueOf();
    }
  }

  async handleStripeWebhook(headers, body) {
    try {
      body = JSON.stringify(body, null, 2);

      const config = await this.model.appConfiguration.findOne();

      const secret = config?.stripe?.webhook || '';
      console.log('webhook secret', secret);
      Logger.log('webhook secret', secret);
      const header = await this.stripeService.createWebhookTestHeaderString({
        payload: body,
        secret,
      });
      Logger.log('webhook header', header);
      console.log('webhook header', header);
      const event = await this.stripeService.constructEvent(
        body,
        header,
        secret,
      );
      Logger.log('webhook event', event);
      console.log('webhook event', event);
      switch (event.type) {
        case 'payment_intent.payment_failed':
          const paymentIntentPaymentFailed = event.data.object;
          if (paymentIntentPaymentFailed.status === 'requires_payment_method') {
            await this.model.booking.updateOne(
              {
                _id: new Types.ObjectId(
                  paymentIntentPaymentFailed?.metadata?.booking,
                ),
              },
              { booking_status: BookingStatus.Failed },
            );
          }
          console.log(
            paymentIntentPaymentFailed,
            '<--------paymentIntentPaymentFailed',
          );
          // Then define and call a function to handle the event payment_intent.payment_failed
          break;
        case 'payment_intent.succeeded':
          const paymentIntentSucceeded = event.data.object;
          console.log(
            paymentIntentSucceeded,
            '<--------paymentIntentSucceeded',
          );
          // Then define and call a function to handle the event payment_intent.succeeded
          if (paymentIntentSucceeded?.metadata?.type === PaymentType.Card) {
            const booking = await this.model.booking.findById({
              _id: new Types.ObjectId(
                paymentIntentSucceeded?.metadata?.booking,
              ),
            });
            console.log("booking in stripe webhook-------------", booking)

            if (booking) {
              const customer = await this.model.customers.findOne({
                _id: booking.customer_id,
              });

              const company = await this.model.CompanyModel.findOne({
                _id: booking.company_id,
              });

              const agent = await this.model.agents.findOne({
                _id: booking.agent_id
              });

              const { isBookingScheduled, scheduledBooking } = await this.commonService.isAnyBookingScheduled(booking?.driver_id, booking?.agent_customer_id);

              if (booking.requested_by === 'agent') {
                await this.finishPaymentForAgent(
                  PaymentType?.Card,
                  booking,
                  agent,
                  customer?.preferred_language ?? 'english',
                  isBookingScheduled,
                  scheduledBooking,
                );
              } else {
                await this.commonService.finishPayment(
                  PaymentType?.Card,
                  booking,
                  company || customer,
                  customer?.preferred_language ?? 'english',
                  isBookingScheduled,
                  scheduledBooking,
                );
              }

            }
          } else if (
            paymentIntentSucceeded?.metadata?.type === PaymentType.Wallet
          ) {
            paymentIntentSucceeded?.metadata?.company_id ?
              await this.add_money_to_wallet_company(
                paymentIntentSucceeded?.metadata?.amount,
                paymentIntentSucceeded?.metadata?.company_id,
                paymentIntentSucceeded?.metadata?.currency,
                paymentIntentSucceeded?.metadata?.currency_convert_amount,
              ) :
              await this.Add_money_to_wallet(
                paymentIntentSucceeded?.metadata?.amount,
                paymentIntentSucceeded?.metadata?.customer_id,
                paymentIntentSucceeded?.metadata?.currency,
                paymentIntentSucceeded?.metadata?.currency_convert_amount,
              );
          } else if (
            paymentIntentSucceeded?.metadata?.type === 'driver_payment'
          ) {
            await this.driverPendingPaymentUpdate(
              paymentIntentSucceeded?.metadata?.user_id,
              paymentIntentSucceeded?.metadata?.week_start,
              paymentIntentSucceeded?.metadata?.week_end,
            );
          } else if (
            paymentIntentSucceeded?.metadata?.type === 'fleet_payment'
          ) {
            await this.driverPendingPaymentUpdate(
              paymentIntentSucceeded?.metadata?.user_id,
              paymentIntentSucceeded?.metadata?.week_start,
              paymentIntentSucceeded?.metadata?.week_end,
            );
          } else if (
            paymentIntentSucceeded?.metadata?.type === PaymentType.Pass
          ) {
            await this.purchasePass(
              paymentIntentSucceeded?.metadata?.user_id,
              paymentIntentSucceeded?.metadata?.passTypeId,
              Number(paymentIntentSucceeded?.metadata?.amount),
            );
          } else if (
            paymentIntentSucceeded?.metadata?.type === PaymentType.Subscription
          ) {
            await this.purchaseSubscription(
              paymentIntentSucceeded?.metadata?.user_id,
              paymentIntentSucceeded?.metadata?.subscriptionId,
              Number(paymentIntentSucceeded?.metadata?.amount)
            );
          } else if (
            paymentIntentSucceeded?.metadata?.type === "FleetPass"
          ) {
            await this.purchaseFleetSubscription(
              paymentIntentSucceeded?.metadata?.user_id,
              paymentIntentSucceeded?.metadata?.subscriptionId,
              Number(paymentIntentSucceeded?.metadata?.amount),
            );
          }

          break;
        // ... handle other event types

        case 'refund.created':
          const refund = event.data.object;
          console.log(
            refund,
            '<--------refund in webhook',
          );

        default:
          console.log(`Unhandled event type ${event.type}`);
      }
      return {
        received: true,
      };
    } catch (error) {
      console.log(error);
      throw error;
    }
  }

  async webhook(req) {
    try {
      const config = await this.model.appConfiguration.findOne();
      const paymentMode = config?.payment_mode;

      switch (paymentMode?.toLowerCase()) {
        case 'stripe': {
          return await this.handleStripeWebhook(req?.headers, req?.body);
        }
        case 'razorpay': {
          console.log(req?.headers, 'headers');
          const signature = req?.headers?.['x-razorpay-signature'];
          return await this.handleRazorpayWebhook(req, signature);
        }
      }

      return {
        received: true,
      };
    } catch (error) {
      Logger.log('error in webhook', error);
      console.log('error in webhook', error);
      throw error;
    }
  }

  async webhookcashfree(req, rawBody: Buffer) {
    if (!rawBody) {
      throw new HttpException('Raw body not available', 400);
    }
    console.log('rawBody in cashfree webhook............', rawBody);

    const config = await this.model.appConfiguration.findOne();

    const paymentMode = config?.payment_mode;

    console.log('paymentMode in cashfree webhook............', paymentMode);

    switch (paymentMode?.toLowerCase()) {
      case 'cashfree': {
        const signature = req?.headers?.['x-webhook-signature'] as string;
        const ts = req.headers?.['x-webhook-timestamp'] as string;

        const webhookSecret = config?.cashfree?.secret_key;

        console.log('signature in cashfree webhook............', signature);
        console.log('ts in cashfree webhook............', ts);
        console.log(
          'webhookSecret in cashfree webhook............',
          webhookSecret,
        );
        if (!webhookSecret) {
          throw new HttpException(
            'Cashfree webhook secret not configured',
            500,
          );
        }

        const message = ts + rawBody.toString('utf8');
        const expected = crypto
          .createHmac('sha256', webhookSecret)
          .update(message)
          .digest('base64');
        // const expected = hmac.toString('base64');

        if (expected !== signature) {
          console.log('Invalid signature in cashfree webhook............');
          throw new HttpException('Invalid signature', 500);
        }

        const payload = JSON.parse(rawBody.toString('utf8'));
        console.log('payload in cashfree webhook............', payload);
        const event = payload?.type;

        console.log('event in cashfree webhook............', event);

        switch (event) {
          case 'PAYMENT_SUCCESS_WEBHOOK': {
            const paymentDetails = payload?.data;
            const notes = paymentDetails?.order?.order_tags;

            console.log('Payment Notes :  ', notes);
            console.log('Payment Captured :  ', paymentDetails);

            if (notes?.purpose === 'booking_payment') {
              const booking = await this.model.booking.findById({
                _id: new Types.ObjectId(notes?.booking),
              });

              if (booking) {
                const customer = await this.model.customers.findOne({
                  _id: booking.customer_id,
                });

                const company = await this.model.CompanyModel.findOne({
                  _id: booking.company_id,
                });

                const agent = await this.model.agents.findOne({
                  _id: booking.agent_id
                });

                const { isBookingScheduled, scheduledBooking } = await this.commonService.isAnyBookingScheduled(booking?.driver_id, booking?.agent_customer_id);
                if (booking.requested_by === 'agent') {
                  await this.finishPaymentForAgent(
                    PaymentType?.Card,
                    booking,
                    agent,
                    customer?.preferred_language ?? 'english',
                    isBookingScheduled,
                    scheduledBooking,
                    paymentDetails?.payment?.cf_payment_id
                  );
                } else {
                  await this.commonService.finishPayment(
                    PaymentType?.Card,
                    booking,
                    company || customer,
                    customer?.preferred_language ?? 'english',
                    isBookingScheduled,
                    scheduledBooking,
                  );
                }

              }
            } else if (notes?.purpose === 'wallet_recharge') {

              const amount = Number(notes.currency_convert_amount);

              if (Number.isNaN(amount)) {
                throw new Error('Invalid currency_convert_amount');
              }
              await this.Add_money_to_wallet(
                paymentDetails?.payment?.payment_amount,
                notes?.customer_id,
                paymentDetails?.order?.order_currency,
                amount,
              );
              console.log('wallet_recharge-----------', notes);
            } else if (notes?.purpose === 'driver_payment') {
              await this.driverPendingPaymentUpdate(
                notes?.user_id,
                notes?.week_start,
                notes?.week_end,
              );
              console.log('driver_payment-----------', notes);
            } else if (notes?.purpose === 'fleet_payment') {
              console.log('fleet_payment-----------', notes);
              await this.fleetPendingPaymentUpdate(
                notes?.user_id,
                notes?.week_start,
                notes?.week_end,
              );
            } else if (notes?.type === PaymentType.Pass) {
              await this.purchasePass(
                notes?.user_id,
                notes?.passTypeId,
                Number(notes?.amount),
              );
              console.log('purchasePass-----------', notes);
            } else if (notes?.type === PaymentType.Subscription) {
              await this.purchaseSubscription(
                notes?.user_id,
                notes?.subscriptionId,
                Number(notes?.amount),
              );
              console.log('purchaseSubscription-----------', notes);
            } else if (notes?.type === 'FleetPass') {
              await this.purchaseFleetSubscription(
                notes?.user_id,
                notes?.subscriptionId,
                Number(notes?.amount),
              );
              console.log('purchaseFleetSubscription-----------', notes);
            }
            break;
          }
          case 'PAYMENT_FAILED_WEBHOOK': {
            const paymentDetails = payload?.data;
            const notes = paymentDetails?.order?.order_tags;

            console.log('Payment FAILED: ', notes);

            // Update your order/booking/payment attempt status
            // Business logic based on purpose
            if (notes?.purpose === 'booking_payment') {
              await this.model.booking.findOneAndUpdate(
                { _id: notes.booking },
                {
                  order_id: paymentDetails?.order?.order_id,
                  payment_id: paymentDetails?.payment?.cf_payment_id,
                },
                { new: true },
              );
            }

            // Do NOT auto-retry. Just mark failed.
            // Frontend should offer retry (you create a NEW payment order).

            break;
          }
          case 'PAYMENT_USER_DROPPED_WEBHOOK': {
            const paymentDetails = payload?.data;
            const notes = paymentDetails?.order?.order_tags;
            console.log('Payment User Dropped:', paymentDetails);

            if (notes?.purpose === 'booking_payment') {
              await this.model.booking.findOneAndUpdate(
                { _id: notes.booking },
                {
                  order_id: paymentDetails?.order?.order_id,
                  payment_id: paymentDetails?.payment?.cf_payment_id,
                },
                { new: true },
              );
            }
            break;
          }
          case 'PAYMENT_PENDING_WEBHOOK': {
            console.log('Payment Pending:', payload?.data);
            break;
          }
          case 'REFUND_STATUS_WEBHOOK':
            const refundDetails = payload?.data?.refund
            console.log("refund in the webhook =======>", refundDetails)

            break;

          default:
            console.log('Unhandled event:', event);
        }
      }
    }
  }
}
