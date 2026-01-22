import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { CreateAuthDto } from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';
import { DbService } from 'src/db/db.service';
import {
  CreateCustomerDtoNew,
  editProfileDto,
  editProfileReferCodeDto,
  SocialLoginDto,
  VerifyPhone,
} from 'src/customer/dto/create-customer.dto';
import { JwtService } from '@nestjs/jwt';
import { jwtConstants } from 'src/constants';
import { throwError } from 'rxjs';
import { CommonService } from 'src/common/common.service';
import { InjectStripe } from 'nestjs-stripe';
import Stripe from 'stripe';
import * as AWS from 'aws-sdk';
import * as path from 'path';
import * as mime from 'mime-types';
import * as mongosse from 'mongoose';
import * as fs from 'fs';
import * as Handlebars from 'handlebars';
import { BookingService } from 'src/booking/booking.service';
import { StripeService } from 'src/common/helpers/stripe.service';
import {
  PayoutType,
  ServiceTypeForDrivers,
} from 'src/configuration/schema/app-configuration.schema';
import { Types } from 'mongoose';

const moment = require('moment');
@Injectable()
export class AuthService {
  // private stripe : Stripe ;
  private s3: AWS.S3;
  private configuration;
  constructor(
    // @InjectStripe() private readonly stripe: Stripe,
    private readonly model: DbService,
    private readonly jwtService: JwtService,
    private readonly commonService: CommonService,
    private readonly bookingService: BookingService,
    private readonly stripeService: StripeService,
  ) {
    this.configuration = this.model.appConfiguration.findOne();
  }

  // async initialiseStripe() {
  //   try {
  //     const config = await this.model.appConfiguration.findOne().lean();
  //     if(config?.payment_mode === "STRIPE"){
  //       this.stripe = new Stripe(config?.stripe?.secret, {
  //         apiVersion: '2024-04-10',
  //       });
  //     }
  //   } catch (error) {
  //     console.log("error in intialise stripe", error);
  //   }
  // }

