import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AddBankDto, editBankDto } from './dto/bank.dto';
import { DbService } from 'src/db/db.service';

import { Types } from 'mongoose';
import * as moment from 'moment';
import { PaymentService } from 'src/payment/payment.service';
import { CommonService } from 'src/common/common.service';
import { InjectStripe } from 'nestjs-stripe';
import Stripe from 'stripe';
import { RazorpayService } from 'src/common/helpers/razorpay-helper.service';




@Injectable()
export class BankService {
    constructor(
        @InjectStripe() private readonly stripe: Stripe,
        private readonly model: DbService,
        private readonly paymentService: PaymentService,
        private readonly commonService: CommonService,
        private readonly razorpayService: RazorpayService,
    ) { }


    async addBank(body: AddBankDto, user_id: string, req) {
        try {
            let update_driver;
            const language = req.headers['language'] || 'english';
            const key = 'Bank added successfully';
            const localization = await this.commonService.localization(language, key);

            // Fetch driver
            const driver = await this.model.drivers.findById({
                _id: new Types.ObjectId(user_id),
            });

            // Fetch app payment mode (e.g., from config table or env)
            const appConfig = await this.model.appConfiguration.findOne(); // adjust as per your schema
            const paymentMode = appConfig?.payment_mode || 'stripe'; // default to stripe

            switch (paymentMode.toLowerCase()) {
                case 'stripe': {
                    if (!driver.customer_id) {
                        const stripeCustomer = await this.stripe.customers.create({
                            name: driver.name,
                            email: driver.email,
                        });

                        update_driver = await this.model.drivers.findOneAndUpdate(
                            { _id: driver._id },
                            { customer_id: stripeCustomer.id },
                            { new: true },
                        );
                    }

                    const file = await this.paymentService.uploadDoc(body.file);
                    const bank = await this.paymentService.addBank(
                        body,
                        driver.name,
                        driver.preferred_currency,
                    );

                    const account = await this.paymentService.AddAccount(
                        body,
                        bank?.id,
                        driver,
                        driver?.customer_id || update_driver?.customer_id,
                        file?.id,
                    );

                    await this.model.banks.create({
                        created_at: moment().utc().valueOf(),
                        driver_id: driver?._id,
                        country_code: body.country_code,
                        phone: body.phone,
                        address: body.address,
                        country: body.country,
                        first_name: body.first_name,
                        last_name: body.last_name,
                        currency: 'usd',
                        customer: driver?.customer_id || update_driver?.customer_id,
                        account_number: body.account_number,
                        routing_number: body.routing_number,
                        ssn_number: body.ssn_last4_number,
                        date_of_birth: body.date_of_birth,
                        account_id: account?.id,
                        file: file.id,
                        file_path: body?.file,
                    });

                    break;
                }

                case 'razorpay': {
                    let accountId = driver?.rzr_contact_id;

                    if (!accountId) {
                        const contactPayload: any = {
                            name: driver.name,
                        };
                        if (driver.phone)
                            contactPayload['phone'] = driver.country_code + driver.phone;
                        if (driver.email) contactPayload['email'] = driver.email;

                        const contact = await this.razorpayService.createContact(contactPayload);
                        accountId = contact.id;

                        update_driver = await this.model.drivers.findOneAndUpdate(
                            { _id: driver._id },
                            { rzr_contact_id: accountId },
                            { new: true },
                        );
                    }

                    const fundAccountPayload = {
                        contact_id: accountId,
                        account_number: body?.account_number,
                        ifsc: body?.ifsc_code,
                        name: body?.account_holder_name,
                    };

                    const account = await this.razorpayService.createFundAccountBank(
                        fundAccountPayload,
                    );

                    await this.model.banks.create({
                        fund_account_id: account.id,
                        created_at: moment().utc().valueOf(),
                        driver_id: driver?._id,
                        account_holder_name: body.account_holder_name,
                        account_no: body.account_number,
                        ifsc_code: body.ifsc_code,
                    });

                    break;
                }

                default:
                    throw new BadRequestException('Invalid payment mode configuration');
            }

            // Mark driver bank as added
            await this.model.drivers.updateOne(
                { _id: driver?._id },
                { is_bank_added: true },
            );

            return { message: localization[language] };
        } catch (error) {
            console.error(error);
            throw error;
        }
    }


