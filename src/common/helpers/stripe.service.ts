import { Injectable } from "@nestjs/common";
import { GatewayTypes, TransactionFeesPayBy } from "src/configuration/schema/app-configuration.schema";
import { DbService } from "src/db/db.service";
import Stripe from "stripe";
import { CommonService } from "../common.service";

@Injectable()
export class StripeService {

    private stripe: Stripe;

    constructor(
        private readonly model: DbService
    ) {
        this.initializeStripe();
    }


    async initializeStripe() {
        try {
            const config = await this.model.appConfiguration.findOne();

            if (config?.payment_mode?.toLowerCase() !== 'stripe') return;

            const secret = config?.stripe?.secret;

            if (!secret) return;

            this.stripe = new Stripe(secret, {
                apiVersion: '2024-04-10'
            });

        } catch (error) {

            console.log(error)

        }
    }

    async createCustomer(payload: any) {
        return await this.stripe.customers.create(payload);
    }

    async attachPaymentMethod(paymentMethodId: string, customer: any) {
        return await this.stripe.paymentMethods.attach(paymentMethodId, customer);
    }

    async reterievePaymentMethod(paymentMethodId: string) {
        return await this.stripe.paymentMethods.retrieve(paymentMethodId);
    }

    async getPaymentMethodsList(payload: any) {
        return await this.stripe.paymentMethods.list(payload);
    }

    async detachPaymentMethod(paymentMethodId: string) {
        return await this.stripe.paymentMethods.detach(paymentMethodId);
    }

    async createSetupIntent(payload: any) {
        return await this.stripe.setupIntents.create(payload);
    }

    async createPaymentIntent(payload: any) {

        // apply transaction fees if to be paid by user
        const config = await this.model.appConfiguration.findOne();

        if (config?.transaction_fees_pay_by === TransactionFeesPayBy.User) {

            const transactionPercentage = Number(config?.stripe?.platform_charges || 0);
            const transactionFees = Number(payload.amount) * (transactionPercentage / 100);

            payload.amount = Number(payload.amount) + transactionFees;

        }

        return await this.stripe.paymentIntents.create(payload);

    }

    async createEphemeralKey(payload: any, version: any) {
        return await this.stripe.ephemeralKeys.create(
            payload,
            version
        );
    }

    async createToken(payload: any) {
        return await this.stripe.tokens.create(payload);
    }

    async createFile(payload: any) {
        return await this.stripe.files.create(payload);
    }

    async createAccount(payload: any) {
        return await this.stripe.accounts.create(payload);
    }

    async createTransfer(payload: any) {
        return await this.stripe.transfers.create(payload);
    }

    async reterieveBalance() {
        return await this.stripe.balance.retrieve();
    }

    async retrieveBankAccount(payload: any) {
        return await this.stripe.customers.retrieveSource(payload?.customer, payload?.bankAccountId, payload?.object);
    }

    async createWebhookTestHeaderString(payload: any) {
        return await this.stripe.webhooks.generateTestHeaderString(payload);
    }

    async createRefund(payment_intent, amount) {
        const refundAmountInCents = Math.round(amount * 100);
        console.log("amount", refundAmountInCents)
        return await this.stripe.refunds.create({
            payment_intent,
            amount: refundAmountInCents
        });
    }

    async constructEvent(body: any, header: any, secret: any) {
        return await this.stripe.webhooks.constructEvent(
            body,
            header,
            secret
        );
    }
}