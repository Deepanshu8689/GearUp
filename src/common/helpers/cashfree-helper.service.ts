import { BadRequestException, HttpException, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import axios, { AxiosInstance } from 'axios';
import * as crypto from 'crypto';
import { TransactionFeesPayBy } from "src/configuration/schema/app-configuration.schema";
import { DbService } from "src/db/db.service";

@Injectable()
export class CashfreeService implements OnModuleInit {
    private readonly logger = new Logger(CashfreeService.name);
    private paymentsClient: AxiosInstance;
    private payoutsClient: AxiosInstance;
    private readonly paymentsBase = 'https://sandbox.cashfree.com/pg';
    private readonly payoutsBase = 'https://sandbox.cashfree.com/payout';

    // credentials loaded from DB or env
    private paymentsAuth: { clientId: string; clientSecret: string; apiVersion?: string } | null = null;
    private payoutsAuth: { clientId: string; clientSecret: string; apiVersion?: string } | null = null;

    constructor(private readonly model: DbService) {
        // this.initializeCashfree();
    }

    async onModuleInit() {
        await this.initializeCashfree();
    }

    async initializeCashfree() {
        try {
            const config = await this.model.appConfiguration.findOne();
            // you may also fallback to process.env for CI/local
            if (config?.payment_mode?.toLowerCase() !== 'cashfree') return;
            console.log("initializeCashfree config");

            // Payments (PG) credentials
            const paymentsClientId = config?.cashfree?.app_id
            const paymentsClientSecret = config?.cashfree?.secret_key
            const apiVersionPayment = '2025-01-01';
            // const webhook = config?.cashfree?.webhook;

            // Payouts credentials
            const payoutsClientId = config?.cashfree?.payout_app_id;
            const payoutsClientSecret = config?.cashfree?.payout_secret_key;
            const apiVersionPayout = '2024-01-01';

            if (!paymentsClientId || !paymentsClientSecret || !payoutsClientId || !payoutsClientSecret || !apiVersionPayment || !apiVersionPayout) return;

            if (paymentsClientId && paymentsClientSecret) {
                this.paymentsAuth = { clientId: paymentsClientId, clientSecret: paymentsClientSecret, apiVersion: apiVersionPayment };
                this.paymentsClient = axios.create({
                    baseURL: this.paymentsBase,
                    headers: {
                        'x-client-id': paymentsClientId,
                        'x-client-secret': paymentsClientSecret,
                        'x-api-version': apiVersionPayment,
                        'Content-Type': 'application/json'
                    },
                    timeout: 15000,
                });
            }

            if (payoutsClientId && payoutsClientSecret) {
                this.payoutsAuth = { clientId: payoutsClientId, clientSecret: payoutsClientSecret, apiVersion: apiVersionPayout };
                this.payoutsClient = axios.create({
                    baseURL: this.payoutsBase,
                    headers: {
                        'x-api-version': apiVersionPayout,
                        'x-client-id': payoutsClientId,
                        'x-client-secret': payoutsClientSecret,
                        'Content-Type': 'application/json'
                    },
                    timeout: 15000,
                });
            }

            this.logger.log('Cashfree initialized (payments/payouts present: ' + (!!this.paymentsAuth) + '/' + (!!this.payoutsAuth) + ')');
        } catch (err) {
            this.logger.error('initializeCashfree error', err as any);
        }
    }

    /* ---------------------- PAYMENTS (PG) ---------------------- */

    /**
     * Create an order in Cashfree PG and return the payment_sessions_id (order_token)
     */
    async createOrder(amount: number, currency = 'INR', customer: { customer_id: string; customer_email: string; customer_phone: string; customer_name: string }, notes: any = {}) {
        if (!this.paymentsClient) throw new HttpException('Cashfree payments client not configured', 500);

        // apply transaction fees if to be paid by user
        const config = await this.model.appConfiguration.findOne();

        if (config?.transaction_fees_pay_by === TransactionFeesPayBy.User) {

            const transactionPercentage = Number(config?.cashfree?.platform_charges || 0);
            const transactionFees = Number(amount) * (transactionPercentage / 100);

            amount = Number(amount) + transactionFees;

        }

        const orderAmountInRupees = Number(amount.toFixed(2));
        const payload = {
            order_id: `order_${Date.now()}`,
            order_amount: orderAmountInRupees,
            order_currency: currency,
            customer_details: {
                customer_id: customer.customer_id.toString(),
                customer_email: customer.customer_email,
                customer_phone: customer.customer_phone,
                customer_name: customer.customer_name,
            },
            order_tags: Object.fromEntries(
                Object.entries(notes || {}).map(([key, value]) => [
                    key,
                    String(value),
                ])
            ),
            order_note: notes?.purpose
        };
        
        console.log("createOrder payload..............", payload);

        try {
            const res = await this.paymentsClient.post('/orders', payload);

            console.log("createOrder response..............", res.data);
            return res.data; // includes payment_sessions_id
        } catch (err: any) {
            this.logger.error('createOrder error', err.response?.data || err.message);
            throw new HttpException(err.response?.data || err.message, err.response?.status || 500);
        }
    }

    async fetchOrder(order_id: string) {
        if (!this.paymentsClient) {
            throw new HttpException('Cashfree payments client not configured', 500);
        }
        try {
            const res = await this.paymentsClient.get(`/orders/${order_id}`);
            return res.data;
        } catch (err: any) {
            this.logger.error('fetchOrder error', err.response?.data || err.message);
            throw new HttpException(err.response?.data || err.message, err.response?.status || 500);
        }
    }

    /**
     * Verify a Cashfree webhook / server-to-server signature.
     * Cashfree's recommended process: concatenate x-webhook-timestamp + rawBody, create HMAC-SHA256 using your client secret, then base64 encode and compare with x-webhook-signature.
     * Make sure to use the raw request body (binary/string) and not the parsed JSON object.
     */
    verifyWebhookSignature(rawBody: string | Buffer, headers: { [k: string]: string | undefined }) {
        const ts = headers['x-webhook-timestamp'] || headers['x-webhook-timestamp'.toLowerCase()];
        const signature = headers['x-webhook-signature'] || headers['x-webhook-signature'.toLowerCase()];

        if (!ts || !signature) {
            throw new BadRequestException('Missing webhook signature/timestamp');
        }

        const secret = this.paymentsAuth?.clientSecret;
        if (!secret) throw new HttpException('Cashfree payments secret not configured', 500);

        const message = Buffer.isBuffer(rawBody) ? ts + rawBody.toString('utf8') : ts + rawBody;
        const hmac = crypto.createHmac('sha256', secret).update(message).digest();
        const expected = hmac.toString('base64');

        if (expected !== signature) {
            throw new BadRequestException('Invalid webhook signature');
        }

        return true;
    }

    /* ---------------------- PAYOUTS ---------------------- */

    /**
     * Add beneficiary (bank account) to Cashfree Payouts
     */
    async addBeneficiary({
        beneId,
        name,
        email,
        phone,
        country_code,
        bank_account,
        ifsc
    }: {
        beneId: string;
        name: string;
        email?: string;
        phone?: string;
        country_code?: string;
        bank_account: string;
        ifsc: string;
    }) {
        if (!this.payoutsClient) throw new HttpException('Cashfree payouts client not configured', 500);

        const payload = {
            beneficiary_id: beneId,
            beneficiary_name: name,
            beneficiary_instrument_details: {
                bank_account_number: bank_account,
                bank_ifsc: ifsc,
            },
            beneficiary_contact_details: {
                beneficiary_email: email,
                beneficiary_phone: phone,
                beneficiary_country_code: `+${country_code}`,
            }
        };

        try {

            const res = await this.payoutsClient.post('/beneficiary', payload);
            console.log("addBeneficiary response..............", res.data);
            return res.data;
        } catch (err: any) {
            this.logger.error('addBeneficiary error', err.response?.data || err.message);
            if (err.response?.data?.code === "conflict_with_existing_beneficiary") {
                return { error: "Beneficiary already exists" };
            }
            throw new HttpException(err.response?.data || err.message, err.response?.status || 500);
        }
    }

    async editBeneficiary({
        beneId,
        name,
        email,
        phone,
        country_code,
        bank_account,
        ifsc
    }: {
        beneId: string;
        name: string;
        email?: string;
        phone?: string;
        country_code?: string;
        bank_account: string;
        ifsc: string;
    }) {
        if (!this.payoutsClient) throw new HttpException('Cashfree payouts client not configured', 500);

        const payload = {
            beneficiary_id: beneId,
            beneficiary_name: name,
            beneficiary_instrument_details: {
                bank_account_number: bank_account,
                bank_ifsc: ifsc,
            },
            beneficiary_contact_details: {
                beneficiary_email: email,
                beneficiary_phone: phone,
                beneficiary_country_code: `+${country_code}`,
            }
        };

        try {

            const deletedBeneficiary = await this.payoutsClient.delete(`/beneficiary?beneficiary_id=${beneId}`);
            console.log("deleted response..............", deletedBeneficiary.data);

            const res = await this.payoutsClient.post('/beneficiary', payload);
            console.log("addBeneficiary response..............", res.data);
            return res.data;
        } catch (err: any) {
            this.logger.error('addBeneficiary error', err.response?.data || err.message);
            if (err.response?.data?.code === "conflict_with_existing_beneficiary") {
                return { error: "Beneficiary already exists" };
            }
            throw new HttpException(err.response?.data || err.message, err.response?.status || 500);
        }
    }

    /**
     * Request a transfer to an existing beneficiary
     */
    async transferMoneyToDriver({ beneId, amount, transferId, remarks }: { beneId: string; amount: number; transferId: string; remarks?: string; }) {
        if (!this.payoutsClient) throw new HttpException('Cashfree payouts client not configured', 500);

        const payload = {
            beneficiary_details: {
                beneficiary_id: beneId
            },
            transfer_amount: Number(amount),
            transfer_id: transferId,
            transfer_remarks: remarks
        };

        try {
            const res = await this.payoutsClient.post('/transfers', payload);
            console.log("transferMoneyToDriver response..............", res.data);
            return res.data;
        } catch (err: any) {
            this.logger.error('transferMoneyToDriver error', err.response?.data || err.message);
            throw new HttpException(err.response?.data || err.message, err.response?.status || 500);
        }
    }

    async createRefund(order_id: string, amount: number, booking_id: string) {
        try {
            const payload = {
                refund_amount: amount,
                refund_id: `refund_${booking_id}`,
                refund_note: 'Refund created by agent',
                refund_speed: 'STANDARD'
            };

            console.log("createRefund payload..............", payload);
            console.log("createRefund order_id..............", order_id);
            console.log("createRefund amount..............", amount);
            const res = await this.paymentsClient.post(`/orders/${order_id}/refunds`, payload);
            console.log("createRefund response..............", res.data);
            return res.data;
        } catch (err: any) {
            this.logger.error('createRefund error', err.response?.data || err.message);
            throw new HttpException(err.response?.data || err.message, err.response?.status || 500);
        }
    }



    async getPayoutBalance() {
        if (!this.payoutsClient) throw new HttpException('Cashfree payouts client not configured', 500);
        try {
            const res = await this.payoutsClient.get('/v1/getBalance');
            console.log("getPayoutBalance response..............", res.data);
            return res.data;
        } catch (err: any) {
            this.logger.error('getPayoutBalance error', err.response?.data || err.message);
            throw new HttpException(err.response?.data || err.message, err.response?.status || 500);
        }
    }

    async generate4DigitRandomNumber() {
        return Math.floor(1000 + Math.random() * 9000);
    }
}
