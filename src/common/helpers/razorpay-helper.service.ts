import { BadRequestException, HttpException, Injectable } from "@nestjs/common";
import axios from "axios";
const Razorpay = require('razorpay');
import { DbService } from "src/db/db.service";
import * as crypto from 'crypto';
import { TransactionFeesPayBy } from "src/configuration/schema/app-configuration.schema";

@Injectable()
export class RazorpayService {

    private razorpay: any;
    private readonly baseURL = 'https://api.razorpay.com/v1';
    private auth: { username: string; password: string };

    constructor(
        private readonly model: DbService
    ) {
        this.initializeRazorpay();
    }

    async initializeRazorpay() {
        try {
            const config = await this.model.appConfiguration.findOne();

            if (config?.payment_mode?.toLowerCase() !== 'razorpay') return;

            const key = config?.razorpay?.key;
            const secret = config?.razorpay?.secret;

            if (!key || !secret) return;
            this.auth = {
                username: key,
                password: secret
            }

            this.razorpay = new Razorpay({
                key_id: config?.razorpay?.key,
                key_secret: config?.razorpay?.secret,
            });

        }
        catch (error) {
            console.log(error)
        }
    }

    async transferMoneyToDriver({
        fund_account_id,
        amount,
        reference_id,
        narration,
    }: {
        fund_account_id: string;
        amount: number;
        reference_id: string;
        narration: string;
    }) {
        const config = await this.model.appConfiguration.findOne();
        const accountNumber = config?.razorpay?.x_account;
        const payload = {
            account_number: accountNumber,
            fund_account_id,
            amount: amount,
            currency: 'INR',
            mode: 'IMPS',
            purpose: 'payout',
            queue_if_low_balance: true,
            reference_id,
            narration,
        };

        try {
            const res = await axios.post(`${this.baseURL}/payouts`, payload, { auth: this.auth });
            return res.data;
        } catch (err) {
            throw new HttpException(err.response?.data || err.message, err.response?.status || 500);
        }
    }

    async createOrder(amount: number, currency = 'INR', notes: any = {}) {

        // apply transaction fees if to be paid by user
        const config = await this.model.appConfiguration.findOne();

        if (config?.transaction_fees_pay_by === TransactionFeesPayBy.User) {

            const transactionPercentage = Number(config?.razorpay?.platform_charges || 0);
            const transactionFees = Number(amount) * (transactionPercentage / 100);

            amount = Number(amount) + transactionFees;

        }

        const options = {
            amount: Math.round(amount * 100),
            currency,
            receipt: `receipt_${Date.now()}`,
            payment_capture: 1,
            notes
        };

        return await this.razorpay.orders.create(options);
    }

    async fetchOrder(razorpay_order_id: string) {
        let rs = await axios.get(`https://api.razorpay.com/v1/orders/${razorpay_order_id}`, {
            auth: this.auth,
        });
        return rs.data;
    }

    async createContact(data: { name: string; email?: string; phone?: string }) {
        const payload = {
            name: data.name,
            email: data.email,
            contact: data.phone,
            type: 'employee',
        };

        try {
            const res = await axios.post(`${this.baseURL}/contacts`, payload, { auth: this.auth });
            return res.data;
        } catch (err) {
            throw new HttpException(err.response?.data || err.message, err.response?.status || 500);
        }
    }

    async createFundAccountBank({
        contact_id,
        account_number,
        ifsc,
        name,
    }: {
        contact_id: string;
        account_number: string;
        ifsc: string;
        name: string;
    }) {
        const payload = {
            contact_id,
            account_type: 'bank_account',
            bank_account: {
                name,
                ifsc,
                account_number
            },
        };
        try {
            const res = await axios.post(`${this.baseURL}/fund_accounts`, payload, { auth: this.auth });
            return res.data;
        } catch (err) {
            throw new HttpException(err.response?.data || err.message, err.response?.status || 500);
        }
    }

    async generate4DigitRandomNumber() {
        try {
            return Math.floor(1000 + Math.random() * 9000);
        } catch (error) {
            throw error;
        }
    }


    async getRazorpayBalance() {
        return await this.razorpay.balance.fetch();
    }

    async verifyPayment(razorpay_order_id: string, razorpay_payment_id: string, razorpay_signature: string) {

        const secret = process.env.RAZORPAY_KEY_SECRET;

        const body = `${razorpay_order_id}|${razorpay_payment_id}`;
        const expectedSignature = crypto
            .createHmac('sha256', secret)
            .update(body)
            .digest('hex');

        if (expectedSignature !== razorpay_signature) {
            throw new BadRequestException('Payment verification failed');
        }

        return body;

    }

    async createRefund(payment_id: string, amount: number) {
        try {
            console.log("payment id: ", payment_id)
            const payment = await this.razorpay.payments.fetch(payment_id);

            console.log("payment: ", payment);

            const payload = {
                amount: Math.round(amount) * 100,
                speed: 'optimum',
            }
            const res = await axios.post(`${this.baseURL}/payments/${payment_id}/refund`, payload, { auth: this.auth });
            return res.data;
        } catch (err) {
            throw new HttpException(err.response?.data || err.message, err.response?.status || 500);
        }
    }


}