    async get_bank_detail(user_id) {
        try {
            const data = await this.model.banks.findOne({ driver_id: user_id });
            return { data: data };
        } catch (error) {
            throw error;
        }
    }


    async editBank(body: editBankDto, user_id: string, req) {
        try {
            let update_driver
            let language = req.headers['language'] || 'english';
            const key = 'Bank added successfully';
            const localization = await this.commonService.localization(language, key);
            let driver = await this.model.drivers.findById({
                _id: new Types.ObjectId(user_id),
            });
            const appConfig = await this.model.appConfiguration.findOne(); // adjust as per your schema
            const paymentMode = appConfig?.payment_mode || 'stripe'; // default to stripe
            switch (paymentMode.toLowerCase()) {
                case 'stripe': {
                    if (!driver.customer_id) {
                        const stripe_customer = await this.stripe.customers.create({
                            name: driver.name,
                            email: driver.email,
                        });

                        update_driver = await this.model.drivers.findOneAndUpdate(
                            { _id: driver._id },
                            { customer_id: stripe_customer.id },
                            { new: true },
                        );
                    }
                    let bank = await this.paymentService.addBank(
                        body,
                        driver.name,
                        driver.preferred_currency,
                    );
                    let file = await this.paymentService.uploadDoc(body.file);
                    let account = await this.paymentService.AddAccount(
                        body,
                        bank?.id,
                        driver,
                        driver?.customer_id || update_driver.customer_id,
                        file?.id,
                    );
                    await this.model.banks.updateOne(
                        { _id: body.bank_id },
                        {
                            updated_at_at: moment().utc().valueOf(),
                            driver_id: driver?._id,
                            country_code: body.country_code,
                            phone: body.phone,
                            address: body.address,
                            country: body.country,
                            first_name: body.first_name,
                            last_name: body.last_name,
                            currency: 'usd',
                            customer: driver?.customer_id || update_driver.customer_id,
                            account_number: body.account_number,
                            routing_number: body.routing_number,
                            ssn_number: body.ssn_last4_number,
                            date_of_birth: body.date_of_birth,
                            account_id: account?.id,
                            file: file.id,
                            file_path: body?.file,
                        },
                    ); break;
                }

                case 'razorpay': {
                    let accountId = driver?.rzr_contact_id
                    if (!driver.rzr_contact_id) {
                        let data = {
                            name: driver?.name
                        }
                        if (driver.phone) data['phone'] = driver?.country_code + driver?.phone;
                        if (driver.email) data['email'] = driver?.email;
                        let account = await this.razorpayService.createContact(data)
                        accountId = account.id;
                        update_driver = await this.model.drivers.findOneAndUpdate(
                            { _id: driver._id },
                            { rzr_contact_id: account.id },
                            { new: true },
                        );
                    }
                    let addbankAccount = {
                        contact_id: accountId,
                        account_number: body.account_no,
                        ifsc: body.ifsc_code,
                        name: body.account_holder_name,
                    };
                    let account = await this.razorpayService.createFundAccountBank(addbankAccount)
                    await this.model.banks.findOneAndUpdate({ _id: new Types.ObjectId(body.bank_id) },
                        {
                            fund_account_id: account.id,
                            driver_id: driver?._id,
                            account_holder_name: body.account_holder_name,
                            account_no: body.account_no,
                            ifsc_code: body.ifsc_code
                        });
                    throw new HttpException(
                        { message: localization[language] },
                        HttpStatus.OK,
                    );
                }
            }
        } catch (error) {
            throw error;
        }
    }


}
