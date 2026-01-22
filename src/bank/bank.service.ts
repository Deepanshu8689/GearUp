import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AddBankDto, editBankDto } from './dto/bank.dto';
import { DbService } from 'src/db/db.service';

import { Types } from 'mongoose';
import * as moment from 'moment';
import { PaymentService } from 'src/payment/payment.service';
import { CommonService } from 'src/common/common.service';
// import { InjectStripe } from 'nestjs-stripe';
import Stripe from 'stripe';
import { StripeService } from 'src/common/helpers/stripe.service';
import { RazorpayService } from 'src/common/helpers/razorpay-helper.service';
import { HttpStatusCode } from 'node_modules/axios/index.cjs';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';

@Injectable()
export class BankService {
  constructor(
    // @InjectStripe() private readonly stripe: Stripe,
    private readonly model: DbService,
    private readonly paymentService: PaymentService,
    private readonly stripeService: StripeService,
    private readonly commonService: CommonService,
    private readonly razorpayService: RazorpayService,
    private readonly cashfreeService: CashfreeService,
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

      const payload = {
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
        file_path: body?.file,
      }

      // Fetch app payment mode (e.g., from config table or env)
      const appConfig = await this.model.appConfiguration.findOne();
      const paymentMode = appConfig?.payment_mode || 'stripe';

      switch (paymentMode.toLowerCase()) {
        case 'stripe': {
          if (!driver.customer_id) {
            const stripeCustomer = await this.stripeService.createCustomer({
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
            body?.first_name?.trim() + " " + body?.last_name?.trim(),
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
            ...payload,
            account_id: account?.id,
            file: file.id,
          });

          break;
        }

        case 'razorpay': {
          let accountId = driver?.rzr_contact_id;

          if (!accountId) {
            const contactPayload: any = {
              name: body?.first_name?.trim() + " " + body?.last_name?.trim()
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
            name: body?.first_name?.trim() + " " + body?.last_name?.trim(),
          };

          try {

            const account = await this.razorpayService.createFundAccountBank(
              fundAccountPayload,
            );

            await this.model.banks.create({
              ...payload,
              ifsc_code: body?.ifsc_code,
              account_id: account?.id,
              file: body?.file,
              currency: 'inr'
            });

          } catch (error) {
            throw new BadRequestException({
              error: error?.response?.error?.description,
              message: error?.response?.error?.description
            });

          }

          break;
        }

        case 'cashfree': {
          // Add beneficiary
          let accountId = driver?.beneId;
          if (!accountId) {

            const beneId = `driver_${driver._id.toString()}`;
            accountId = beneId;

            update_driver = await this.model.drivers.findOneAndUpdate(
              { _id: driver._id },
              { beneId: accountId },
              { new: true },
            );
          }

          const beneficiaryPayload = {
            beneId: accountId,
            ifsc: body?.ifsc_code,
            name: body?.first_name?.trim() + " " + body?.last_name?.trim(),
            email: driver?.email,
            phone: driver?.phone,
            country_code: driver?.country_code,
            bank_account: body?.account_number,
          }

          try {

            const beneficiary = await this.cashfreeService.addBeneficiary(
              beneficiaryPayload
            );

            await this.model.banks.create({
              ...payload,
              ifsc_code: body?.ifsc_code,
              account_id: beneficiary?.beneficiary_id,
              file: body?.file,
              currency: 'inr'
            });

          } catch (error) {
            throw new BadRequestException({
              error: error?.response?.error?.description,
              message: error?.response?.error?.description
            });
          }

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

      return { message: localization?.[language] || 'Bank added successfully' };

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

  async editBank(body: editBankDto, req) {
    try {
      const user_id = req.payload.user_id;
      let update_driver
      let language = req.headers['language'] || 'english';
      const key = 'Bank added successfully';
      const localization = await this.commonService.localization(language, key);
      let driver = await this.model.drivers.findById({
        _id: new Types.ObjectId(user_id),
      });

      const payload = {
        updated_at_at: moment().utc().valueOf(),
        driver_id: driver?._id,
        country_code: body?.country_code,
        phone: body?.phone,
        address: body?.address,
        country: body?.country,
        first_name: body?.first_name,
        last_name: body?.last_name,
        ifsc_code: body?.ifsc_code,
        customer: driver?.customer_id || update_driver?.customer_id,
        account_number: body?.account_number,
        routing_number: body?.routing_number,
        ssn_number: body?.ssn_last4_number,
        date_of_birth: body?.date_of_birth,
        file_path: body?.file,
      }

      const appConfig = await this.model.appConfiguration.findOne();
      const paymentMode = appConfig?.payment_mode || 'stripe';
      switch (paymentMode.toLowerCase()) {
        case 'stripe': {
          if (!driver.customer_id) {
            const stripe_customer = await this.stripeService.createCustomer({
              name: body?.first_name?.trim() + " " + body?.last_name?.trim(),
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
            body?.first_name?.trim() + " " + body?.last_name?.trim(),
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
              ...payload,
              account_id: account?.id,
              file: file.id,
              currency: "usd"
            },
          ); break;
        }

        case 'razorpay': {
          let accountId = driver?.rzr_contact_id
          if (!driver.rzr_contact_id) {
            let data = {
              name: body?.first_name?.trim() + " " + body?.last_name?.trim(),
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
            account_number: body.account_number,
            ifsc: body.ifsc_code,
            name: body?.first_name?.trim() + " " + body?.last_name?.trim(),
          };

          try {

            const account = await this.razorpayService.createFundAccountBank(
              addbankAccount
            );

            await this.model.banks.updateOne(
              { driver_id: driver._id },
              {
                ...payload,
                ifsc_code: body?.ifsc_code,
                account_id: account?.id,
                file: body?.file,
                currency: 'inr'
              });

          } catch (error) {
            throw new BadRequestException({
              error: error?.response?.error?.description,
              message: error?.response?.error?.description
            });
          }
          break;
        }

        case 'cashfree': {
          // Add beneficiary
          let accountId = driver?.beneId;
          if (!accountId) {

            const beneId = `driver_${driver._id.toString()}`;
            accountId = beneId;

            update_driver = await this.model.drivers.findOneAndUpdate(
              { _id: driver._id },
              { beneId: accountId },
              { new: true },
            );
          }

          const beneficiaryPayload = {
            beneId: accountId,
            ifsc: body?.ifsc_code,
            name: body?.first_name?.trim() + " " + body?.last_name?.trim(),
            email: driver?.email,
            phone: driver?.phone,
            country_code: driver?.country_code,
            bank_account: body?.account_number,
          }

          try {

            const beneficiary = await this.cashfreeService.editBeneficiary(
              beneficiaryPayload
            )

            await this.model.banks.findOneAndUpdate(
              { _id: body.bank_id },
              {
                ...payload,
                ifsc_code: body?.ifsc_code,
                account_id: beneficiary?.beneficiary_id,
                file: body?.file,
                currency: 'inr'
              }, {
              new: true
            });


          } catch (error) {
            throw new BadRequestException({
              error: error?.response?.error?.description,
              message: error?.response?.error?.description
            });
          }

          break;
        }

        default:
          throw new BadRequestException('Invalid payment mode configuration');

      }

      return { message: 'Bank added successfully' };
    } catch (error) {
      throw error;
    }
  }

  async getDriverBankDetails(user_id: string) {
    try {
      const data = await this.model.banks.findOne({ driver_id: new Types.ObjectId(user_id) });
      return { data: data };
    } catch (error) {
      throw error;
    }
  }

  async addFleetBank(body: AddBankDto, fleet_id: string) {
    try {
      let update_fleet;

      // Fetch driver
      const fleet = await this.model.Fleet.findById({
        _id: new Types.ObjectId(fleet_id),
      });

      const payload = {
        created_at: moment().utc().valueOf(),
        fleet_id: fleet?._id,
        country_code: body.country_code,
        phone: body.phone,
        address: body.address,
        country: body.country,
        first_name: body.first_name,
        last_name: body.last_name,
        currency: 'usd',
        customer: fleet?.customer_id || update_fleet?.customer_id,
        account_number: body.account_number,
        routing_number: body.routing_number,
        ssn_number: body.ssn_last4_number,
        date_of_birth: body.date_of_birth,
        file_path: body?.file,
      }

      // Fetch app payment mode (e.g., from config table or env)
      const appConfig = await this.model.appConfiguration.findOne();
      const paymentMode = appConfig?.payment_mode || 'stripe';

      switch (paymentMode.toLowerCase()) {
        case 'stripe': {
          if (!fleet.customer_id) {
            const stripeCustomer = await this.stripeService.createCustomer({
              name: fleet.name,
              email: fleet.email,
            });

            update_fleet = await this.model.Fleet.findOneAndUpdate(
              { _id: fleet._id },
              { customer_id: stripeCustomer.id },
              { new: true },
            );
          }

          const file = await this.paymentService.uploadDoc(body.file);
          const bank = await this.paymentService.addBank(
            body,
            body?.first_name?.trim() + " " + body?.last_name?.trim(),
            "usd"
          );

          const account = await this.paymentService.AddAccount(
            body,
            bank?.id,
            fleet,
            fleet?.customer_id || update_fleet?.customer_id,
            file?.id,
          );

          await this.model.banks.create({
            ...payload,
            account_id: account?.id,
            file: file.id,
          });

          break;
        }

        case 'razorpay': {
          let accountId = fleet?.rzr_contact_id;

          if (!accountId) {
            const contactPayload: any = {
              name: body?.first_name?.trim() + " " + body?.last_name?.trim()
            };
            if (fleet.phone)
              contactPayload['phone'] = "+" + fleet.country_code + fleet.phone;
            if (fleet.email) contactPayload['email'] = fleet.email;

            const contact = await this.razorpayService.createContact(contactPayload);
            accountId = contact.id;

            update_fleet = await this.model.Fleet.findOneAndUpdate(
              { _id: fleet._id },
              { rzr_contact_id: accountId },
              { new: true },
            );
          }

          const fundAccountPayload = {
            contact_id: accountId,
            account_number: body?.account_number,
            ifsc: body?.ifsc_code,
            name: body?.first_name?.trim() + " " + body?.last_name?.trim(),
          };

          try {

            const account = await this.razorpayService.createFundAccountBank(
              fundAccountPayload,
            );

            await this.model.banks.create({
              ...payload,
              ifsc_code: body?.ifsc_code,
              account_id: account?.id,
              file: body?.file,
              currency: 'inr'
            });

          } catch (error) {
            throw new BadRequestException({
              error: error?.response?.error?.description,
              message: error?.response?.error?.description
            });

          }

          break;
        }

        case 'cashfree': {
          // Add beneficiary
          let accountId = fleet?.beneId;
          if (!accountId) {

            const beneId = `fleet_${fleet._id.toString()}`;
            accountId = beneId;

            update_fleet = await this.model.Fleet.findOneAndUpdate(
              { _id: fleet._id },
              { beneId: accountId },
              { new: true },
            );
          }

          const beneficiaryPayload = {
            beneId: accountId,
            ifsc: body?.ifsc_code,
            name: body?.first_name?.trim() + " " + body?.last_name?.trim(),
            email: fleet?.email,
            phone: fleet?.phone,
            country_code: fleet?.country_code,
            bank_account: body?.account_number,
          }

          try {

            const beneficiary = await this.cashfreeService.addBeneficiary(
              beneficiaryPayload
            );

            await this.model.banks.create({
              ...payload,
              ifsc_code: body?.ifsc_code,
              account_id: beneficiary?.beneficiary_id,
              file: body?.file,
              currency: 'inr'
            });

          } catch (error) {
            throw new BadRequestException({
              error: error?.response?.error?.description,
              message: error?.response?.error?.description
            });
          }

          break;
        }

        default:
          throw new BadRequestException('Invalid payment mode configuration');
      }

      // Mark fleet bank as added
      await this.model.Fleet.updateOne(
        { _id: fleet?._id },
        { is_bank_added: true },
      );

      return { message: 'Bank added successfully' };

    } catch (error) {

      console.error(error);
      throw error;

    }

  }

  async get_fleet_bank_detail(fleet_id: string) {
    try {
      const data = await this.model.banks.findOne({ fleet_id: fleet_id });
      return { data: data };
    } catch (error) {
      throw error;
    }
  }

  async editFleetBank(body: editBankDto, fleet_id: string) {
    try {
      let update_fleet;
      let fleet = await this.model.Fleet.findById({
        _id: new Types.ObjectId(fleet_id),
      });

      const payload = {
        updated_at_at: moment().utc().valueOf(),
        fleet_id: fleet?._id,
        country_code: body?.country_code,
        phone: body?.phone,
        address: body?.address,
        country: body?.country,
        first_name: body?.first_name,
        last_name: body?.last_name,
        ifsc_code: body?.ifsc_code,
        customer: fleet?.customer_id || update_fleet?.customer_id,
        account_number: body?.account_number,
        routing_number: body?.routing_number,
        ssn_number: body?.ssn_last4_number,
        date_of_birth: body?.date_of_birth,
        file_path: body?.file,
      }

      const appConfig = await this.model.appConfiguration.findOne();
      const paymentMode = appConfig?.payment_mode || 'stripe';
      switch (paymentMode.toLowerCase()) {
        case 'stripe': {
          if (!fleet.customer_id) {
            const stripe_customer = await this.stripeService.createCustomer({
              name: body?.first_name?.trim() + " " + body?.last_name?.trim(),
              email: fleet.email,
            });

            update_fleet = await this.model.Fleet.findOneAndUpdate(
              { _id: fleet._id },
              { customer_id: stripe_customer.id },
              { new: true },
            );
          }
          let bank = await this.paymentService.addBank(
            body,
            body?.first_name?.trim() + " " + body?.last_name?.trim(),
            "usd",
          );
          let file = await this.paymentService.uploadDoc(body.file);
          let account = await this.paymentService.AddAccount(
            body,
            bank?.id,
            fleet,
            fleet?.customer_id || update_fleet.customer_id,
            file?.id,
          );
          await this.model.banks.updateOne(
            { _id: body.bank_id },
            {
              ...payload,
              account_id: account?.id,
              file: file.id,
              currency: "usd"
            },
          ); break;
        }

        case 'razorpay': {
          let accountId = fleet?.rzr_contact_id

          if (!fleet.rzr_contact_id) {
            let data = {
              name: body?.first_name?.trim() + " " + body?.last_name?.trim(),
            }
            if (fleet.phone) data['phone'] = "+" + fleet?.country_code + fleet?.phone;
            if (fleet.email) data['email'] = fleet?.email;
            let account = await this.razorpayService.createContact(data)
            accountId = account.id;
            update_fleet = await this.model.Fleet.findOneAndUpdate(
              { _id: fleet._id },
              { rzr_contact_id: account.id },
              { new: true },
            );
          }
          let addbankAccount = {
            contact_id: accountId,
            account_number: body.account_number,
            ifsc: body.ifsc_code,
            name: body?.first_name?.trim() + " " + body?.last_name?.trim(),
          };

          try {
            const account = await this.razorpayService.createFundAccountBank(
              addbankAccount
            );

            await this.model.banks.updateOne(
              { _id: body.bank_id },
              {
                ...payload,
                ifsc_code: body?.ifsc_code,
                account_id: account?.id,
                file: body?.file,
                currency: 'usd'
              });

          } catch (error) {
            throw new BadRequestException({
              error: error?.response?.error?.description,
              message: error?.response?.error?.description
            });

          }

          break;

        }

        case 'cashfree': {
          // Add beneficiary
          let accountId = fleet?.beneId;
          if (!accountId) {

            const beneId = `fleet_${fleet._id.toString()}`;
            accountId = beneId;

            update_fleet = await this.model.Fleet.findOneAndUpdate(
              { _id: fleet._id },
              { beneId: accountId },
              { new: true },
            );
          }

          const beneficiaryPayload = {
            beneId: accountId,
            ifsc: body?.ifsc_code,
            name: body?.first_name?.trim() + " " + body?.last_name?.trim(),
            email: fleet?.email,
            phone: fleet?.phone,
            country_code: fleet?.country_code,
            bank_account: body?.account_number,
          }

          try {

            const beneficiary = await this.cashfreeService.editBeneficiary(
              beneficiaryPayload
            )

            await this.model.banks.findOneAndUpdate(
              { _id: body.bank_id },
              {
                ...payload,
                ifsc_code: body?.ifsc_code,
                account_id: beneficiary?.beneficiary_id,
                file: body?.file,
                currency: 'inr'
              }, {
              new: true
            });

          } catch (error) {
            throw new BadRequestException({
              error: error?.response?.error?.description,
              message: error?.response?.error?.description
            });
          }

          break;
        }

        default:
          throw new BadRequestException('Invalid payment mode configuration');

      }

      return { message: 'Bank added successfully' };

    } catch (error) {
      throw error;
    }
  }

  async getFleetBankDetails(user_id: string) {
    try {
      const data = await this.model.banks.findOne({ fleet_id: new Types.ObjectId(user_id) });
      return { data: data };
    } catch (error) {
      throw error;
    }
  }

  async addScanner(body: any, driver_id: string) {
    try {
      const alreadyExist = await this.model.ScannerModel.findOne({ driver_id: new Types.ObjectId(driver_id) });
      if (alreadyExist) {
        await this.model.ScannerModel.findOneAndUpdate({ driver_id: new Types.ObjectId(driver_id) }, { scanner_image: body.scanner_image }, { new: true })
        return {
          message: 'Scanner Updated successfully'
        }
      }
      const data = await this.model.ScannerModel.create(
        {
          driver_id: new Types.ObjectId(driver_id),
          scanner_image: body.scanner_image,
        }
      );
      return {
        message: 'Scanner added successfully'
      };
    } catch (error) {
      throw error;
    }
  }

  async getScanner(driver_id: string) {
    try {
      const data = await this.model.ScannerModel.findOne({ driver_id: new Types.ObjectId(driver_id) });

      return data;
    } catch (error) {
      throw error;
    }
  }


}