  async becomeDriver(body, req) {
    try {
      const data = await this.model.drivers.findOne({
        phone: body.phone,
      });

      const data_email = await this.model.drivers.findOne({
        $or: [{ email: body.email }, { temp_email: body.email }],
      });

      if (data) {
        throw new HttpException(
          {
            error_code:
              'Phone number already exists. Please enter another number.',
            error_description:
              'Phone number already exists. Please enter another number.',
          },
          HttpStatus.BAD_REQUEST,
        );
      } else if (data_email) {
        throw new HttpException(
          {
            error_code: 'Email already exists. Please enter another email.',
            error_description:
              'Email already exists. Please enter another email.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      let phone_otp = '1234';
      // let phone_otp = String(this.generateOtp());
      let email_otp = '1234';
      // let email_otp = String(this.generateOtp());


      // const send_otp = await this.commonService.sendOtpSMS(
      //   phone_otp,
      //   body.country_code,
      //   body.phone,
      // );

      let payload = {
        country_code: body.country_code,
        phone: body.phone,
        email: body.email,
        name: body.name,
        licence_front_image: body.licence_front_image,
        licence_back_image: body.licence_back_image,
        licence_expiry_date: body.licence_expiry_date,
        aadhaar_front_image: body.aadhaar_front_image,
        aadhaar_back_image: body.aadhaar_back_image,
        pan_front_image: body.pan_front_image,
        pan_back_image: body.pan_back_image,
        phone_otp: phone_otp,
        email_otp: email_otp,
        email_otp_at: moment().valueOf(),
        phone_otp_at: Date.now(),
        scope: 'driver',
        set_up_profile: true,
        image: body?.image,
      };

      this.commonService.sent_email_verify_mail(
        payload,
        email_otp,
        body,
        {
          scope: 'driver',
        },
        req,
      );

      const access_token = await this.jwtService.signAsync(payload);

      return { token: access_token };
    } catch (error) {
      throw error;
    }
  }

  async continue_with_phone_old(createCustomerDto: CreateCustomerDtoNew, req) {
    try {
      let language = req.headers['language'] || 'english';

      let phone_otp = '1234';
      // let phone_otp = String(this.generateOtp());
      let payload;

      // const sendOtp = await this.commonService.sendOtpSMS(
      //   phone_otp,
      //   createCustomerDto.country_code,
      //   createCustomerDto.phone,
      // );

      if (createCustomerDto.type === 'customer') {
        const data = await this.find_customer_with_phone(
          createCustomerDto.phone,
        );
        // const checkPhoneExistInDriver = await this.model.drivers.findOne({
        //   phone: createCustomerDto.phone,
        //   is_deleted: false,
        // });
        // if (checkPhoneExistInDriver) {
        //   throw new HttpException(
        //     {
        //       error_code:
        //         'Phone number already exists. Please enter another number.',
        //       error_description:
        //         'Phone number already exists. Please enter another number.',
        //     },
        //     HttpStatus.BAD_REQUEST,
        //   );
        // }
        if (data && data.is_block) {
          throw new HttpException(
            {
              error_code: 'BLOCKED',
              error_description: data.block_reason,
            },
            HttpStatus.BAD_REQUEST,
          );
        }
        payload = {
          country_code: createCustomerDto.country_code,
          phone: createCustomerDto.phone,
          phone_otp: phone_otp,
          phone_otp_at: Date.now(),
          scope: 'customer',
          language: language,
          timezone: createCustomerDto.timeZone,
        };
      } else if (createCustomerDto.type === 'driver') {
        const data = await this.model.drivers
          .findOne({
            phone: createCustomerDto.phone,
            is_deleted: false,
          })
          .populate('referral_id');

        // const checkPhoneExistInCustomer = await this.model.customers.findOne({
        //   phone: createCustomerDto.phone,
        //   is_deleted: false,
        // });
        // if (checkPhoneExistInCustomer) {
        //   throw new HttpException(
        //     {
        //       error_code:
        //         'Phone number already exists. Please enter another number.',
        //       error_description:
        //         'Phone number already exists. Please enter another number.',
        //     },
        //     HttpStatus.BAD_REQUEST,
        //   );
        // }

        if (data && data.is_block) {
          throw new HttpException(
            {
              error_code: 'BLOCKED',
              error_description: data.block_reason,
            },
            HttpStatus.BAD_REQUEST,
          );
        }
        payload = {
          country_code: createCustomerDto.country_code,
          phone: createCustomerDto.phone,
          phone_otp: phone_otp,
          phone_otp_at: Date.now(),
          scope: 'driver',
          language: language,
          timezone: createCustomerDto.timeZone,
        };
      } else {
        let key = 'Invalid type';
        const localization = await this.commonService.localization(
          language,
          key,
        );
        throw new HttpException(
          {
            error_code: localization[language],
            error_description: localization[language],
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      const access_token = await this.jwtService.signAsync(payload);
      return { token: access_token };
    } catch (error) {
      throw error;
    }
  }

  async continue_with_phone(createCustomerDto: CreateCustomerDtoNew, req) {
    try {
      const language = req.headers['language'] || 'english';
      const phone_otp = '1234';
      // let phone_otp = String(this.generateOtp());

      const { phone, country_code, type, timeZone } = createCustomerDto;
      // await this.commonService.sendOtpSMS(
      //   phone_otp,
      //   country_code,
      //   phone,
      // );


      // ----------- Validate "type" -----------
      const validTypes = ['customer', 'driver', 'company', 'agent'];
      if (!validTypes.includes(type)) {
        const key = 'Invalid type';
        const localization = await this.commonService.localization(
          language,
          key,
        );

        throw new HttpException(
          {
            error_code: localization[language],
            error_description: localization[language],
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      // ----------- DB lookup logic based on type -----------
      let data: any = null;

      if (type === 'customer') {
        data = await this.find_customer_with_phone(phone);
      } else if (type === 'driver') {
        data = await this.model.drivers
          .findOne({ phone, is_deleted: false })
          .populate('referral_id');
      } else if (type === 'company') {
        data = await this.model.CompanyModel.findOne({
          phone,
          is_deleted: false,
        }).populate('company_id');
      } else if (type === 'agent') {
        data = await this.model.agents.findOne({ phone, is_deleted: false });
      }

      // ----------- Block check -----------
      if (data?.is_block) {
        throw new HttpException(
          {
            error_code: 'BLOCKED',
            error_description: data.block_reason,
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      // ----------- Prepare payload -----------
      const payload = {
        country_code,
        phone,
        phone_otp,
        phone_otp_at: Date.now(),
        scope: type,
        language,
        timezone: timeZone,
      };

      // ----------- Sign & return JWT -----------
      const access_token = await this.jwtService.signAsync(payload);
      return { token: access_token };
    } catch (error) {
      throw error;
    }
  }

  async verify_phone(verifyphoneDto: VerifyPhone, req) {
    try {
      const authHeader = req.headers['authorization'];
      let language = req.headers['language'] || 'english';

      const token = authHeader.replace(/^Bearer\s/, '');
      let token_payload = await this.decode_JwtToken(token);
      if (token_payload.scope === 'customer') {
        const customer_exist = await this.model.customers
          .findOne({ phone: token_payload.phone, is_deleted: false })
          .populate([{ path: 'current_booking' }]);
        let customer_with_temp = null;
        !customer_exist
          ? (customer_with_temp = await this.model.customers.findOne({
            temp_phone: token_payload.phone,
            is_deleted: false,
          }))
          : null;
        const otpSentAt = new Date(token_payload.phone_otp_at);
        const otpSentAdd5Minutes = otpSentAt.getTime() + 5 * 60 * 1000;
        const currentTimestamp = Date.now();
        if (verifyphoneDto.otp === token_payload.phone_otp) {
          if (currentTimestamp >= otpSentAdd5Minutes) {
            throw new HttpException(
              {
                error_code: 'OTP has expired',
                error_description: 'OTP has expired',
              },
              HttpStatus.BAD_REQUEST,
            );
          }
          if (customer_exist || customer_with_temp) {
            let updateDispatcherCust;
            customer_with_temp
              ? (updateDispatcherCust =
                await this.model.customers.findOneAndUpdate(
                  { _id: customer_with_temp._id },
                  {
                    phone: customer_with_temp.temp_phone,
                    temp_phone: null,
                    is_phone_verify: true,
                  },
                  { new: true },
                ))
              : null;
            return await this.customer_login(
              customer_exist || updateDispatcherCust,
              verifyphoneDto.fcm_token,
              language,
              verifyphoneDto.device_type,
              token_payload.timezone,
            );
          } else {
            return await this.customer_signup(verifyphoneDto, token_payload);
          }
        } else {
          let key = 'Invalid otp';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          throw new HttpException(
            {
              error_code: localization[language],
              error_description: localization[language],
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      } else if (token_payload.scope === 'driver') {
        const driver_exist: any = await this.model.drivers
          .findOne({ phone: token_payload.phone, is_deleted: false })
          .populate({
            path: 'current_booking',
            populate: [{ path: 'company_id' }, { path: 'company_client_id' }],
          })
          .lean();

        const otpSentAt = new Date(token_payload.phone_otp_at);
        const otpSentAdd5Minutes = otpSentAt.getTime() + 5 * 60 * 1000;
        const currentTimestamp = Date.now();
        if (verifyphoneDto.otp === token_payload.phone_otp) {
          if (currentTimestamp >= otpSentAdd5Minutes) {
            throw new HttpException(
              {
                error_code: 'OTP has expired',
                error_description: 'OTP has expired',
              },
              HttpStatus.BAD_REQUEST,
            );
          }
          if (driver_exist) {
            return await this.driver_login(
              driver_exist,
              verifyphoneDto.fcm_token,
              language,
              verifyphoneDto.device_type,
              token_payload.timezone,
            );
          } else {
            return await this.driver_signup(verifyphoneDto, token_payload);
          }
        } else {
          let key = 'Invalid otp';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          throw new HttpException(
            {
              error_code: localization[language],
              error_description: localization[language],
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      } else if (token_payload.scope === 'company') {
        const company_exist = await this.model.CompanyModel.findOne({
          phone: token_payload.phone,
          is_deleted: false,
        });

        const otpSentAt = new Date(token_payload.phone_otp_at);
        // const otpSentAdd5Minutes = otpSentAt.getTime() + 5 * 60 * 1000;
        const otpSentAdd5Minutes = otpSentAt.getTime() + 50 * 60 * 1000; // 50 mins
        const currentTimestamp = Date.now();
        if (verifyphoneDto.otp === token_payload.phone_otp) {
          if (currentTimestamp >= otpSentAdd5Minutes) {
            throw new HttpException(
              {
                error_code: 'OTP has expired',
                error_description: 'OTP has expired',
              },
              HttpStatus.BAD_REQUEST,
            );
          }
          if (company_exist) {
            const wallet = await this.model.wallet.findOneAndUpdate(
              { company_id: company_exist._id },
              { $setOnInsert: { amount: 0, company: company_exist._id } },
              { upsert: true, new: true },
            );

            return await this.company_login(
              company_exist,
              verifyphoneDto.fcm_token,
              language,
              verifyphoneDto.device_type,
              token_payload.timezone,
            );
          } else {
            return await this.company_signup(verifyphoneDto, token_payload);
          }
        } else {
          let key = 'Invalid otp';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          throw new HttpException(
            {
              error_code: localization[language],
              error_description: localization[language],
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      } else if (token_payload.scope === 'agent') {
        const agent_exist = await this.model.agents.findOne({
          phone: token_payload.phone,
          is_deleted: false,
        });
        let agent_with_temp = null;
        console.log('agent_exist', agent_exist);
        !agent_exist
          ? (agent_with_temp = await this.model.agents.findOne({
            temp_phone: token_payload.phone,
            is_deleted: false,
          }))
          : null;
        const otpSentAt = new Date(token_payload.phone_otp_at);
        const otpSentAdd5Minutes = otpSentAt.getTime() + 5 * 60 * 1000;
        const currentTimestamp = Date.now();
        if (verifyphoneDto.otp === token_payload.phone_otp) {
          if (currentTimestamp >= otpSentAdd5Minutes) {
            throw new HttpException(
              {
                error_code: 'OTP has expired',
                error_description: 'OTP has expired',
              },
              HttpStatus.BAD_REQUEST,
            );
          }
          if (agent_exist || agent_with_temp) {
            let updateAgent;
            agent_with_temp
              ? (updateAgent = await this.model.agents.findOneAndUpdate(
                { _id: agent_with_temp._id },
                {
                  phone: agent_with_temp.temp_phone,
                  temp_phone: null,
                  is_phone_verify: true,
                },
                { new: true },
              ))
              : null;

            return await this.agent_login(
              agent_exist || updateAgent,
              verifyphoneDto.fcm_token,
              language,
              verifyphoneDto.device_type,
              token_payload.timezone,
            );
          } else {
            return await this.agent_signup(verifyphoneDto, token_payload);
          }
        } else {
          let key = 'Invalid otp';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          throw new HttpException(
            {
              error_code: localization[language],
              error_description: localization[language],
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async generateRefCode(name: string) {
    try {
      const digits = Math.floor(1000 + Math.random() * 900000); // 6-digit number
      let fetchInitialOfLastName = await this.getInitials(name);
      return `${name?.toUpperCase()}${fetchInitialOfLastName?.toUpperCase()}${digits}`;
    } catch (error) {
      throw error;
    }
  }

  getInitials(input: string): string {
    return input
      ?.trim()
      ?.split(/\s+/)
      ?.map((word) => word[0]?.toUpperCase())
      ?.join('');
  }

  async checkToken(token) {
    const user = await this.model.sessions.findOne({ token: token });
    return user;
  }

  getFirstNameFromEmail(email: string): string {
    const localPart = email?.split('@')[0]; // before @
    const first = localPart?.split(/[._]/)[0]; // before . or _
    return first?.charAt(0)?.toUpperCase() + first?.slice(1).toLowerCase();
  }

  async editReferCode(payload, req) {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    const customerData = await this.model.customers.find({
      email: { $ne: null },
      $or: [
        { referral_code: { $eq: null } },
        { referral_code: { $exists: false } },
      ],
    });
    for (const res of customerData) {
      let name = res?.name;
      // let last_name = res?.last_name;
      if (!res.name) {
        let fetchFirstNameFromEmail = await this.getFirstNameFromEmail(
          res?.email,
        );
        name = fetchFirstNameFromEmail;
        // last_name = fetchFirstNameFromEmail
      }
      const dynamicRefreralCode = await this.generateRefCode(name);
      let fetchRefId = await this.model.Refrals.findOne({
        type: 'CUSTOMER',
        is_active: true,
      });
      await this.model.customers.updateOne(
        { _id: res?._id },
        {
          referral_code: dynamicRefreralCode,
          referral_id: fetchRefId ? fetchRefId?._id : null,
        },
      );
      // await sleep(500); // 500ms delay
    }
    const driverData = await this.model.drivers.find({
      email: { $ne: null },
      $or: [
        { referral_code: { $eq: null } },
        { referral_code: { $exists: false } },
      ],
    });
    for (const res of driverData) {
      let name = res.name;
      // let last_name = res.last_name;
      if (!res.name) {
        let fetchFirstNameFromEmail = await this.getFirstNameFromEmail(
          res?.email,
        );
        name = fetchFirstNameFromEmail;
        // last_name = fetchFirstNameFromEmail
      }
      let fetchRefId = await this.model.Refrals.findOne({
        type: 'DRIVER',
        is_active: true,
      });

      const dynamicRefreralCode = await this.generateRefCode(name);

      // const dynamicRefreralCode = await this.generateRefCode();

      await this.model.drivers.updateOne(
        { _id: res?._id },
        {
          referral_code: dynamicRefreralCode,
          referral_id: fetchRefId ? fetchRefId?._id : null,
        },
      );

      // await sleep(500); // 500ms delay
    }
  }

  async updateRefralForCustomer(payload, applied_referral_code) {
    try {
      let loggedInData = await this.model.customers.findOne({
        _id: payload.user_id,
      });
      if (loggedInData?.applied_referral_code)
        throw new HttpException(
          { message: 'You alread applied an refral code.' },
          HttpStatus.BAD_REQUEST,
        );

      var couponOwner = await this.model.customers.findOne({
        referral_code: applied_referral_code,
        is_active: true,
      });
      if (!couponOwner)
        throw new HttpException(
          { message: 'Please enter a valid referral code.' },
          HttpStatus.BAD_REQUEST,
        );
      if (couponOwner?.is_deleted)
        throw new HttpException(
          {
            message:
              'The referral code you entered is associated with a deleted account and cannot be used.',
          },
          HttpStatus.BAD_REQUEST,
        );

      await this.model.customers.updateOne(
        { _id: payload.user_id },
        { applied_referral_code: applied_referral_code },
      );
      return loggedInData;
    } catch (error) {
      throw error;
    }
  }

  async updateRefralForDrivers(payload, referral_code) {
    try {
      let loggedInData = await this.model.drivers
        .findOne({ _id: payload.user_id })
        .populate('referral_id');
      if (loggedInData?.applied_referral_code)
        throw new HttpException(
          { message: 'You alread applied an refral code' },
          HttpStatus.BAD_REQUEST,
        );

      const couponOwner = await this.model.drivers
        .findOne({
          referral_code: referral_code,
          is_active: true,
        })
        .populate('referral_id');
      if (!couponOwner)
        throw new HttpException(
          { message: 'Please enter a valid referral code.' },
          HttpStatus.BAD_REQUEST,
        );
      if (couponOwner?.is_deleted)
        throw new HttpException(
          {
            message:
              'The referral code you entered is associated with a deleted account and cannot be used.',
          },
          HttpStatus.BAD_REQUEST,
        );
      await this.model.drivers.updateOne(
        { _id: payload.user_id },
        { applied_referral_code: referral_code },
      );
      return loggedInData;
    } catch (error) {
      throw error;
    }
  }

  async addRefferalInSocialogin(
    payload,
    body: editProfileReferCodeDto,
    req?: any,
  ) {
    if (payload.scope === 'customer') {
      let user = await this.model.customers.findOne({
        _id: payload.user_id,
      });

      let fetchRefId = await this.model.Refrals.findOne({
        type: 'CUSTOMER',
        is_active: true,
      });

      if (body?.referral_code) {
        let loggedInData = await this.updateRefralForCustomer(
          payload,
          body.referral_code,
        );

        await this.send_email_referral_applied(
          loggedInData.name,
          user.email ? user.email : loggedInData.email,
          fetchRefId.cus_ref_cond_no,
          user,
        );
      }
    }

    if (payload.scope === 'driver') {
      let user = await this.model.customers.findOne({
        _id: payload.user_id,
      });

      let fetchRefId = await this.model.Refrals.findOne({
        type: 'DRIVER',
        is_active: true,
      });

      if (body?.referral_code) {
        let loggedInData = await this.updateRefralForDrivers(
          payload,
          body.referral_code,
        );

        await this.send_email_referral_applied(
          loggedInData.name,
          user.email ? user.email : loggedInData.email,
          fetchRefId.cus_ref_cond_no,
          user,
        );
      }
    }

    return { message: 'Referral code applied successfully.' };
  }

  async decode_JwtToken(token: string) {
    try {
      const payload = this.jwtService.verify(token, {
        secret: jwtConstants.secret,
      });
      return payload;
    } catch (error) {
      throw error;
    }
  }

  async find_customer_with_phone(phone: string) {
    try {
      const customer = await this.model.customers
        .findOne({
          phone: phone,
          is_deleted: false,
        })
        .populate([{ path: 'current_booking' }, { path: 'referral_id' }]);
      return customer;
    } catch (error) {
      throw error;
    }
  }

  async find_driver_with_phone(phone: string) {
    try {
      const driver: any = await this.model.drivers
        .findOne({
          phone: phone,
          is_deleted: false,
        })
        .populate({
          path: 'current_booking',
          populate: [{ path: 'company_id' }, { path: 'company_client_id' }],
        })
        .lean();
      return driver;
    } catch (error) {
      throw error;
    }
  }

  async find_agent_with_phone(phone: string) {
    try {
      const agent = await this.model.agents.findOne({
        phone: phone,
        is_deleted: false,
      });
      return agent;
    } catch (error) {
      throw error;
    }
  }

  async find_customer_with_id(id: string) {
    try {
      const customer = await this.model.customers.findOne({ _id: id });
      return customer;
    } catch (error) {
      throw error;
    }
  }
  async find_agent_with_id(id: string) {
    try {
      const agent = await this.model.agents.findOne({ _id: id });
      return agent;
    } catch (error) {
      throw error;
    }
  }

  async find_driver_with_id(id: string) {
    try {
      const driver = await this.model.drivers.findOne({ _id: id });
      return driver;
    } catch (error) {
      throw error;
    }
  }

  async customer_login(
    customer,
    fcm_token: String,
    language,
    device_type: string,
    timeZone: string,
  ) {
    try {
      const payload = {
        user_id: customer._id,
        country_code: customer.country_code,
        phone: customer.phone,
        scope: 'customer',
      };
      const access_token = await this.jwtService.signAsync(payload);

      let data = {
        user_id: customer._id,
        token: access_token,
        scope: 'customer',
        fcm_token: fcm_token,
        device_type: device_type,
      };

      await this.model.sessions.deleteMany({
        user_id: customer._id,
      });
      await this.model.customers.updateOne(
        { _id: customer._id },
        { preferred_language: language, timeZone: timeZone },
      );
      await this.model.sessions.create(data);
      const customer_detail: any = await this.find_customer_with_phone(
        customer.phone,
      );

      const is_corporate_user = await this.model.CompanyRiderModel.findOne({
        user: new Types.ObjectId(customer._id),
        is_deleted: false,
        is_active: true,
      });

      customer_detail.is_corporate_user = is_corporate_user ? true : false;

      return {
        access_token: access_token,
        data: customer_detail,
      };
    } catch (error) {
      throw error;
    }
  }

  async driver_login(
    driver,
    fcm_token: String,
    language,
    device_type: string,
    timeZone: string,
  ) {
    try {
      const payload = {
        user_id: driver._id,
        country_code: driver.country_code,
        phone: driver.phone,
        scope: 'driver',
      };
      const access_token = await this.jwtService.signAsync(payload);
      let data = {
        user_id: driver._id,
        token: access_token,
        scope: 'driver',
        fcm_token: fcm_token,
        device_type: device_type,
      };
      await this.model.sessions.deleteMany({
        user_id: driver._id,
      });
      await this.model.drivers.updateOne(
        { _id: driver._id },
        { preferred_language: language, timeZone: timeZone },
      );
      await this.model.sessions.create(data);
      const driver_detail = await this.find_driver_with_phone(driver.phone);

      const alternateVehicles = await this.model.vehicleType.find({
        _id: {
          $in: driver_detail?.alternate_vehicle_types
        }
      }, { _id: 1, vehicle_type: 1 })

      return {
        access_token: access_token,
        data: {
          ...driver_detail,
          alternate_vehicle_types: alternateVehicles
        }
      };
    } catch (error) {
      throw error;
    }
  }
  async agent_login(
    agent,
    fcm_token: String,
    language,
    device_type: string,
    timeZone: string,
  ) {
    try {
      const payload = {
        user_id: agent._id,
        country_code: agent.country_code,
        phone: agent.phone,
        scope: 'agent',
      };
      const access_token = await this.jwtService.signAsync(payload);
      let data = {
        user_id: agent._id,
        token: access_token,
        scope: 'agent',
        fcm_token: fcm_token,
        device_type: device_type,
      };

      console.log('data-', data);

      await this.model.sessions.deleteMany({
        user_id: agent._id,
      });
      await this.model.agents.updateOne(
        { _id: agent._id },
        { preferred_language: language, timeZone: timeZone },
      );
      await this.model.sessions.create(data);
      const agent_detail = await this.find_agent_with_phone(agent.phone);

      return {
        access_token: access_token,
        data: agent_detail,
      };
    } catch (error) {
      throw error;
    }
  }

  async customer_signup(body, customer_data) {
    try {
      // const customer = await this.stripe.customers.create({
      //   phone: customer_data.phone,
      // });
      let data = {
        phone: customer_data.phone,
        country_code: customer_data.country_code,
        is_phone_verify: true,
        is_active: true,
        login_type: 'normal',
        device_type: body.device_type,
        timeZone: customer_data.timezone,
        // customer_id: customer.id,
        preferred_language: customer_data.langauge,
        created_at: moment().valueOf(),
      };
      const create_customer = await this.model.customers.create(data);
      const payload = {
        user_id: create_customer._id,
        country_code: create_customer.country_code,
        phone: create_customer.phone,
        scope: 'customer',
      };
      const access_token = await this.jwtService.signAsync(payload);

      let session_data = {
        user_id: create_customer._id,
        token: access_token,
        scope: 'customer',
        fcm_token: body?.fcm_token,
        device_type: body?.device_type,
      };
      await this.model.sessions.deleteMany({
        fcm_token: body.fcm_token,
      });
      await this.model.sessions.create(session_data);

      return {
        access_token: access_token,
        data: create_customer,
      };
    } catch (error) {
      throw error;
    }
  }

  async driver_signup(body, driver_data) {
    try {
      // const customer = await this.stripe.customers.create({
      //   phone: driver_data.phone,
      // });

      let data = {
        phone: driver_data.phone,
        country_code: driver_data.country_code,
        name: driver_data?.name ? driver_data.name : null,
        temp_email: driver_data?.email ? driver_data.email : null,
        licence_front_image: driver_data?.licence_front_image
          ? driver_data.licence_front_image
          : null,
        licence_back_image: driver_data?.licence_back_image
          ? driver_data.licence_back_image
          : null,
        licence_expiry_date: driver_data?.licence_expiry_date
          ? driver_data.licence_expiry_date
          : null,
        aadhaar_front_image: driver_data?.aadhaar_front_image
          ? driver_data.aadhaar_front_image
          : null,
        aadhaar_back_image: driver_data?.aadhaar_back_image
          ? driver_data.aadhaar_back_image
          : null,
        pan_front_image: driver_data?.pan_front_image
          ? driver_data.pan_front_image
          : null,
        pan_back_image: driver_data?.pan_back_image
          ? driver_data.pan_back_image
          : null,
        temp_email_otp: driver_data?.email_otp ? driver_data.email_otp : null,
        temp_email_otp_at: driver_data?.email_otp_at
          ? driver_data.email_otp_at
          : null,
        set_up_profile: driver_data?.set_up_profile
          ? driver_data.set_up_profile
          : false,
        is_phone_verify: true,
        device_type: body.device_type,
        timeZone: driver_data.timezone,
        // customer_id: customer.id,
        preferred_language: driver_data.langauge,
        image: driver_data.image,
        created_at: moment().valueOf(),
      };
      const create_driver = await this.model.drivers.create(data);
      const payload = {
        user_id: create_driver._id,
        country_code: create_driver.country_code,
        phone: create_driver.phone,
        scope: 'driver',
      };
      const access_token = await this.jwtService.signAsync(payload);

      let session_data = {
        user_id: create_driver._id,
        token: access_token,
        scope: 'driver',
        fcm_token: body.fcm_token,
        device_type: body.device_type,
      };
      await this.model.sessions.deleteMany({
        fcm_token: body.fcm_token,
      });
      await this.model.sessions.create(session_data);

      return {
        access_token: access_token,
        data: create_driver,
      };
    } catch (error) {
      throw error;
    }
  }
  async agent_signup(body, agent_data) {
    try {
      // const customer = await this.stripe.customers.create({
      //   phone: driver_data.phone,
      // });

      let data = {
        phone: agent_data.phone,
        country_code: agent_data.country_code,
        name: agent_data?.name ? agent_data.name : null,
        temp_email: agent_data?.email ? agent_data.email : null,
        temp_email_otp: agent_data?.email_otp ? agent_data.email_otp : null,
        temp_email_otp_at: agent_data?.email_otp_at
          ? agent_data.email_otp_at
          : null,
        is_phone_verify: true,
        device_type: body.device_type,
        timeZone: agent_data.timezone,
        // customer_id: customer.id,
        preferred_language: agent_data.langauge,
        image: agent_data.image,
        created_at: moment().valueOf(),
      };
      const create_agent = await this.model.agents.create(data);
      const payload = {
        user_id: create_agent._id,
        country_code: create_agent.country_code,
        phone: create_agent.phone,
        scope: 'agent',
      };
      const access_token = await this.jwtService.signAsync(payload);

      let session_data = {
        user_id: create_agent._id,
        token: access_token,
        scope: 'agent',
        fcm_token: body.fcm_token,
        device_type: body.device_type,
      };
      await this.model.sessions.deleteMany({
        fcm_token: body.fcm_token,
      });
      await this.model.sessions.create(session_data);

      return {
        access_token: access_token,
        data: create_agent,
      };
    } catch (error) {
      throw error;
    }
  }

  async company_login(
    company,
    fcm_token: String,
    language,
    device_type: string,
    timeZone: string,
  ) {
    try {
      const payload = {
        user_id: company._id,
        country_code: company.country_code,
        phone: company.phone,
        scope: 'company',
      };
      const access_token = await this.jwtService.signAsync(payload);
      let data = {
        user_id: company._id,
        token: access_token,
        scope: 'company',
        fcm_token: fcm_token,
        device_type: device_type,
      };
      await this.model.sessions.deleteMany({
        user_id: company._id,
      });
      await this.model.CompanyModel.updateOne(
        { _id: company._id },
        { preferred_language: language, timeZone: timeZone },
      );
      await this.model.sessions.create(data);
      const compant_detail = await this.model.CompanyModel.findOne({
        phone: company.phone,
        country_code: company.country_code,
        is_deleted: false,
      });

      return {
        access_token: access_token,
        data: compant_detail,
      };
    } catch (error) {
      throw error;
    }
  }

  async company_signup(body, company_data) {
    try {
      let data = {
        phone: company_data.phone,
        country_code: company_data.country_code,
        is_phone_verify: true,
        device_type: body.device_type,
        timezone: company_data.timezone,
        created_at: moment().valueOf(),
      };

      const create_company = await this.model.CompanyModel.create(data);
      const payload = {
        user_id: create_company._id,
        country_code: create_company.country_code,
        phone: create_company.phone,
        scope: 'company',
      };

      const wallet = await this.model.wallet.findOneAndUpdate(
        { company_id: create_company._id },
        { $setOnInsert: { amount: 0, company: create_company._id } },
        { upsert: true, new: true },
      );

      const access_token = await this.jwtService.signAsync(payload);

      let session_data = {
        user_id: create_company._id,
        token: access_token,
        scope: 'company',
        fcm_token: body.fcm_token,
        device_type: body.device_type,
      };
      await this.model.sessions.deleteMany({
        fcm_token: body.fcm_token,
      });
      await this.model.sessions.create(session_data);

      return {
        access_token: access_token,
        data: create_company,
      };
    } catch (error) {
      throw error;
    }
  }

  async getProfile(payload) {
    try {
      if (payload.scope === 'customer') {
        const customer: any = await this.model.customers
          .findOne({ _id: new mongosse.Types.ObjectId(payload.user_id) })
          .populate([
            { path: 'current_booking' },
            // { path: 'referral_id', model: 'refrals' }
          ]);
        let referral = await this.model.Refrals.findOne({
          type: 'CUSTOMER',
          is_active: true,
        });
        Object.assign(customer, {
          referral_id: referral ?? null,
        });
        const config = await this.model.appConfiguration.findOne().lean();

        const change_currency = await this.bookingService.convert_wallet_amount(
          config?.currency,
          customer.wallet_balance,
        );

        const currency_symbol = this.commonService.getPrefferedCurrencySymbol(
          config?.currency,
        );

        const is_corporate_user = await this.model.CompanyRiderModel.findOne({
          user: new Types.ObjectId(customer._id),
          is_deleted: false,
          is_active: true,
        });

        const data = {
          ...customer._doc,
          preferred_currency: config?.currency,
          currency_symbol: currency_symbol,
          wallet_balance: change_currency,
          is_corporate_user: is_corporate_user ? true : false,
          employee_details: is_corporate_user ? is_corporate_user : null,
        };
        return { data: data };
      } else if (payload.scope === 'driver') {
        let driver: any = await this.model.drivers
          .findOne({ _id: new Types.ObjectId(payload.user_id) })
          .populate({
            path: 'current_booking',
            populate: [{ path: 'company_id' }, { path: 'company_client_id' }],
          })
          .lean();

        const scanner = await this.model.ScannerModel.findOne({
          driver_id: driver._id,
        });

        let referral = await this.model.Refrals.findOne({
          type: 'DRIVER',
          is_active: true,
        });
        const config = await this.model.appConfiguration.findOne().lean();
        const isSubscriptionActive =
          await this.commonService.checkHaveActiveSubscription(
            driver._id?.toString(),
          );
        const currency_symbol = this.commonService.getPrefferedCurrencySymbol(
          config?.currency,
        );

        const isFleetDriver = driver?.fleet_id ? true : false;

        let fleetData: any = {};

        if (isFleetDriver) {
          const fleet = await this.model.Fleet.findOne({
            _id: driver.fleet_id,
          });

          fleetData = {
            _id: fleet?._id,
            name: fleet?.name,
            email: fleet?.email,
            phone: fleet?.phone,
            service_type: fleet?.service_type,
            is_default_fleet: false,
          };
        } else {
          const admin = await this.model.admin.findOne({ superAdmin: true });
          const config = await this.model.appConfiguration.findOne().lean();

          fleetData = {
            _id: admin?._id,
            name: 'Utrav',
            email: admin?.email,
            phone: admin?.phone,
            service_type: config?.driver_service_type,
            is_default_fleet: true,
          };
        }

        const todaysEarning = await this.getTodaysEarnings(driver?._id);

        const isDriverHaveActiveVehicle =
          await this.commonService.isDriverHaveActiveVehicle(
            driver?._id?.toString(),
          );

        const vehicleType = await this.model.vehicleType.find({ _id: { $in: driver?.alternate_vehicle_types } }, { _id: 1, vehicle_type: 1 });

        driver = {
          service_prefrence: [],
          ...driver,
          alternate_vehicle_types: vehicleType,
          fleet: fleetData,
          referral_id: referral ?? null,
          preferred_currency: config?.currency,
          currency_symbol: currency_symbol,
          isSubscriptionActive: isSubscriptionActive?.isAvailable,
          todaysEarning: Number(todaysEarning?.today_earning?.toFixed(2)),
          yesterdayEarning: Number(
            todaysEarning?.yesterday_earning?.toFixed(2),
          ),
          earning_percentage_difference: todaysEarning?.percentage_difference,
          today_rides: todaysEarning?.today_rides,
          yesterday_rides: todaysEarning?.yesterday_rides,
          set_up_vehicle: isDriverHaveActiveVehicle ? true : false,
          vehicle_type_id: isDriverHaveActiveVehicle ? isDriverHaveActiveVehicle?.vehicle_id : null,
          is_scanner_added: scanner ? true : false,
        };

        return { data: driver };
      } else if (payload.scope === 'company') {
        let company: any = await this.model.CompanyModel.findOne({
          _id: new mongosse.Types.ObjectId(payload.user_id),
        }).lean();
        company = {
          ...company,
        };
        return { data: company };
      } else if (payload.scope === 'agent') {
        let agent: any = await this.model.agents
          .findOne({ _id: new mongosse.Types.ObjectId(payload.user_id) })
          .lean();
        agent = {
          ...agent,
        };
        return { data: agent };
      } else {
        return { error: 'Invalid scope' };
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
      return { error: 'An error occurred while fetching the profile' };
    }
  }

  async getTodaysEarnings(driverId: string) {
    try {
      const driver = await this.model.drivers.findOne({ _id: driverId });

      if (!driver) {
        throw new Error('Driver not found');
      }

      const timeZone = driver.timeZone || 'Asia/Kolkata';

      const todayStart = moment().tz(timeZone).startOf('day').valueOf();
      const todayEnd = moment().tz(timeZone).endOf('day').valueOf();

      const yesterdayStart = moment()
        .tz(timeZone)
        .subtract(1, 'day')
        .startOf('day')
        .valueOf();

      const yesterdayEnd = moment()
        .tz(timeZone)
        .subtract(1, 'day')
        .endOf('day')
        .valueOf();

      const earnings = await this.model.payments.aggregate([
        {
          $match: {
            driver_id: new Types.ObjectId(driverId),
            created_at: { $gte: yesterdayStart, $lte: todayEnd },
          },
        },
        {
          $facet: {
            today: [
              {
                $match: {
                  created_at: { $gte: todayStart, $lte: todayEnd },
                },
              },
              {
                $group: {
                  _id: null,
                  total_earning: { $sum: '$payout_amount' },
                  total_rides: { $sum: 1 },
                },
              },
            ],
            yesterday: [
              {
                $match: {
                  created_at: { $gte: yesterdayStart, $lte: yesterdayEnd },
                },
              },
              {
                $group: {
                  _id: null,
                  total_earning: { $sum: '$payout_amount' },
                  total_rides: { $sum: 1 },
                },
              },
            ],
          },
        },
      ]);

      const todayEarning = earnings?.[0]?.today?.[0]?.total_earning || 0;
      const yesterdayEarning =
        earnings?.[0]?.yesterday?.[0]?.total_earning || 0;

      let percentageDiff = 0;

      if (yesterdayEarning > 0) {
        percentageDiff =
          ((todayEarning - yesterdayEarning) / yesterdayEarning) * 100;
      } else if (todayEarning > 0) {
        percentageDiff = 100;
      }

      return {
        today_earning: todayEarning,
        today_rides: earnings?.[0]?.today?.[0]?.total_rides || 0,
        yesterday_earning: yesterdayEarning,
        yesterday_rides: earnings?.[0]?.yesterday?.[0]?.total_rides || 0,
        percentage_difference: Number(percentageDiff?.toFixed(2)),
      };
    } catch (error) {
      throw error;
    }
  }

  // async editProfile(payload, body, req) {
  //   try {
  //     let already_exist;
  //     let alreadyExistInOther;
  //     let otp;
  //     let language = req.headers['language'] || 'english';
  //     let update_data: any = {};
  //     body.name ? (update_data.name = body.name) : null;
  //     body.image ? (update_data.image = body.image) : null;
  //     body.language ? (update_data.language = body.language) : null;
  //     body.currency_symbol
  //       ? (update_data.currency_symbol = body.currency_symbol)
  //       : null;
  //     body.currency ? (update_data.currency = body.currency) : null;
  //     body.sos_contact ? (update_data.sos_contact = body.sos_contact) : null;
  //     body.sos_country_code
  //       ? (update_data.sos_country_code = body.sos_country_code)
  //       : null;
  //     let user_data;
  //     if (body.email) {
  //       if (payload.scope === 'customer') {
  //         let fetchRefId = await this.model.Refrals.findOne({ type: "CUSTOMER", is_active: true });
  //         already_exist = await this.model.customers.findOne({
  //           email: body.email,
  //           is_deleted: false,
  //         });
  //         user_data = await this.model.customers.findOne({
  //           _id: payload.user_id,
  //         });
  //         if (user_data?.referral_code == null) {
  //           const dynamicRefreralCode = await this.generateRefCode(user_data.name ? user_data.name : body.name,);
  //           await this.model.customers.updateOne(
  //             { _id: payload.user_id },
  //             { referral_code: dynamicRefreralCode, referral_id: fetchRefId ? fetchRefId?._id : null },
  //           );
  //         }
  //       }
  //       alreadyExistInOther = await this.model.drivers.findOne({
  //         email: body.email,
  //         is_deleted: false,
  //       });
  //     }
  //     if (payload.scope === 'driver') {
  //       let fetchRefId = await this.model.Refrals.findOne({ type: "DRIVER", is_active: true });
  //       already_exist = await this.model.drivers.findOne({
  //         email: body.email,
  //         is_deleted: false,
  //       }).populate('referral_id');
  //       alreadyExistInOther = await this.model.customers.findOne({
  //         email: body.email,
  //         is_deleted: false,
  //       });

  //       user_data = await this.model.drivers.findOne({
  //         _id: payload.user_id,
  //       }).populate('referral_id');;

  //       if (user_data?.referral_code == null) {
  //         console.log("referral_code updated driver");
  //         const dynamicRefreralCode = await this.generateRefCode(user_data.name ? user_data.name : body.name,);
  //         await this.model.drivers.updateOne(
  //           { _id: payload.user_id },
  //           { referral_code: dynamicRefreralCode, referral_id: fetchRefId ? fetchRefId?._id : null },
  //         );
  //       }
  //     }

  //     if (already_exist || alreadyExistInOther) {
  //       throw new HttpException(
  //         {
  //           error_code: 'Email already exist',
  //           error_description: 'Email already exist',
  //         },
  //         HttpStatus.BAD_REQUEST,
  //       );
  //     }

  //     otp = await this.generateOtp();
  //     // otp = 1234;
  //     update_data.temp_email = body.email;
  //     update_data.temp_email_otp = otp;
  //     update_data.temp_email_otp_at = Date.now();
  //   }
  // if (body.phone) {
  //     if (payload.scope === 'customer') {
  //       already_exist = await this.model.customers.findOne({
  //         phone: body.phone,
  //         is_deleted: false,
  //       });
  //       alreadyExistInOther = await this.model.drivers.findOne({
  //         phone: body.phone,
  //         is_deleted: false,
  //       });
  //     }
  //     if (payload.scope === 'driver') {
  //       already_exist = await this.model.drivers.findOne({
  //         phone: body.phone,
  //         is_deleted: false,
  //       });
  //       alreadyExistInOther = await this.model.customers.findOne({
  //         phone: body.phone,
  //         is_deleted: false,
  //       });
  //     }
  //     if (already_exist || alreadyExistInOther) {
  //       throw new HttpException(
  //         {
  //           error_code: 'Phone already exist',
  //           error_description: 'Phone already exist',
  //         },
  //         HttpStatus.BAD_REQUEST,
  //       );
  //     }
  //     let phone_otp = '1234';
  //     update_data.temp_phone = body.phone;
  //     update_data.temp_country_code = body.country_code;
  //     update_data.temp_phone_otp = phone_otp;
  //     update_data.temp_phone_otp_at = Date.now();
  //   }
  //   if (payload.scope === 'customer') {
  //     await this.model.customers.updateOne(
  //       { _id: payload.user_id },
  //       update_data,
  //     );
  //   }

  //   if (payload.scope === 'driver') {
  //     update_data.licence_front_image = body.licence_front_image;
  //     update_data.licence_back_image = body.licence_back_image;
  //     update_data.set_up_profile = true;
  //     await this.model.drivers.updateOne(
  //       { _id: payload.user_id },
  //       update_data,
  //     );
  //   }
  //   if (body.email) {
  //     let user_data;
  //     if (payload.scope === 'customer') {
  //       user_data = await this.model.customers.findOne({
  //         _id: payload.user_id,
  //       });
  //     }
  //     if (payload.scope === 'driver') {
  //       user_data = await this.model.drivers.findOne({
  //         _id: payload.user_id,
  //       });
  //     }
  //     this.sent_email_verify_mail(user_data, otp, body, payload);
  //   }
  //   let key = 'Profile successfully updated';
  //   const localization = await this.commonService.localization(language, key);
  //   return {
  //     message: localization ? localization[language] : key,
  //   };
  // } catch(error) {
  //   throw error;
  // }

  async editProfile(payload, body, req) {
    try {
      let already_exist;
      let alreadyExistInOther;
      let otp;
      let language: string = req.headers['language'] || 'english';
      let update_data: any = {};
      if (body.name) update_data.name = body.name;
      if (body.image) update_data.image = body.image;
      if (body.language) update_data.language = body.language;
      if (body.currency_symbol)
        update_data.currency_symbol = body.currency_symbol;
      if (body.currency) update_data.currency = body.currency;
      if (body.sos_contact) update_data.sos_contact = body.sos_contact;
      if (body.sos_country_code)
        update_data.sos_country_code = body.sos_country_code;
      if (body.gender) update_data.gender = body.gender;
      if (body.licence_expiry_date)
        update_data.licence_expiry_date = body.licence_expiry_date;
      if (body.license_number) update_data.license_number = body.license_number;
      if (body.aadhaar_number) {
        const existingAadhaar = await this.model.drivers.findOne({
          aadhaar_number: body.aadhaar_number,
          _id: { $ne: payload.user_id },
        })

        if (existingAadhaar) {
          throw new HttpException({
            error_code: "DUPLICATE_AADHAAR",
            error_description: "Aadhaar number already exists.",
          }, HttpStatus.BAD_REQUEST);
        }
        update_data.aadhaar_number = (body.aadhaar_number.replace(/\D/g, ''))
      };
      if (body.pan_number) update_data.pan_number = body.pan_number;
      // fleet, serviceType and payoutModes checks and updates
      if (payload?.scope === 'driver') {
        // Fetch driver once (single source of truth)
        const driver = await this.model.drivers.findById(payload.user_id);
        const oldServiceType = driver?.driver_service_type;
        // Resolve fleetId (request OR DB)
        const fleetId = body?.fleet_id || driver?.fleet_id;
        // Fetch fleet only if exists
        let fleet = null;
        if (fleetId) {
          fleet = await this.model.Fleet.findById(fleetId);
        }
        // Assign fleet only first time
        if (!driver?.fleet_id && fleet) {
          update_data.fleet_id = fleet._id;
        }
        /**
         * ---------------------------------------
         * SERVICE TYPE RESOLUTION
         * ---------------------------------------
         */
        let availableServiceType: string[] = [ServiceTypeForDrivers.FREELANCE];
        if (fleet) {
          availableServiceType = fleet.service_type || [
            ServiceTypeForDrivers.FREELANCE,
          ];
        } else {
          const config = await this.model.appConfiguration.findOne();
          availableServiceType = config?.driver_service_type || [
            ServiceTypeForDrivers.FREELANCE,
          ];
        }
        // Resolve driver service type (body OR existing)
        let driver_service_type =
          body?.driver_service_type || driver?.driver_service_type;
        // NEW service type (resolved)
        const newServiceType = driver_service_type;
        // Check if service type is actually changed
        const isServiceTypeChanged =
          body?.driver_service_type &&
          // oldServiceType &&
          newServiceType !== oldServiceType;
        // Auto-select if only one option exists (FIRST TIME ONLY)
        if (
          availableServiceType?.length === 1 &&
          !driver?.driver_service_type
        ) {
          driver_service_type = availableServiceType[0];
        }
        /**
         * ---------------------------------------
         * FETCH ACTIVE PASS
         * ---------------------------------------
         */
        const activePass = await this.model.DriverSubscription.findOne({
          driverId: payload.user_id,
          isActive: true,
          endDate: {
            $gte: moment().utc().valueOf(),
          },
          limit_exceeded: false,
        });
        /**
         * ---------------------------------------
         * SALARIED MODE LOGIC
         * ---------------------------------------
         */
        if (isServiceTypeChanged) {
          if (newServiceType === ServiceTypeForDrivers.SALARIED) {
            if (activePass) {
              throw new HttpException(
                {
                  error_code:
                    "Can't switch to salaried mode when you have active pass.",
                  error_description:
                    "Can't switch to salaried mode when you have active pass.",
                },
                HttpStatus.BAD_REQUEST,
              );
            }
            await this.model.vehicle_detail.updateMany(
              { driver_id: payload.user_id, status: 'active' },
              { status: 'deactive' },
            );
            if (driver?.is_approved) {
              update_data.is_doc_update = true;
            }
            update_data.set_up_vehicle = true;
            update_data.set_up_documents = true;
            update_data.is_approved = null;
            update_data.is_active = false;
            update_data.status = 'offline';
          }
          if (newServiceType === ServiceTypeForDrivers.FREELANCE) {
            await this.model.VehicleAssignment.updateMany(
              { driver_id: payload.user_id, isDeleted: false },
              { isDeleted: true },
            );
            update_data.status = 'offline';
          }
          update_data.driver_service_type = newServiceType;
        }
        // Save resolved service type
        if (driver_service_type) {
          update_data.driver_service_type = driver_service_type;
        }
        /**
         * ---------------------------------------
         * PAYOUT MODE LOGIC
         * ---------------------------------------
         */
        if (body?.payout_mode) {
          if (body?.payout_mode === PayoutType.COMMISSION) {
            if (activePass) {
              throw new HttpException(
                {
                  error_code:
                    "Can't switch to commission mode when you have active pass.",
                  error_description:
                    "Can't switch to commission mode when you have active pass.",
                },
                HttpStatus.BAD_REQUEST,
              );
            }
          }
          update_data.payout_mode = body.payout_mode;
          update_data.selected_payout_mode = body.payout_mode;
        }
      }
      let user_data;
      if (body.email) {
        if (payload.scope === 'customer') {
          let fetchRefId = await this.model.Refrals.findOne({
            type: 'CUSTOMER',
            is_active: true,
          });
          already_exist = await this.model.customers.findOne({
            email: body.email,
            is_deleted: false,
          });
          user_data = await this.model.customers.findOne({
            _id: payload.user_id,
          });
          if (user_data?.referral_code == null) {
            const dynamicRefreralCode = await this.generateRefCode(
              user_data.name ? user_data.name : body.name,
            );
            await this.model.customers.updateOne(
              { _id: payload.user_id },
              {
                referral_code: dynamicRefreralCode,
                referral_id: fetchRefId ? fetchRefId?._id : null,
              },
            );
          }
          alreadyExistInOther = await this.model.drivers.findOne({
            email: body.email,
            is_deleted: false,
          });
        } else if (payload.scope === 'driver') {
          let fetchRefId = await this.model.Refrals.findOne({
            type: 'DRIVER',
            is_active: true,
          });
          already_exist = await this.model.drivers
            .findOne({
              email: body.email,
              is_deleted: false,
            })
            .populate('referral_id');
          alreadyExistInOther = await this.model.customers.findOne({
            email: body.email,
            is_deleted: false,
          });
          user_data = await this.model.drivers
            .findOne({
              _id: payload.user_id,
            })
            .populate('referral_id');
          if (user_data?.referral_code == null) {
            const dynamicRefreralCode = await this.generateRefCode(
              user_data.name ? user_data.name : body.name,
            );
            await this.model.drivers.updateOne(
              { _id: payload.user_id },
              {
                referral_code: dynamicRefreralCode,
                referral_id: fetchRefId ? fetchRefId?._id : null,
              },
            );
          }
        } else if (payload.scope === 'company') {
          already_exist = await this.model.CompanyModel.findOne({
            email: body.email,
            is_deleted: false,
          });
          user_data = await this.model.CompanyModel.findOne({
            _id: payload.user_id,
          });
        } else if (payload.scope === 'agent') {
          already_exist = await this.model.agents.findOne({
            email: body.email,
            is_deleted: false,
          });
          user_data = await this.model.agents.findOne({
            _id: payload.user_id,
          });
        }
        if (already_exist || alreadyExistInOther) {
          throw new HttpException(
            {
              error_code: 'Email already exist',
              error_description: 'Email already exist',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
        // otp = String(this.generateOtp());
        otp = '1234';
        update_data.temp_email = body.email;
        update_data.temp_email_otp = otp;
        update_data.temp_email_otp_at = Date.now();
        update_data.address = body.address ? body.address : user_data.address;
        update_data.contact_person = body.contact_person
          ? body.contact_person
          : user_data.contact_person;
        await this.model.CompanyModel.updateOne(
          { _id: payload.user_id },
          update_data,
        );
        await this.model.agents.updateOne(
          { _id: payload.user_id },
          update_data,
        );
      }
      if (body.phone) {
        if (payload.scope === 'customer') {
          already_exist = await this.model.customers.findOne({
            phone: body.phone,
            is_deleted: false,
          });
          alreadyExistInOther = await this.model.drivers.findOne({
            phone: body.phone,
            is_deleted: false,
          });
        }
        if (payload.scope === 'agent') {
          already_exist = await this.model.agents.findOne({
            phone: body.phone,
            is_deleted: false,
          });
        }
        if (payload.scope === 'driver') {
          already_exist = await this.model.drivers
            .findOne({
              phone: body.phone,
              is_deleted: false,
            })
            .populate('referral_id');
          alreadyExistInOther = await this.model.customers.findOne({
            phone: body.phone,
            is_deleted: false,
          });
        }
        if (already_exist || alreadyExistInOther) {
          throw new HttpException(
            {
              error_code: 'Phone already exist',
              error_description: 'Phone already exist',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
        let phone_otp = '1234';
        // let phone_otp = String(this.generateOtp());
        // await this.commonService.sendOtpSMS(
        //   phone_otp,
        //   body?.country_code,
        //   body?.phone,
        // );
        update_data.temp_phone = body.phone;
        update_data.temp_country_code = body.country_code;
        update_data.temp_phone_otp = phone_otp;
        update_data.temp_phone_otp_at = Date.now();
      }
      // if (payload.scope === 'customer') {
      //   await this.model.customers.updateOne(
      //     { _id: payload.user_id },
      //     update_data,
      //   );
      // }
      // if (payload.scope === 'driver') {
      //   update_data.licence_front_image = body.licence_front_image;
      //   update_data.licence_back_image = body.licence_back_image;
      //   update_data.set_up_profile = true;
      //   await this.model.drivers.updateOne(
      //     { _id: payload.user_id },
      //     update_data,
      //   );
      // }
      if (payload.scope === 'company') {
        await this.model.CompanyModel.updateOne(
          { _id: payload.user_id },
          update_data,
        );
      }
      if (payload.scope === 'customer') {
        let fetchRefId = await this.model.Refrals.findOne({
          type: 'CUSTOMER',
          is_active: true,
        });
        await this.model.customers.updateOne(
          { _id: payload.user_id },
          update_data,
        );
        if (fetchRefId && body?.applied_referral_code) {
          let loggedInData = await this.updateRefralForCustomer(
            payload,
            body.applied_referral_code,
          );
          // const policy_url = 'https://bookings.myeasydrop.ca/' + payload.scope + '_policy';
          // await this.send_email_referral_applied(loggedInData.name, (body.email) ? body.email : loggedInData?.email, fetchRefId?.cus_ref_cond_no);
          // await this.commonService.emailReferralApplied((body.email) ? body.email : loggedInData.email, this.configuration?.product_name, loggedInData.name, body?.applied_referral_code, fetchRefId.cus_ref_amount, fetchRefId.cus_ref_cond_no, fetchRefId?.no_of_days_for_cus)
        }
      }
      if (payload.scope === 'driver') {
        let fetchRefId = await this.model.Refrals.findOne({
          type: 'DRIVER',
          is_active: true,
        });
        update_data.licence_front_image = body.licence_front_image;
        update_data.licence_back_image = body.licence_back_image;
        update_data.aadhaar_front_image = body.aadhaar_front_image;
        update_data.aadhaar_back_image = body.aadhaar_back_image;
        update_data.pan_front_image = body.pan_front_image;
        update_data.pan_back_image = body.pan_back_image;
        Logger.log('Documents ----->', body.documents);
        if (Array.isArray(body.documents)) {
          update_data.documents = body.documents.map((doc) => ({
            type_id: doc.type_id,
            front_image_id: doc.front_image_id ?? null,
            back_image_id: doc.back_image_id ?? null,
            expire_date: doc.expire_date ?? null,
            is_expired: doc.is_expired ?? false,
          }));
          update_data.is_document_missing = false;
        }
        update_data.set_up_profile = true;
        await this.model.drivers.updateOne(
          { _id: payload.user_id },
          update_data,
        );
        if (fetchRefId && body?.applied_referral_code) {
          let loggedInData = await this.updateRefralForDrivers(
            payload,
            body.applied_referral_code,
          );
          // temporary comment
          // const policy_url = 'https://bookings.myeasydrop.ca/' + payload.scope + '_policy';
          // await this.send_email_referral_applied(loggedInData?.name, (body?.email) ? body?.email : loggedInData?.email, fetchRefId?.cus_ref_cond_no);
          // await this.commonService.emailReferralApplied((body.email) ? body.email : loggedInData.email, this.configuration?.product_name, loggedInData?.name ? loggedInData?.name ?? "" : loggedInData?.email, body?.applied_referral_code, fetchRefId?.driver_ref_amount, fetchRefId?.driver_ref_cond_no, fetchRefId?.no_of_days_for_driver)
        }
      }
      if (payload.scope === 'agent') {
        update_data.agent_service_type = body.agent_service_type;
        await this.model.agents.updateOne(
          { _id: payload.user_id },
          update_data,
        );
      }
      if (body.email) {
        if (payload.scope === 'customer') {
          user_data = await this.model.customers.findOne({
            _id: payload.user_id,
          });
        }
        if (payload.scope === 'driver') {
          user_data = await this.model.drivers.findOne({
            _id: payload.user_id,
          });
        }
        if (payload.scope === 'agent') {
          user_data = await this.model.agents.findOne({ _id: payload.user_id });
        }
        this.commonService.sent_email_verify_mail(
          user_data,
          otp,
          body,
          payload,
        );
      }
      let key = 'Profile successfully updated';
      const localization = await this.commonService.localization(language, key);
      const driver = await this.model.drivers.findById(payload.user_id);
      return {
        message: localization ? localization[language] : key,
        driver_service_type: driver?.driver_service_type,
      };
    } catch (error) {

      if (error?.code === 11000 && error?.keyPattern?.aadhaar_number) {
        throw new HttpException(
          {
            error_code: 'DUPLICATE_AADHAAR',
            error_description: 'Aadhaar number already exists',
          },
          HttpStatus.CONFLICT, // 409
        );
      }
      throw error;
    }
  }

  // async send_email_referral_applied(name, email, numberCondition) {
  //   try {
  //     const configuration = await this.model.appConfiguration.findOne();

  //     // Path to the referral email template
  //     const file_path = path.join(
  //       __dirname,
  //       '../../dist/email-template/referal.hbs',
  //     );

  //     // Read template
  //     const html = fs.readFileSync(file_path, { encoding: 'utf-8' });

  //     // Compile with Handlebars
  //     const template = Handlebars.compile(html);

  //     // Prepare dynamic data
  //     const data = {
  //       // productName: configuration.product_name,
  //       name: name,
  //       numberCondition: numberCondition || '',
  //     };

  //     // Generate final HTML
  //     const htmlToSend = template(data);

  //     // Prepare email data
  //     const mailData = {
  //       to: email,
  //       subject: `Your ${configuration.product_name} Referral Code Applied 🎉`,
  //       html: htmlToSend,
  //     };

  //     // Send email
  //     await this.commonService.sendmail(
  //       mailData.to,
  //       mailData.subject,
  //       null,
  //       mailData.html,
  //     );
  //   } catch (error) {
  //     throw error;
  //   }
  // }

  async send_email_referral_applied(
    name,
    email,
    numberCondition,
    user_data = null,
    req?: any,
  ) {
    try {
      const configuration = await this.model.appConfiguration.findOne();

      const template = await this.model.EmailTemplateModel.findOne({
        name: 'referal',
      });

      const language = req
        ? this.commonService.getUserLanguage(req, user_data)
        : this.commonService.getUserLanguage(null, user_data);

      const content = template[language] || template.english;

      const compiledTemplate = Handlebars.compile(content.body);
      const htmlToSend = compiledTemplate({
        name: name,
        numberCondition: numberCondition || '',
      });

      const subject = await this.commonService.addProductName(content.subject);

      await this.commonService.sendmail(
        email,
        subject ||
        `Your ${configuration.product_name} Referral Code Applied 🎉`,
        null,
        htmlToSend,
      );
    } catch (error) {
      throw error;
    }
  }

  async verify_email(payload, body, req) {
    try {
      if (payload.scope === 'customer') {
        const customer_detail = await this.find_customer_with_id(
          payload.user_id,
        );

        const language = this.commonService.getUserLanguage(
          req,
          customer_detail,
        );

        const otpSentAt = new Date(customer_detail.temp_email_otp_at);
        const otpSentAdd5Minutes = otpSentAt.getTime() + 5 * 60 * 1000;
        const currentTimestamp = Date.now();

        if (customer_detail.temp_email_otp === Number(body.otp)) {
          if (currentTimestamp >= otpSentAdd5Minutes) {
            throw new HttpException(
              {
                error_code: 'OTP has expired',
                error_description: 'OTP has expired',
              },
              HttpStatus.BAD_REQUEST,
            );
          }

          if (customer_detail.email === null) {
            this.SentWelcomeMailToCustomer(
              req,
              customer_detail.name,
              customer_detail.temp_email,
              customer_detail,
            );
          }

          await this.model.customers.updateOne(
            { _id: customer_detail._id },
            { email: customer_detail.temp_email, is_email_verify: true },
          );

          const key = 'Email verified successfully';
          const localization = await this.commonService.localization(
            language,
            key,
          );

          return {
            message: localization?.[language] || 'Email verified successfully',
          };
        } else {
          const key = 'Invalid otp';
          const localization = await this.commonService.localization(
            language,
            key,
          );

          throw new HttpException(
            {
              error_code: localization[language],
              error_description: localization[language],
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      } else if (payload.scope === 'driver') {
        const driver_detail = await this.find_driver_with_id(payload.user_id);

        const language = this.commonService.getUserLanguage(req, driver_detail);

        const otpSentAt = new Date(driver_detail.temp_email_otp_at);
        const otpSentAdd5Minutes = otpSentAt.getTime() + 5 * 60 * 1000;
        const currentTimestamp = Date.now();

        if (driver_detail.temp_email_otp === Number(body.otp)) {
          if (currentTimestamp >= otpSentAdd5Minutes) {
            throw new HttpException(
              {
                error_code: 'OTP has expired',
                error_description: 'OTP has expired',
              },
              HttpStatus.BAD_REQUEST,
            );
          }

          await this.model.drivers.updateOne(
            { _id: driver_detail._id },
            { email: driver_detail.temp_email, is_email_verify: true },
          );

          const key = 'Email verified successfully';
          const localization = await this.commonService.localization(
            language,
            key,
          );

          return {
            message: localization[language],
            driver_service_type: driver_detail?.driver_service_type,
          };
        } else {
          const key = 'Invalid otp';
          const localization = await this.commonService.localization(
            language,
            key,
          );

          throw new HttpException(
            {
              error_code: localization[language],
              error_description: localization[language],
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      } else if (payload.scope === 'company') {
        const driver_detail: any = await this.model.CompanyModel.findOne({
          _id: payload.user_id,
        });

        const language = this.commonService.getUserLanguage(req, driver_detail);

        const otpSentAt = new Date(driver_detail.temp_email_otp_at);
        const otpSentAdd5Minutes = otpSentAt.getTime() + 5 * 60 * 1000;
        const currentTimestamp = Date.now();

        if (driver_detail.temp_email_otp === Number(body.otp)) {
          if (currentTimestamp >= otpSentAdd5Minutes) {
            throw new HttpException(
              {
                error_code: 'OTP has expired',
                error_description: 'OTP has expired',
              },
              HttpStatus.BAD_REQUEST,
            );
          }

          await this.model.CompanyModel.updateOne(
            { _id: driver_detail._id },
            { email: driver_detail.temp_email, is_email_verify: true },
          );

          const key = 'Email verified successfully';
          const localization = await this.commonService.localization(
            language,
            key,
          );

          return {
            message: localization[language],
          };
        } else {
          const key = 'Invalid otp';
          const localization = await this.commonService.localization(
            language,
            key,
          );

          throw new HttpException(
            {
              error_code: localization[language],
              error_description: localization[language],
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      } else if (payload.scope === 'agent') {
        const agent_detail = await this.find_agent_with_id(payload.user_id);
        const otpSentAt = new Date(agent_detail.temp_email_otp_at);
        const otpSentAdd5Minutes = otpSentAt.getTime() + 5 * 60 * 1000;
        const language = this.commonService.getUserLanguage(req, agent_detail);
        const currentTimestamp = Date.now();
        if (agent_detail.temp_email_otp === Number(body.otp)) {
          if (currentTimestamp >= otpSentAdd5Minutes) {
            throw new HttpException(
              {
                error_code: 'OTP has expired',
                error_description: 'OTP has expired',
              },
              HttpStatus.BAD_REQUEST,
            );
          }
          await this.model.agents.updateOne(
            { _id: agent_detail._id },
            { email: agent_detail.temp_email, is_email_verify: true },
          );
          const key = 'Email verified successfully';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          return {
            message: localization[language],
          };
        } else {
          const key = 'Invalid otp';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          throw new HttpException(
            {
              error_code: localization[language],
              error_description: localization[language],
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async verify_edit_phone(payload, body, req) {
    try {
      let language = req.headers['language'] || 'english';

      if (payload.scope === 'customer') {
        const customer_detail = await this.find_customer_with_id(
          payload.user_id,
        );
        const otpSentAt = new Date(customer_detail.temp_phone_otp_at);
        const otpSentAdd5Minutes = otpSentAt.getTime() + 5 * 60 * 1000;
        const currentTimestamp = Date.now();
        if (customer_detail.temp_phone_otp === Number(body.otp)) {
          if (currentTimestamp >= otpSentAdd5Minutes) {
            throw new HttpException(
              {
                error_code: 'OTP has expired',
                error_description: 'OTP has expired',
              },
              HttpStatus.BAD_REQUEST,
            );
          }
          await this.model.customers.updateOne(
            { _id: customer_detail._id },
            {
              phone: customer_detail.temp_phone,
              country_code: customer_detail.temp_country_code,
              is_phone_verify: true,
            },
          );
          const key = 'phone_verified_successfully';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          return {
            message: localization[language],
          };
        } else {
          const key = 'Invalid otp';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          throw new HttpException(
            {
              error_code: localization[language],
              error_description: localization[language],
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      } else if (payload.scope === 'driver') {
        const driver_detail = await this.find_driver_with_id(payload.user_id);
        const otpSentAt = new Date(driver_detail.temp_phone_otp_at);
        const otpSentAdd5Minutes = otpSentAt.getTime() + 5 * 60 * 1000;
        const currentTimestamp = Date.now();
        if (driver_detail.temp_phone_otp === Number(body.otp)) {
          if (currentTimestamp >= otpSentAdd5Minutes) {
            throw new HttpException(
              {
                error_code: 'OTP has expired',
                error_description: 'OTP has expired',
              },
              HttpStatus.BAD_REQUEST,
            );
          }
          await this.model.drivers.updateOne(
            { _id: driver_detail._id },
            {
              phone: driver_detail.temp_phone,
              country_code: driver_detail.temp_country_code,
              is_phone_verify: true,
            },
          );
          const key = 'phone_verified_successfully';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          return {
            message: localization[language],
          };
        } else {
          const key = 'Invalid otp';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          throw new HttpException(
            {
              error_code: localization[language],
              error_description: localization[language],
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      } else if (payload.scope === 'agent') {
        const agent_detail = await this.find_agent_with_id(payload.user_id);
        const otpSentAt = new Date(agent_detail.temp_phone_otp_at);
        const otpSentAdd5Minutes = otpSentAt.getTime() + 5 * 60 * 1000;
        const currentTimestamp = Date.now();
        if (agent_detail.temp_phone_otp === Number(body.otp)) {
          if (currentTimestamp >= otpSentAdd5Minutes) {
            throw new HttpException(
              {
                error_code: 'OTP has expired',
                error_description: 'OTP has expired',
              },
              HttpStatus.BAD_REQUEST,
            );
          }
          await this.model.agents.updateOne(
            { _id: agent_detail._id },
            {
              phone: agent_detail.temp_phone,
              country_code: agent_detail.temp_country_code,
              is_phone_verify: true,
            },
          );
          const key = 'phone_verified_successfully';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          return {
            message: localization[language],
          };
        } else {
          const key = 'Invalid otp';
          const localization = await this.commonService.localization(
            language,
            key,
          );
          throw new HttpException(
            {
              error_code: localization[language],
              error_description: localization[language],
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async delete_account(payload, req) {
    try {
      let language = req.headers['language'] || 'english';
      const key = 'Delete account successfully';
      const localization = await this.commonService.localization(language, key);
      if (payload.scope === 'driver') {
        await this.model.drivers.updateOne(
          { _id: payload.user_id },
          { is_deleted: true },
        );
      }
      if (payload.scope === 'customer') {
        await this.model.customers.updateOne(
          { _id: payload.user_id },
          { is_deleted: true },
        );
      }
      if (payload.scope === 'company') {
        await this.model.CompanyModel.updateOne(
          { _id: payload.user_id },
          { is_deleted: true },
        );
      }
      if (payload.scope === 'agent') {
        await this.model.agents.updateOne(
          { _id: payload.user_id },
          { is_deleted: true },
        );
      }
      return { message: localization[language] };
    } catch (error) {
      throw error;
    }
  }

  async logOut(req, payload) {
    try {
      const authHeader = req.headers['authorization'];
      let language = req?.headers['language'] || 'english';
      const key = 'Logout successfully';
      const localization = await this.commonService.localization(language, key);
      const token =
        authHeader && typeof authHeader === 'string'
          ? authHeader.startsWith('Bearer ')
            ? authHeader.substring(7)
            : authHeader
          : null;

      if (payload.scope === 'driver') {
        await this.model.drivers.updateOne(
          { _id: payload.user_id },
          { status: 'offline' },
        );
      }
      let endSession = await this.model.sessions.deleteOne({
        token: token,
      });
      if (!endSession) {
        throw new HttpException(
          {
            error_code: 'No Session Exist',
            error_description: 'No Session Exist',
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      return { message: localization[language] };
    } catch (error) {
      throw error;
    }
  }

  async social_login(body: SocialLoginDto, req?: any) {
    try {
      if (body.social_type == 'google') {
        const response = await this.login_with_google(body, req);
        return response;
      } else if (body.social_type == 'apple') {
        const response = await this.login_with_apple(body, req);
        return response;
      } else {
        throw new BadRequestException({ message: 'Invalid Request' });
      }
    } catch (error) {
      throw error;
    }
  }

  async login_with_google(body: SocialLoginDto, req) {
    try {
      let payload: any;
      let response = this.jwtService.decode(body.token);

      const customer = await this.stripeService.createCustomer({
        phone: response.given_name,
      });

      let data = {
        name: `${response?.given_name}`,
        email: response?.email,
        image: response?.picture,
        social_id: response?.sub,
        login_type: 'google',
        set_up_profile: true,
        device_type: body.device_type,
        is_email_verify: true,
        customer_id: customer.id,
        timeZone: body.timeZone,
      };

      if (body.type === 'customer') {
        let user = await this.model.customers.findOne({
          email: response?.email,
          is_deleted: false,
        });

        if (!user) {
          let newUser = await this.model.customers.create(data);

          this.SentWelcomeMailToCustomer(
            req,
            newUser.name,
            newUser.email,
            newUser,
          );

          let payload = { user_id: newUser._id, scope: 'customer' };
          const access_token = await this.jwtService.signAsync(payload);

          await this.model.sessions.create({
            user_id: newUser._id,
            token: access_token,
            scope: 'customer',
            fcm_token: body.fcm_token,
          });

          return {
            access_token: access_token,
            data: newUser,
          };
        } else {
          if (user.is_block === true) {
            throw new HttpException(
              {
                error_code: 'BLOCKED',
                error_description:
                  'Your account is blocked.please contact admin',
              },
              HttpStatus.BAD_REQUEST,
            );
          } else {
            payload = { user_id: user.id, scope: 'customer' };
            const access_token = await this.jwtService.signAsync(payload);

            await this.model.sessions.deleteMany({
              user_id: user._id,
            });

            await this.model.sessions.create({
              user_id: user._id,
              token: access_token,
              scope: 'customer',
              fcm_token: body.fcm_token,
            });

            return {
              access_token: access_token,
              data: user,
            };
          }
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async login_with_apple(body, req) {
    try {
      let payload: any;
      let response = this.jwtService.decode(body.token);

      const customer = await this.stripeService.createCustomer({
        phone: response?.email.split('@')[0].slice(0, 20),
      });

      let data = {
        name: response?.email.split('@')[0],
        email: response?.email,
        image: response?.picture,
        social_id: response?.sub,
        login_type: 'apple',
        set_up_profile: true,
        device_type: body.device_type,
        is_email_verify: true,
        customer_id: customer.id,
        timeZone: body.timeZone,
      };

      if (body.type === 'customer') {
        let user = await this.model.customers.findOne({
          email: response?.email,
          is_deleted: false,
        });

        if (!user) {
          let newUser = await this.model.customers.create(data);

          this.SentWelcomeMailToCustomer(
            req,
            newUser.name,
            newUser.email,
            newUser,
          );

          let payload = { user_id: newUser._id, scope: 'customer' };
          const access_token = await this.jwtService.signAsync(payload);

          await this.model.sessions.create({
            user_id: newUser._id,
            token: access_token,
            scope: 'customer',
            fcm_token: body.fcm_token,
          });

          return {
            access_token: access_token,
            data: newUser,
          };
        } else {
          if (user.is_block === true) {
            throw new HttpException(
              {
                error_code: 'BLOCKED',
                error_description:
                  'Your account is blocked.please contact admin',
              },
              HttpStatus.BAD_REQUEST,
            );
          } else {
            payload = { user_id: user.id, scope: 'customer' };
            const access_token = await this.jwtService.signAsync(payload);

            await this.model.sessions.deleteMany({
              user_id: user._id,
            });

            await this.model.sessions.create({
              user_id: user._id,
              token: access_token,
              scope: 'customer',
              fcm_token: body.fcm_token,
            });

            return {
              access_token: access_token,
              data: user,
            };
          }
        }
      } else if (body.type === 'driver') {
        let driver = await this.model.drivers.findOne({
          email: response?.email,
          is_deleted: false,
        });

        if (!driver) {
          let newDriver = await this.model.drivers.create(data);

          let payload = { user_id: newDriver._id, scope: 'driver' };
          const access_token = await this.jwtService.signAsync(payload);

          await this.model.sessions.create({
            user_id: newDriver._id,
            token: access_token,
            scope: 'driver',
            fcm_token: body.fcm_token,
          });

          return {
            access_token: access_token,
            data: newDriver,
          };
        } else {
          payload = { user_id: driver.id, scope: 'driver' };
          const access_token = await this.jwtService.signAsync(payload);

          await this.model.sessions.create({
            user_id: driver._id,
            token: access_token,
            scope: 'driver',
            fcm_token: body.fcm_token,
          });

          return {
            access_token: access_token,
            data: driver,
          };
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async generateOtp() {
    try {
      return Math.floor(1000 + Math.random() * 9000);
    } catch (error) {
      throw error;
    }
  }

  async UpdateFcmToken(id, token) {
    try {
      await this.model.sessions.updateOne(
        { user_id: id },
        { fcm_token: token },
      );
      return { message: 'update successfully' };
    } catch (error) {
      throw error;
    }
  }

  // async SentWelcomeMailToCustomer(name, email) {
  //   try {
  //     const currentDir = __dirname;
  //     const cabAppDir = path.resolve(currentDir, '../../');
  //     let file_path = path.join(
  //       __dirname,
  //       '../../dist/email-template/welcome-mail-customer.hbs',
  //     );
  //     let html = fs.readFileSync(file_path, { encoding: 'utf-8' });
  //     const template = Handlebars.compile(html);
  //     const data = {
  //       name: name,
  //     };
  //     const htmlToSend = template(data);

  //     let mailData = {
  //       to: email,
  //       subject: `Welcome to Utrav! Your Ride is Just a Tap Away 🚗`,
  //       html: htmlToSend,
  //     };

  //     await this.commonService.sendmail(
  //       mailData.to,
  //       mailData.subject,
  //       null,
  //       mailData.html,
  //     );
  //   } catch (error) {
  //     throw error;
  //   }
  // }
  async SentWelcomeMailToCustomer(req: any, name, email, user_data = null) {
    try {
      const template = await this.model.EmailTemplateModel.findOne({
        name: 'welcome-mail-customer',
      });

      const language = req
        ? this.commonService.getUserLanguage(req, user_data)
        : this.commonService.getUserLanguage(null, user_data);

      const content = template[language] || template.english;

      const compiledTemplate = Handlebars.compile(content.body);
      const htmlToSend = compiledTemplate({
        name: name,
      });

      const subject = await this.commonService.addProductName(content.subject);

      await this.commonService.sendmail(
        email,
        subject ||
        'Welcome to Utrav! Your Ride is Just a Tap Away 🚗',
        null,
        htmlToSend,
      );
    } catch (error) {
      throw error;
    }
  }

  // async SentWelcomeMailToDriver(name, email) {
  //   try {
  //     const currentDir = __dirname;
  //     const cabAppDir = path.resolve(currentDir, '../../');
  //     let file_path = path.join(
  //       __dirname,
  //       '../../dist/email-template/welcome-mail-driver.hbs',
  //     );
  //     let html = fs.readFileSync(file_path, { encoding: 'utf-8' });
  //     // Compile the template
  //     const template = Handlebars.compile(html);
  //     const data = {
  //       name: name,
  //     };
  //     const htmlToSend = template(data);
  //     let mailData = {
  //       to: email,
  //       subject: `Welcome to the Utrav Team! Start Earning Today 🚗`,
  //       html: htmlToSend,
  //     };
  //     await this.commonService.sendmail(
  //       mailData.to,
  //       mailData.subject,
  //       null,
  //       mailData.html,
  //     );
  //   } catch (error) {
  //     throw error;
  //   }
  // }

  async SentWelcomeMailToDriver(req: any, name, email, user_data = null) {
    try {
      const template = await this.model.EmailTemplateModel.findOne({
        name: 'welcome-mail-driver',
      });

      const language = req
        ? this.commonService.getUserLanguage(req, user_data)
        : this.commonService.getUserLanguage(null, user_data);

      const content = template[language] || template.english;

      const compiledTemplate = Handlebars.compile(content.body);
      const htmlToSend = compiledTemplate({
        name: name,
      });

      await this.commonService.sendmail(
        email,
        content.subject ||
        'Welcome to the Utrav Team! Start Earning Today 🚗',
        null,
        htmlToSend,
      );
    } catch (error) {
      throw error;
    }
  }
}
