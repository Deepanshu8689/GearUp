import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { addMoneyDto } from './dto/wallet.dto';
import { PaymentService } from 'src/payment/payment.service';
import { DbService } from 'src/db/db.service';
import { BookingService } from 'src/booking/booking.service';
import { InjectStripe } from 'nestjs-stripe';
import Stripe from 'stripe';
import { PaymentType } from 'src/payment/dto/payment.dto';
import { CommonService } from 'src/common/common.service';
import { RazorpayService } from 'src/common/helpers/razorpay-helper.service';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';

@Injectable()
export class WalletService {
    constructor(
        @InjectStripe() private readonly stripe: Stripe,
        private readonly paymentService: PaymentService,
        private readonly model: DbService,
        private readonly bookingService: BookingService,
        private readonly razorpayService: RazorpayService,
        private readonly cashfreeService: CashfreeService,
        private readonly commonService: CommonService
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

            // === Currency conversion (e.g., for INR to USD) ===
            if (currency === 'INR') {
                currency_convert_amount = await this.bookingService.convert_payment_amount(
                    currency,
                    body.amount,
                );
            }
            const appConfig = await this.model.appConfiguration.findOne(); // adjust as per your schema
            const paymentMode = appConfig?.payment_mode || 'stripe'; // default to stripe
            // === Switch on payment mode ===
            switch (paymentMode.toLowerCase()) {
                case 'stripe': {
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

                    const intent = await this.stripe.paymentIntents.create({
                        amount: body.amount * 100,
                        currency: 'usd',
                        customer: customer.customer_id || update_customer?.customer_id,
                        automatic_payment_methods: { enabled: true },
                        payment_method_options: {
                            card: {
                                setup_future_usage: 'none'
                            }
                        },
                        metadata: {
                            amount: body.amount,
                            customer_id: customer_id,
                            currency: currency,
                            currency_convert_amount: currency_convert_amount,
                            type: PaymentType.Wallet,
                            user_id: String(customer._id),
                        },
                    });

                    let ephemeralKey;
                    try {
                        ephemeralKey = await this.stripe.ephemeralKeys.create(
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
                    const order = await this.razorpayService.createOrder(body.amount, 'INR');

                    await this.model.wallet.create({
                        rzr_orderId: order.id,
                        customer_id: customer_id,
                        amount: currency_convert_amount,
                        status: 'pending',
                        created_at: Date.now(),
                    });

                    return {
                        order_id: order.id,
                        amount: order.amount,
                    };
                }
                case 'cashfree': {
                    const customerForCashfree = {
                        customer_id: String(customer_id),
                        customer_phone: '+' + customer?.country_code + customer?.phone,
                        customer_email: customer?.email,
                        customer_name: customer?.name,
                    }
                    const order = await this.cashfreeService.createOrder(body.amount, 'INR', customerForCashfree);

                    await this.model.wallet.create({
                        customer_id: customer_id,
                        amount: currency_convert_amount,
                        status: 'pending',
                        created_at: Date.now(),
                    });

                    return {
                        order_id: order.order_id,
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


}