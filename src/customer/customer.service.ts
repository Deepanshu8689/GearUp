import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import {
  // CreateCustomerDto,
  CustomerAddressDto,
  GuestLoginDto,
  RefferalsCustomerListingDto,
  VerifyPhone,
} from './dto/create-customer.dto';
// import { UpdateCustomerDto } from './dto/update-customer.dto';
import { DbService } from 'src/db/db.service';
import { JwtService } from '@nestjs/jwt';
import { CustomerAggregation } from './customer.aggreagtion';
import { CommonService } from 'src/common/common.service';
import * as path from "path";

import * as fs from "fs";
import * as Handlebars from "handlebars";
import { WalletType } from 'src/wallet/schema/wallet.schema';
@Injectable()
export class CustomerService {
  constructor(
    private readonly model: DbService,
    private jwtService: JwtService,
    private readonly customerAggregation: CustomerAggregation,
    private readonly commonService: CommonService,
  ) { }

  async guestLogin(body: GuestLoginDto) {
    try {
      const customer = await this.model.customers.findOne({
        temp_email: body.email.toLowerCase(),
      });
      if (!customer) {
      }
      await await this.commonService.sendmail(customer?.temp_email, '', '');
    } catch (error) {
      console.log('from guest login ==>', error);
      throw error;
    }
  }

