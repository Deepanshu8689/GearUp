import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { addMoneyDto } from './dto/wallet.dto';
// import { PaymentService } from 'src/payment/payment.service';
import { DbService } from 'src/db/db.service';
import { BookingService } from 'src/booking/booking.service';
// import { InjectStripe } from 'nestjs-stripe';
// import Stripe from 'stripe';
import { PaymentType } from 'src/payment/dto/payment.dto';
import { CommonService } from 'src/common/common.service';
import { StripeService } from 'src/common/helpers/stripe.service';
import { RazorpayService } from 'src/common/helpers/razorpay-helper.service';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';

@Injectable()
export class WalletService {
  constructor(
    // @InjectStripe() private readonly stripe: Stripe,
    private readonly commonService: CommonService,
    private readonly stripeService: StripeService,
    private readonly model: DbService,
    private readonly bookingService: BookingService,
    private readonly razorpayService: RazorpayService,
    private readonly cashfreeService: CashfreeService,
  ) { }

  async create(body: addMoneyDto, customer_id: string) {

    try {

      let update_customer;
      let currency_convert_amount: number;

      const customer = await this.model.customers.findOne({ _id: customer_id });
      const currency = customer.preferred_currency;

      // === Currency minimum amount validation ===
      if (currency === 'INR' && body.amount < 43) {
        throw new HttpException(
          {
            error_code: 'The minimum amount required is ₹43',
            error_description: 'The minimum amount required is ₹43.',
          },
          HttpStatus.BAD_REQUEST,
        );
      } else if (currency === 'USD' && body.amount < 0.5) {
        throw new HttpException(
          {
            error_code: 'The minimum amount required is $0.50',
            error_description: 'The minimum amount required is $0.50.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      if (currency === 'INR') {
        currency_convert_amount = await this.bookingService.convert_payment_amount(
          currency,
          body.amount,
        );
      }
      const appConfig = await this.model.appConfiguration.findOne();
      const paymentMode = appConfig?.payment_mode || 'stripe';
      // === Switch on payment mode ===
      switch (paymentMode.toLowerCase()) {
        case 'stripe': {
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

          const intent = await this.stripeService.createPaymentIntent({
            amount: body.amount * 100,
            currency: 'usd',
            customer: customer.customer_id || update_customer?.customer_id,
            payment_method_options: {
              card: {
                setup_future_usage: 'none'
              }
            },
            automatic_payment_methods: { enabled: true },
            metadata: {
              amount: body.amount,
              customer_id: customer_id,
              currency: currency,
              currency_convert_amount: currency_convert_amount || body?.amount,
              type: PaymentType.Wallet,
              user_id: String(customer._id),
            },
          });
          let ephemeralKey;
          try {
            ephemeralKey = await this.stripeService.createEphemeralKey(
              { customer: customer?.customer_id || update_customer.customer_id },
              { apiVersion: "2025-02-24.acacia" }
            );
          } catch (error) {
            console.error(error, '<---empheralkey');
          }
          return {
            client_secret: intent.client_secret,
            amount: Math.round(body.amount),
            ephemeralKey: ephemeralKey?.secret ?? "",
            customer: customer?.customer_id || update_customer.customer_id
          };
        }

        case 'razorpay': {
          const notes = {
            customer_id: customer_id,
            currency_convert_amount: currency_convert_amount || body?.amount,
            purpose: "wallet_recharge"
          }

          const order = await this.razorpayService.createOrder(body.amount, 'INR', notes);

          return {
            order_id: order.id,
            amount: order.amount,
          };

        }
        case 'cashfree': {
          const notes = {
            customer_id: customer_id,
            currency_convert_amount: currency_convert_amount || body?.amount,
            purpose: "wallet_recharge"
          }

          const customerForCashfree = {
            customer_id: String(customer._id),
            customer_email: customer.email,
            customer_phone: customer.phone,
            customer_name: customer.name,
          }

          const order = await this.cashfreeService.createOrder(body.amount, 'INR', customerForCashfree, notes);

          return {
            order_id: order.id,
            cf_order_id: order?.cf_order_id,
            payment_sessions_id: order?.payment_session_id,
            amount: order.amount,
          };

        }

        default:

          throw new HttpException(
            {
              error_code: 'INVALID_PAYMENT_MODE',
              error_description: `Unsupported payment mode: ${paymentMode}`,
            },
            HttpStatus.BAD_REQUEST,
          );

      }

    } catch (error) {
      throw error;

    }
  }

  async corporateAddMoneyToWallet(body: addMoneyDto, customer_id: string) {
    try {

      let update_customer;
      let currency_convert_amount: number;

      const customer = await this.model.CompanyModel.findOne({ _id: customer_id });
      const currency = customer.preferred_currency;

      // === Currency minimum amount validation ===
      if (currency === 'INR' && body.amount < 43) {
        throw new HttpException(
          {
            error_code: 'The minimum amount required is ₹43',
            error_description: 'The minimum amount required is ₹43.',
          },
          HttpStatus.BAD_REQUEST,
        );
      } else if (currency === 'USD' && body.amount < 0.5) {
        throw new HttpException(
          {
            error_code: 'The minimum amount required is $0.50',
            error_description: 'The minimum amount required is $0.50.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      if (currency === 'INR') {
        currency_convert_amount = await this.bookingService.convert_payment_amount(
          currency,
          body.amount,
        );
      }
      const appConfig = await this.model.appConfiguration.findOne();
      const paymentMode = appConfig?.payment_mode || 'stripe';
      // === Switch on payment mode ===
      switch (paymentMode.toLowerCase()) {
        case 'stripe': {
          if (!customer.customer_id) {

            const stripe_customer = await this.stripeService.createCustomer({
              name: customer.name,
              email: customer.email,
            });

            update_customer = await this.model.CompanyModel.findOneAndUpdate(
              { _id: customer._id },
              { customer_id: stripe_customer.id },
              { new: true },
            );

          }

          const intent = await this.stripeService.createPaymentIntent({
            amount: body.amount * 100,
            currency: 'usd',
            customer: customer.customer_id || update_customer?.customer_id,
            payment_method_options: {
              card: {
                setup_future_usage: 'none'
              }
            },
            automatic_payment_methods: { enabled: true },
            metadata: {
              amount: body.amount,
              customer_id: customer_id,
              currency: currency,
              currency_convert_amount: currency_convert_amount || body?.amount,
              type: PaymentType.Wallet,
              user_id: String(customer._id),
              company_id: customer_id,
            },
          });
          let ephemeralKey;
          try {
            ephemeralKey = await this.stripeService.createEphemeralKey(
              { customer: customer?.customer_id || update_customer.customer_id },
              { apiVersion: "2025-02-24.acacia" }
            );
          } catch (error) {
            console.error(error, '<---empheralkey');
          }
          return {
            client_secret: intent.client_secret,
            amount: Math.round(body.amount),
            ephemeralKey: ephemeralKey?.secret ?? "",
            customer: customer?.customer_id || update_customer.customer_id
          };
        }

        case 'razorpay': {
          const notes = {
            customer_id: customer_id,
            currency_convert_amount: currency_convert_amount || body?.amount,
            purpose: "wallet_recharge",
            company_id: customer_id
          }

          const order = await this.razorpayService.createOrder(body.amount, 'INR', notes);

          return {
            order_id: order.id,
            amount: order.amount,
          };

        }
        case 'cashfree': {
          const notes = {
            customer_id: customer_id,
            currency_convert_amount: currency_convert_amount || body?.amount,
            purpose: "wallet_recharge"
          }

          const customerForCashfree = {
            customer_id: String(customer._id),
            customer_email: customer.email,
            customer_phone: customer.phone,
            customer_name: customer.name,
          }

          const order = await this.cashfreeService.createOrder(body.amount, 'INR', customerForCashfree, notes);

          return {
            order_id: order.id,
            cf_order_id: order?.cf_order_id,
            payment_sessions_id: order?.payment_session_id,
            amount: order.amount,
          };

        }

        default:

          throw new HttpException(
            {
              error_code: 'INVALID_PAYMENT_MODE',
              error_description: `Unsupported payment mode: ${paymentMode}`,
            },
            HttpStatus.BAD_REQUEST,
          );

      }

    } catch (error) {
      throw error;

    }
  }

  async findReferAll(payload, page, limit) {

    var data;
    if (payload?.scope === "driver") {

      data = await this.model.wallet
        .find({ driver_id: payload?.user_id })
        .sort({ _id: -1 });

    } else {

      data = await this.model.wallet
        .find({ customer_id: payload?.user_id })
        .sort({ _id: -1 });

    }

    return { count: data.length, data: data };
  }

  async findAll(customer_id, page, limit) {
    try {
      const customer = await this.model.customers.findOne({ _id: customer_id }).populate('referral_id');
      const skip = (page - 1) * limit;
      const data: any = await this.model.wallet
        .find({ customer_id: customer_id })
        .populate([{ path: 'booking_id' }])
        .sort({ _id: -1 })
        .skip(skip)
        .limit(limit);

      const convertedDataPromises = data.map(async (entry) => {
        const response = await this.bookingService.convert_wallet_amount(
          customer.preferred_currency,
          entry.amount,
        );
        const roundedAmount = Math.round(response * 100) / 100;
        return {
          ...entry._doc,
          amount: roundedAmount,
        };
      });

      const convertedData = await Promise.all(convertedDataPromises);

      const data_count = await this.model.wallet.countDocuments({
        customer_id: customer_id,
      });

      return { count: data_count, data: convertedData };
    } catch (error) {
      throw error;
    }
  }

  async findAllCorporateTxn(company_id: any, page: number, limit: number) {
    try {
      const customer = await this.model.CompanyModel.findOne({ _id: company_id });
      const skip = (page - 1) * limit;
      const data: any = await this.model.wallet
        .find({ company_id: company_id })
        .populate([{ path: 'booking_id' }])
        .sort({ _id: -1 })
        .skip(skip)
        .limit(limit);

      const convertedDataPromises = data.map(async (entry) => {
        const response = await this.bookingService.convert_wallet_amount(
          customer.preferred_currency,
          entry.amount,
        );
        const roundedAmount = Math.round(response * 100) / 100;
        return {
          ...entry._doc,
          amount: roundedAmount,
        };
      });

      const convertedData = await Promise.all(convertedDataPromises);

      const data_count = await this.model.wallet.countDocuments({
        company_id: company_id,
      });

      return { count: data_count, data: convertedData };
    } catch (error) {
      throw error;
    }
  }

}