  async add_address(body: CustomerAddressDto, user_id: String) {
    try {
      let add_address;
      const address_already_exist = await this.model.customerAddress.findOne({
        customer_id: user_id,
        type: body.type,
      });
      if (address_already_exist) {
        await this.model.customerAddress.updateOne(
          { _id: address_already_exist._id },
          {
            name: body.name,
            lat: body.lat,
            long: body.long,
            country: body.country,
            state: body.state,
            city: body.city,
          },
        );
        const data = await this.model.customerAddress.findOne({
          _id: address_already_exist._id,
        });
        return { data: data };
      } else {
        add_address = await this.model.customerAddress.create({
          name: body.name,
          lat: body.lat,
          long: body.long,
          type: body.type,
          customer_id: user_id,
          country: body.country,
          state: body.state,
          city: body.city,
        });
        return { data: add_address };
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }


  async getAllRefferalAvailCustomersListing(
    dto: RefferalsCustomerListingDto
  ) {

    try {

      const {
        page = 1,
        limit = 10,
        search = ""
      } = dto;

      const skip = (Number(page || 1) - 1) * Number(limit || 10);

      const allRefferals = await this.model.wallet.aggregate([
        {
          $match: {
            $or: [
              { wallet_type: WalletType.FromDriverRefer },
              { wallet_type: WalletType.ForOwnerRefer, customer_id: { $ne: null } }
            ]
          }
        },
        {
          $lookup: {
            from: "customers",
            localField: "customer_id",
            foreignField: "_id",
            as: "customer"
          }
        },
        {
          $unwind: {
            path: "$customer",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $project: {
            _id: 1,
            name: "$customer.name",
            email: "$customer.email",
            phone: "$customer.phone",
            country_code: "$customer.country_code",
            amount: 1,
            created_at: 1
          }
        },
        {
          $sort: {
            _id: -1
          }
        },
        {
          $skip: skip
        },
        {
          $limit: Number(limit || 10)
        }
      ]);

      return {
        data: allRefferals,
        message: "Refferals fetched successfully."
      }

    } catch (error) {

      throw error;

    }

  }

  async delete_address(id) {
    try {
      const result = await this.model.customerAddress.deleteOne({ _id: id });
      if (result.deletedCount === 0) {
        return { message: 'Address not found or already deleted' };
      }
      return { message: 'Address deleted successfully' };
    } catch (error) {
      console.error('Error deleting address:', error);
      throw new Error('Failed to delete address');
    }
  }

  async get_customer_address(user_id) {
    try {
      const data = await this.model.customerAddress.find({
        customer_id: user_id,
      });
      return { data: data };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async FindAllwithStatus(body) {
    try {
      let options = await this.commonService.set_options(body.page, body.limit);
      let data_to_aggregate;
      if (body.status === 'active') {
        data_to_aggregate = [
          await this.customerAggregation.match(),
          await this.customerAggregation.booking_count_lookup(),
          await this.customerAggregation.AddField(),
          await this.customerAggregation.fillter_data(body.search),
          await this.customerAggregation.projectFields(),
          await this.customerAggregation.face_set(options),
        ];
      } else if (body.status === 'block') {
        data_to_aggregate = [
          await this.customerAggregation.BlockCustomerMatch(),
          await this.customerAggregation.booking_count_lookup(),
          await this.customerAggregation.AddField(),
          await this.customerAggregation.fillter_data(body.search),
          await this.customerAggregation.projectFields(),
          await this.customerAggregation.face_set(options),
        ];
      } else if (body.status === 'deleted') {
        data_to_aggregate = [
          await this.customerAggregation.DeletedCustomermatch(),
          await this.customerAggregation.booking_count_lookup(),
          await this.customerAggregation.AddField(),
          await this.customerAggregation.fillter_data(body.search),
          await this.customerAggregation.projectFields(),
          await this.customerAggregation.face_set(options),
        ];
      }

      const active_customers = await this.model.customers.countDocuments({
        is_active: true,
        is_block: false,
        is_deleted: false,
        is_email_verify: true,
      });

      const blocked_customers = await this.model.customers.countDocuments({
        is_block: true,
        is_deleted: false,
      });

      const deleted_customers = await this.model.customers.countDocuments({
        is_deleted: true,
      });

      const data: any = await this.model.customers.aggregate(data_to_aggregate);
      return {
        count: data[0]?.count[0]?.count,
        data: data[0]?.data,
        active_customers,
        blocked_customers,
        deleted_customers,
      };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async FindAllwithStatusCustomerBackup(body) {
    try {
      let options = await this.commonService.set_options(body.page, body.limit);
      let data_to_aggregate;
      if (body.status === 'active') {
        data_to_aggregate = [
          await this.customerAggregation.match(),
          await this.customerAggregation.booking_count_lookup(),
          await this.customerAggregation.AddField(),
          await this.customerAggregation.fillter_data(body.search),
          await this.customerAggregation.projectFields(),
          await this.customerAggregation.face_set(options),
        ];
      } else if (body.status === 'block') {
        data_to_aggregate = [
          await this.customerAggregation.BlockCustomerMatch(),
          await this.customerAggregation.booking_count_lookup(),
          await this.customerAggregation.AddField(),
          await this.customerAggregation.fillter_data(body.search),
          await this.customerAggregation.projectFields(),
          await this.customerAggregation.face_set(options),
        ];
      } else if (body.status === 'deleted') {
        data_to_aggregate = [
          await this.customerAggregation.DeletedCustomermatch(),
          await this.customerAggregation.booking_count_lookup(),
          await this.customerAggregation.AddField(),
          await this.customerAggregation.fillter_data(body.search),
          await this.customerAggregation.projectFields(),
          await this.customerAggregation.face_set(options),
        ];
      }
      const data: any =
        await this.model.CustomersBackupModel.aggregate(data_to_aggregate);
      return { count: data[0]?.count[0]?.count, data: data[0]?.data };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async customer_details(id) {
    try {
      const data = await this.model.customers.findOne({ _id: id });
      return { data: data };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async update_customer_active_deactive(body) {
    try {
      const user = await this.model.customers.findOne({ _id: body.id });
      let query = {};
      if (body.status === 'active') {
        query = { is_active: true };
      } else if (body.status === 'deactive') {
        let mail_data = {
          to: user.email,
          subject: 'Admin deactivate your account',
          text: body.reason,
        };
        await this.commonService.sendmail(
          mail_data.to,
          mail_data.subject,
          mail_data.text,
        );
        await this.model.sessions.deleteMany({ user_id: body.id });
        query = { is_active: false };
      }
      await this.model.customers.updateOne({ _id: body.id }, query);
      return { message: 'Status update successfully' };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  // async block(body) {
  // 	try {
  // 		const user = await this.model.customers.findOne({ _id: body.id })
  // 		let query = {};
  // 		if (body.status === 'block') {
  // 			if (!body.reason) {
  // 				throw new HttpException({ error_code: "PLEASE_ENTER_REASON", error_description: "please enter reaason" }, HttpStatus.BAD_REQUEST)
  // 			}
  // 			const currentDir = __dirname;
  // 			const cabAppDir = path.resolve(currentDir, "../../");
  // 			let file_path = path.join(
  // 				__dirname,
  // 				'../../dist/email-template/block.hbs'
  // 			);
  // 			console.log("file_path", file_path);
  // 			let html = fs.readFileSync(file_path, { encoding: "utf-8" });
  // 			const template = Handlebars.compile(html);
  // 			const data = {
  // 				user: user.name,
  // 				reason: body.reason
  // 			};
  // 			const htmlToSend = template(data);
  // 			let mailData = {
  // 				to: user.email,
  // 				subject: `Your Account Has Been Blocked`,
  // 				html: htmlToSend,
  // 			};
  // 			await this.commonService.sendmail(
  // 				mailData.to,
  // 				mailData.subject,
  // 				null,
  // 				mailData.html
  // 			);
  // 			await this.model.sessions.deleteMany({ user_id: body.id })
  // 			query = { is_block: true, block_reason: body.reason };
  // 		} else if (body.status === 'unblock') {
  // 			query = { is_block: false };
  // 			const currentDir = __dirname;
  // 			const cabAppDir = path.resolve(currentDir, "../../");
  // 			console.log("hello", cabAppDir);
  // 			let file_path = path.join(
  // 				__dirname,
  // 				'../../dist/email-template/unblock.hbs'
  // 			);

  // 			let html = fs.readFileSync(file_path, { encoding: "utf-8" });
  // 			const template = Handlebars.compile(html);
  // 			const data = {
  // 				user: user.name,
  // 			};
  // 			const htmlToSend = template(data);
  // 			let mailData = {
  // 				to: user.email,
  // 				subject: `Your Account Has Been Unblocked`,
  // 				html: htmlToSend,
  // 			};
  // 			await this.commonService.sendmail(
  // 				mailData.to,
  // 				mailData.subject,
  // 				null,
  // 				mailData.html
  // 			);
  // 		}
  // 		await this.model.customers.updateOne(
  // 			{ _id: body.id },
  // 			query,
  // 		);
  // 		return { message: 'Status update successfully' };
  // 	}
  // 	catch (error) {
  // 		console.error('error', error);
  // 		throw error;
  // 	}
  // }

  async block(body) {
    try {
      const user = await this.model.customers.findOne({ _id: body.id });
      let query = {};

      if (body.status === 'block') {
        if (!body.reason) {
          throw new HttpException(
            {
              error_code: 'PLEASE_ENTER_REASON',
              error_description: 'please enter reaason',
            },
            HttpStatus.BAD_REQUEST,
          );
        }

        const template = await this.model.EmailTemplateModel.findOne({
          name: 'block',
        });

        const language = this.commonService.getUserLanguage(null, user);
        const content = template[language] || template.english;

        const compiledTemplate = Handlebars.compile(content.body);
        const htmlToSend = compiledTemplate({
          user: user.name,
          reason: body.reason,
        });

        await this.commonService.sendmail(
          user.email,
          content.subject || 'Your Account Has Been Blocked',
          null,
          htmlToSend,
        );

        await this.model.sessions.deleteMany({ user_id: body.id });

        query = { is_block: true, block_reason: body.reason };
      } else if (body.status === 'unblock') {
        const template = await this.model.EmailTemplateModel.findOne({
          name: 'unblock',
        });

        const language = this.commonService.getUserLanguage(null, user);
        const content = template[language] || template.english;

        const compiledTemplate = Handlebars.compile(content.body);
        const htmlToSend = compiledTemplate({
          user: user.name,
        });

        await this.commonService.sendmail(
          user.email,
          content.subject || 'Your Account Has Been Unblocked',
          null,
          htmlToSend,
        );

        query = { is_block: false };
      }

      await this.model.customers.updateOne({ _id: body.id }, query);

      return { message: 'Status update successfully' };
    } catch (error) {
      console.error('error', error);
      throw error;
    }
  }

  async customer_bookings(id: String, page, limit) {
    let options = await this.commonService.set_options(page, limit);
    try {
      let data_to_aggregate = [
        await this.customerAggregation.customer_match(id),
        await this.customerAggregation.customer_lookup(),
        await this.customerAggregation.driver_lookup(),
        await this.customerAggregation.vehicle_lookup(),
        await this.customerAggregation.unwindVehicleData(),
        await this.customerAggregation.unwind__customerdata(),
        await this.customerAggregation.unwind_driverdata(),
        await this.customerAggregation.project(),
        await this.customerAggregation.face_set(options),
      ];
      const data = await this.model.booking.aggregate(data_to_aggregate);

      return { count: data[0]?.count[0]?.count, data: data[0]?.data };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }
}
