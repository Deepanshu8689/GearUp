import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import * as SMTPTransport from 'nodemailer-smtp-transport';
import * as nodemailer from 'nodemailer';
import axios from 'axios';
import { DbService } from 'src/db/db.service';
import * as admin from 'firebase-admin';
import {
  Booking,
  BookingStatus,
  BookingType,
  CommissionType,
  RequestedBy,
} from 'src/booking/schema/booking.schema';
import * as twillio from 'twilio';
const Razorpay = require('razorpay');
import { SendMailClient } from 'zeptomail';
import Stripe from 'stripe';
import * as moment from 'moment';
import * as path from 'path';
import * as fs from 'fs';
import * as Handlebars from 'handlebars';
import { StripeService } from './helpers/stripe.service';
import { RazorpayService } from './helpers/razorpay-helper.service';
import {
  ride_status,
  ServiceType,
  status,
} from 'src/driver/schema/driver.schema';
import { Phase } from 'src/driver/schema/location-logs.schema';
import mongoose from 'mongoose';
import { SubscriptionType } from 'src/payout-subscription/schema/Subscription.schema';
import { CommissionUnit } from 'src/vehicle/schema/vehicle.schema';
import * as polyline from '@mapbox/polyline';
import * as AWS from 'aws-sdk';
import { BookingAggregation } from 'src/booking/booking.aggregation';
import puppeteer from 'puppeteer';
import {
  AirportChargesPayout,
  DriverGstPayout,
  PayoutType,
  ServiceTypeForDrivers,
} from 'src/configuration/schema/app-configuration.schema';
import * as mime from 'mime';
import { spawn } from 'child_process';
import { LocationType } from 'src/service-location/schema/services-area.schema';
import { CentralPointStatus } from 'src/service-area/schema/services-area.schema';
import { CashfreeService } from './helpers/cashfree-helper.service';
import { Types } from 'mongoose';
import { BillingDuration } from 'src/company/schema/company.schema';
import { Payment_type } from 'src/payment/schema/payment.schema';
import { InvoiceStatus } from 'src/company/schema/invoice.schema';
import { WebSocketServer, WebSocketGateway } from '@nestjs/websockets';
import { Server } from 'socket.io';
import { PaymentType } from 'src/payment/dto/payment.dto';

const databaseConfig = process.env.DB_URL;

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
@Injectable()
export class CommonService {
  @WebSocketServer()
  server: Server;

  private transporter;
  private fcm;
  // private readonly auth = {
  //   username: process.env.RAZORPAY_KEY_ID,
  //   password: process.env.RAZORPAY_KEY_SECRET,
  // };

  private readonly authKey = process.env.MSG91_AUTH_KEY;
  private readonly senderId = process.env.MSG91_SENDER_ID;
  private readonly templateId = process.env.MSG91_TEMPLATE_ID;

  private client: SendMailClient;
  private bucketName: string;
  private s3: AWS.S3;

  constructor(
    private readonly stripeService: StripeService,
    private readonly razorpayService: RazorpayService,
    private readonly cashfreeService: CashfreeService,
    private readonly bookingAggregation: BookingAggregation,
    private readonly model: DbService,
    @Inject('FIREBASE_ADMIN') private readonly firebaseAdmin: admin.app.App,
  ) {
    this.initializeTransporter();

    const awsConfig = new AWS.Config({
      s3ForcePathStyle: true,
      signatureVersion: 'v4',
      region: process.env.DO_REGION,
      credentials: {
        accessKeyId: process.env.DO_ACCESS_KEY,
        secretAccessKey: process.env.DO_SECRET_ACCESS_KEY,
      },
    } as AWS.ConfigurationOptions);
    (awsConfig as any).endpoint = process.env.DO_ENDPOINT;
    this.s3 = new AWS.S3(awsConfig);

    const url = process.env.ZEPTOMAIL_URL;
    const token = process.env.ZEPTOMAIL_TOKEN;

    console.log('url', url);
    console.log('token', token);

    this.client = new SendMailClient({ url, token });

    this.bucketName = process.env.BUCKET_NAME;

    // this.getPaymentAuth();
  }

  // this.fcm = new FCM(process.env.FCM_SERVER_KEY);

  async initializeTransporter() {
    // Fetch the configuration data from the database
    const config = await this.model.appConfiguration.findOne();

    // Extract the necessary information

    this.transporter = nodemailer.createTransport(
      SMTPTransport({
        service: 'Gmail',
        auth: {
          user: process.env.NODEMAILER_MAIL,
          pass: process.env.NODEMAILER_PASSWORD,
        },
      }),
    );
  }

  async generateOtp() {
    try {
      return Math.floor(1000 + Math.random() * 9000);
    } catch (error) {
      throw error;
    }
  }

  getUserLanguage(req: any = null, user: any = null): string {
    const supportedLanguages = ['english', 'hindi', 'french', 'spanish', 'kannada', 'tamil', 'telugu', 'marathi', 'odia', 'bengali', 'malayalam', 'gujarati', 'punjabi', 'assamese', 'kanada'];
    let language = 'english';

    if (
      user?.preferred_language &&
      supportedLanguages.includes(user.preferred_language)
    ) {
      language = user.preferred_language;
    } else if (
      req?.headers?.language &&
      supportedLanguages.includes(req.headers.language)
    ) {
      language = req.headers.language;
    }

    return language;
  }

  async isServiceArea(lat: string, lng: string) {
    const config = await this.model.appConfiguration.findOne();

    if (!config.use_service_area) {
      return {
        is_service_area: true,
        service_area: null
      }
    }

    const serviceArea = await this.model.ServiceLocation.findOne({
      type: LocationType.POLYGON,
      status: CentralPointStatus.ACTIVE,
      location: {
        $geoIntersects: {
          $geometry: {
            type: 'Point',
            coordinates: [parseFloat(lng), parseFloat(lat)],
          },
        },
      },
    });

    const query = {
      type: LocationType.POLYGON,
      status: CentralPointStatus.ACTIVE,
      location: {
        $geoIntersects: {
          $geometry: {
            type: 'Point',
            coordinates: [parseFloat(lng), parseFloat(lat)],
          },
        },
      },
    };

    console.log('serviceArea', serviceArea);
    console.log('query', query);

    if (serviceArea) {
      return {
        is_service_area: true,
        service_area: serviceArea
      }
    }

    return {
      is_service_area: false,
      service_area: null
    }

  }

  getPrefferedCurrencySymbol(currency) {
    let currency_symbol = '$';
    if (currency === 'USD') {
      currency_symbol = '$';
    } else if (currency === 'EUR') {
      currency_symbol = '€';
    } else if (currency === 'GBP') {
      currency_symbol = '£';
    } else if (currency === 'INR') {
      currency_symbol = '₹';
    } else if (currency === 'AUD') {
      currency_symbol = '$';
    }
    return currency_symbol;
  }

  async getReciept(id: string, timezone?: string) {
    let data_to_aggregate: any = [
      await this.bookingAggregation.match(id),
      await this.bookingAggregation.bookingReviewLookup(),
      await this.bookingAggregation.customerNameLookup(),
      await this.bookingAggregation.customer_unwind(),
      await this.bookingAggregation.dispatcherNameLookup(),
      await this.bookingAggregation.dispatcher_unwind(),
      await this.bookingAggregation.AssignedNameLookup(),
      await this.bookingAggregation.Assigned_unwind(),
      await this.bookingAggregation.driverNameLookup(),
      await this.bookingAggregation.driver_unwind(),
      await this.bookingAggregation.vehicleNameLookup(),
      await this.bookingAggregation.vehicle_unwind(),
      await this.bookingAggregation.vehicleTypeLookup(),
      await this.bookingAggregation.CouponDetailLookup(),
    ];

    let data: any = await this.model.booking.aggregate(data_to_aggregate);

    const config = await this.model.appConfiguration.findOne({});
    const currency_symbol =
      this.getPrefferedCurrencySymbol(config?.currency) || '$';

    data = data?.[0];

    if (!data) {
      throw new HttpException('Booking not found', HttpStatus.NOT_FOUND);
    }

    const template = await this.model.EmailTemplateModel.findOne({
      name: 'booking-reciept',
    });

    const language = this.getUserLanguage(null, data.customer_id);
    const content = template[language] || template.english;

    const compiledTemplate = Handlebars.compile(content.body);

    const html = compiledTemplate({
      ...data,
      gst: data?.gst?.toFixed(2),
      currency_symbol: currency_symbol || '₹',
      requested_by: data?.requested_by
        ? data.requested_by.charAt(0).toUpperCase() + data.requested_by.slice(1)
        : 'Customer',
      created_at: moment(data.created_at)
        .tz(timezone || data?.customer_id?.timeZone || 'Asia/Kolkata')
        .format('DD MMM YYYY h:mm A'),
      payment_status: data.payment_confirmed ? 'Paid' : 'Pending',
      driver_name: data.driver_id?.name,
      vehicle_type: data.vehicle_id?.[0]?.vehicle_type,
      vehicle_number: data.vehicleDetail_id?.number,
      vehicle_model: data.vehicleDetail_id?.model,
      customer_name: data?.customer_id?.name || data?.guest_name,
      payment_method:
        data?.payment_method?.charAt(0)?.toUpperCase() +
        data?.payment_method?.slice(1),
      created_by: data?.requested_by
        ? data.requested_by.charAt(0).toUpperCase() + data.requested_by.slice(1)
        : 'Customer',
      routeUrl: data?.routeUrl || null,
    });

    const browser = await puppeteer.launch({
      headless: true,
      executablePath: '/usr/bin/google-chrome',
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '0mm', bottom: '0mm' },
    });

    await browser.close();

    const pdfFile = { mimetype: 'application/pdf' };
    const key = `receipt-${data._id}.pdf`;

    const uploadResult: any = await this.uploadImage(
      key,
      pdfFile,
      Buffer.from(pdfBuffer),
    );

    this.sendmail(
      data?.customer_id?.email,
      'Your ride receipt | Utrav',
      'Below is your ride reciept of recent ride with Utrav.',
      `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 600px; margin: auto; padding: 20px; background: #f7f7f7; border-radius: 8px;">
        <div style="background: #ffffff; padding: 25px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
          <h2 style="color: #333; margin-bottom: 10px;">Ride Receipt</h2>
          <p style="font-size: 15px; color: #555;">
            Hi <strong>${data?.customer_id?.name}</strong>,
          </p>
          <p style="font-size: 15px; color: #555;">
            Thank you for riding with <strong>Utrav</strong>.
            Below is the link to download your ride receipt for the recent trip.
          </p>
          <div style="margin: 25px 0; text-align: center;">
            <a href="${uploadResult?.Location}"
              style="
                background: #007bff;
                color: #fff;
                padding: 12px 20px;
                text-decoration: none;
                border-radius: 5px;
                font-size: 15px;
                display: inline-block;
              ">
              Download Receipt
            </a>
          </div>
          <p style="font-size: 15px; color: #555;">
            We appreciate your trust in us.
            If you have any questions, feel free to reply to this email.
          </p>
          <p style="margin-top: 30px; font-size: 15px; color: #333;">
            Best Regards,<br/>
            <strong>Utrav Team</strong>
          </p>
        </div>
      </div>
    `,
    );

    return {
      message: 'Receipt sent successfully.',
    };
  }

  async gen_backup_name() {
    try {
      let db_name = process.env.DB_NAME;
      let current_millis = moment().format('x');
      let name = `${db_name}_${current_millis}_db_backup`;
      return name;
    } catch (err) {
      throw err;
    }
  }

  async getVehicleDetailsIdForSalariedDriver(
    vehicle_type: string,
    bookingTime: number,
    driverId: string,
  ) {
    try {
      const vehicleDetails = await this.model.vehicle_detail.find({
        status: 'active',
        vehicle_id: vehicle_type,
      });

      const vehicleDetailsIds = vehicleDetails.map((v) => v._id);

      const assignments = await this.model.VehicleAssignment.find({
        driver_id: driverId,
        isActive: true,
        isDeleted: false,
        vehicle_detail_id: { $in: vehicleDetailsIds },
      });

      const driver = await this.model.drivers.findById(driverId);

      for (const a of assignments) {
        let isAvailable = false;

        switch (a.assignment_type) {
          case 'permanent':
            isAvailable = true;
            break;

          case 'time_slot':
            const bm = moment(bookingTime)?.tz(
              driver?.timeZone || 'Asia/Kolkata',
            );
            const currentMinutes = bm.hours() * 60 + bm.minutes();

            const [sh, sm] = a.start_time.split(':').map(Number);
            const [eh, em] = a.end_time.split(':').map(Number);
            const startMinutes = sh * 60 + sm;
            const endMinutes = eh * 60 + em;
            if (startMinutes <= endMinutes) {
              isAvailable =
                currentMinutes >= startMinutes && currentMinutes <= endMinutes;
            } else {
              isAvailable =
                currentMinutes >= startMinutes || currentMinutes <= endMinutes;
            }
            break;

          case 'week_days':
            const day = moment(bookingTime)
              ?.tz(driver?.timeZone || 'Asia/Kolkata')
              .format('dddd')
              .toUpperCase();
            console.log('day---->', day);
            const rule = a.weekdays.find((w) => w.day === day);
            console.log('rule---->', rule);
            if (rule) {
              const timeSlots = this.normalizeTimeSlots(rule.time_slots);
              console.log('timeSlots---->', timeSlots);
              for (let slot of timeSlots) {
                let s = moment(slot.start_time, 'HH:mm').valueOf();
                let e = moment(slot.end_time, 'HH:mm').valueOf();
                if (
                  moment(bookingTime)
                    ?.tz(driver?.timeZone || 'Asia/Kolkata')
                    .valueOf() >= s &&
                  moment(bookingTime)
                    ?.tz(driver?.timeZone || 'Asia/Kolkata')
                    .valueOf() <= e
                ) {
                  isAvailable = true;
                  break;
                }
              }
            }
            break;

          case 'date_range':
            const startDt = moment(a.start_date_time)
              ?.tz(driver?.timeZone || 'Asia/Kolkata')
              .valueOf();
            const endDt = moment(a.end_date_time)
              ?.tz(driver?.timeZone || 'Asia/Kolkata')
              .valueOf();
            if (
              moment(bookingTime)
                ?.tz(driver?.timeZone || 'Asia/Kolkata')
                .valueOf() >= startDt &&
              moment(bookingTime)
                ?.tz(driver?.timeZone || 'Asia/Kolkata')
                .valueOf() <= endDt
            )
              isAvailable = true;
            break;
        }

        if (isAvailable) {
          return a.vehicle_detail_id;
        }
      }

      return null;
    } catch (error) { }
  }

  async create_backup(backup_name: string, gzip: boolean) {
    return new Promise((resolve, reject) => {
      try {
        let dump_path = path.resolve(__dirname, `../db_backups/${backup_name}`);
        let URI = databaseConfig;
        let backup_db = spawn('mongodump', [
          '--uri',
          URI,
          `--archive=${dump_path}`,
          '--gzip',
        ]);
        backup_db.stdout.on('data', (data) => { });
        backup_db.stderr.on('data', (data) => { });
        backup_db.on('exit', (code) => {
          if (code === 0) {
            ////  ////console.log("backup_file_created...")
            ////  ////console.log('Child process executed successfully');
            return resolve('BACKUP_CREATED');
          } else {
            ////  ////console.log("error while creating backup file...")
            console.error(`Child process exited with code ${code}`);
            return resolve(null);
          }
        });
      } catch (err) {
        return resolve(null);
      }
    });
  }

  async upload_file_to_spaces(params: any) {
    return new Promise((resolve, reject) => {
      try {
        this.s3.upload(params, (err: any, data: any) => {
          if (err) {
            console.error('uploading error', err);
          } else {
            console.error('uploading sucessfull', data);
            return resolve(data);
          }
        });
      } catch (err) {
        return reject(err);
      }
    });
  }

  async backup_using_cron() {
    try {
      let name: any = await this.gen_backup_name();
      let file_name = `${name}.gz`;
      let gen_backup = await this.create_backup(file_name, true);
      if (gen_backup == 'BACKUP_CREATED') {
        // fetch file from folder
        let fetch_file = path.resolve(__dirname, `../db_backups/${file_name}`);
        // check file type
        let mime_type = await mime.lookup(fetch_file);
        // read file
        let read_file = fs.readFileSync(fetch_file);
        let params = {
          Bucket: this.bucketName,
          Key: `backup/${file_name}`,
          ACL: 'public-read',
          Body: read_file,
          ContentType: mime_type,
        };
        let upload_file: any = await this.upload_file_to_spaces(params);
        let { Location } = upload_file;
        console.log(Location);
        if (Location != undefined) {
          // remove file from local
          fs.unlinkSync(fetch_file);
          let response = await this.save_backup_logs(name, file_name);
          return response;
        } else {
          throw new HttpException(
            'BACKUP_UPLOAD_FAILED',
            HttpStatus.BAD_REQUEST,
          );
        }
      } else {
        throw new HttpException('BACKUP_UPLOAD_FAILED', HttpStatus.BAD_REQUEST);
      }
    } catch (err) {
      throw err;
    }
  }

  save_backup_logs = async (name: string, location: string) => {
    try {
      console.log(location);
      let current_date = moment().format('DD-MM-YYYY');
      let set_data = {
        name: name,
        date: current_date,
        file_url: location,
        created_at: moment().utc().valueOf(),
      };
      let response = await this.model.Backup.create(set_data);
      return response;
    } catch (err) {
      throw err;
    }
  };

  async transferImmediatePayout(bookingId: string) {
    const bookingData = await this.model.booking.findById(bookingId).lean();
    const driverData = await this.model.drivers
      .findById(bookingData.driver_id)
      .lean();
    const driverBankData = await this.model.banks.findOne({
      driver_id: driverData._id,
    });

    const payoutData = await this.calculateDriverPayoutData(
      driverData._id?.toString(),
    );

    const {
      payments,
      finalReferralAmount,
      numberOfTrips,
      totalBaseFare,
      totalTip,
      totalToll,
      totalCommissionAmount,
      totalEarningAmount,
      totalCashEarning,
      netPayout,
      driverOwes,
      pendingSubmitCash,
    } = payoutData;

    // --------- Driver owes money (cash > payout) ---------
    if (driverOwes) {
      await this.model.drivers.updateOne(
        { _id: driverData._id },
        {
          pending_submit_cash: pendingSubmitCash,
          status: 'offline',
          pending_submit_cash_upated_at: Date.now(),
        },
      );

      this.sent_email_driver_for_pay_Commision(
        driverData,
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
          driver_id: driverData._id,
          wallet_type: 'from_driver_refer',
          amount: finalReferralAmount,
          status: 'deduct',
          created_at: Date.now(),
          updated_at: Date.now(),
        });
      }

      // Mark payouts as completed (due)
      for (const p of payments) {
        await this.model.payments.updateOne(
          { _id: p._id },
          {
            payout_to_driver: 'completed',
            pending_amount_status: 'due',
            payout_initiated: Date.now(),
          },
        );
      }

      return { status: 'driver_owes', pendingSubmitCash };
    }
    console.log('DriverBankData ---->', driverBankData);

    // --------- Driver should be paid ---------
    if (!driverBankData) return;

    console.log('Netpayout ---->', netPayout);

    const transfer = await this.transferMoneyToDriver(
      netPayout,
      driverBankData.account_id,
    );

    console.log('Transfer ---->', transfer);

    if (!transfer) return;

    this.sent_payout_email(
      payments,
      driverData,
      totalEarningAmount,
      numberOfTrips,
      totalBaseFare,
      totalTip,
      totalToll,
      totalCommissionAmount,
      totalCashEarning,
      netPayout,
      driverBankData.account_number,
    );

    if (finalReferralAmount > 0) {
      await this.model.wallet.create({
        driver_id: driverData._id,
        wallet_type: 'from_driver_refer',
        amount: finalReferralAmount,
        status: 'deduct',
        created_at: Date.now(),
        updated_at: Date.now(),
      });
    }

    for (const p of payments) {
      await this.model.payments.updateOne(
        { _id: p._id },
        {
          payout_to_driver: 'completed',
          pending_amount_status: 'no_due',
          payout_initiated: Date.now(),
        },
      );
    }

    console.log({ status: 'paid', amount: netPayout });

    return { status: 'paid', amount: netPayout };
  }

  async calculateFare(booking: any) {
    let total_amount = Number(booking.total_amount);
    let admin_commission_amount = Number(booking?.admin_amount || 0);
    let commission_gst = Number(booking.commission_gst_amount || 0);
    let payout_gst = Number(booking.payout_gst_amount || 0);
    let app_commission = Number(booking.app_commission || 0);
    let commission_type = booking?.commission_type;
    let payout_amount = Number(booking?.payout_amount || 0);
    let city_fees = Number(booking.city_fees || 0);
    let insurance_fees = Number(booking.insurance_fees || 0);
    let infrastructure_fees = Number(booking.infrastructure_fees || 0);
    let commissionable_amount = 0;
    let payoutTo = 'driver';
    let isPass = commission_type === CommissionType.Pass;

    const driver = await this.model.drivers.findOne({ _id: booking.driver_id });
    let payoutOwnerId = driver?._id;

    // fleet driver --- [need to payout amount to fleet]
    if (driver?.fleet_id) {
      const fleet = await this.model.Fleet.findOne({ _id: driver.fleet_id });

      const checkHaveActiveSubscription = await this.checkFleetHasAcivePass(
        driver?.fleet_id,
      );

      payoutTo = 'fleet';
      payoutOwnerId = fleet?._id;

      console.log('Fleet ---->', fleet);
      console.log('Driver ---->', driver);

      if (booking?.request_type === 'intercity') {
        admin_commission_amount =
          (commissionable_amount *
            (Number(booking?.intercity_commision_percentage) ||
              Number(booking?.commission_percentage) ||
              0)) /
          100;
      } else {
        admin_commission_amount =
          (commissionable_amount *
            Number(booking?.commission_percentage || 0)) /
          100;
      }

      admin_commission_amount =
        admin_commission_amount +
        app_commission +
        city_fees +
        insurance_fees +
        infrastructure_fees;

      payout_amount =
        total_amount - admin_commission_amount - commission_gst - payout_gst;

      if (checkHaveActiveSubscription?.isAvailable) {
        this.updateFleetPassUsage(checkHaveActiveSubscription?.pass);
        admin_commission_amount = 0;
        commission_type = 'pass';
        payout_amount = total_amount;
        isPass = true;
      }
    }

    // admin driver --- [need to payout amount to driver]
    else {
      const checkHaveActiveSubscription =
        await this.checkHaveActiveSubscription(booking.driver_id);

      const config = await this.model.appConfiguration.findOne({});

      if (config?.airport_charges_payout === AirportChargesPayout.ADMIN) {
        commissionable_amount =
          commissionable_amount -
          Number(booking?.airport_pickup_charges || 0) -
          Number(booking?.airport_drop_charges || 0);
      }

      if (driver?.driver_service_type === 'salaried') {
        admin_commission_amount = total_amount - commission_gst - payout_gst;

        console.log(
          'AdminCommissionAmountSalaried ---->',
          admin_commission_amount,
        );

        console.log('admin_commission_amount', admin_commission_amount);
        console.log('commissionable_amount', commissionable_amount);
        console.log('payout_amount', payout_amount);
        console.log('commission_gst', commission_gst);
        console.log('payout_gst', payout_gst);
        console.log('app_commission', app_commission);
        console.log('city_fees', city_fees);
        console.log('insurance_fees', insurance_fees);
        console.log('infrastructure_fees', infrastructure_fees);
        console.log('payoutTo', payoutTo);
        console.log('payoutOwnerId', payoutOwnerId);

        this.changeServiceTypeForSingleDriver(driver?._id?.toString());

        return {
          admin_commission_amount,
          commission_type,
          payout_amount,
          commission_gst,
          payout_gst,
          app_commission,
          city_fees,
          insurance_fees,
          infrastructure_fees,
          commissionable_amount,
          payoutTo,
          payoutOwnerId,
          isPass,
        };
      } else {
        if (booking?.request_type === 'intercity') {
          admin_commission_amount =
            (commissionable_amount *
              (Number(booking?.intercity_commision_percentage) ||
                Number(booking?.commission_percentage) ||
                0)) /
            100;
        } else {
          admin_commission_amount =
            (commissionable_amount *
              Number(booking?.commission_percentage || 0)) /
            100;
        }
      }

      admin_commission_amount =
        admin_commission_amount +
        app_commission +
        city_fees +
        insurance_fees +
        infrastructure_fees;

      payout_amount =
        total_amount - admin_commission_amount - commission_gst - payout_gst;

      if (checkHaveActiveSubscription?.isAvailable) {
        this.updatePassUsage(checkHaveActiveSubscription?.subscription);
        admin_commission_amount = 0;
        commission_type = 'pass';
        payout_amount = total_amount;
        isPass = true;
      }
    }

    console.log('admin_commission_amount', admin_commission_amount);
    console.log('commissionable_amount', commissionable_amount);
    console.log('payout_amount', payout_amount);
    console.log('commission_gst', commission_gst);
    console.log('payout_gst', payout_gst);
    console.log('app_commission', app_commission);
    console.log('city_fees', city_fees);
    console.log('insurance_fees', insurance_fees);
    console.log('infrastructure_fees', infrastructure_fees);
    console.log('payoutTo', payoutTo);
    console.log('payoutOwnerId', payoutOwnerId);

    this.changeServiceTypeForSingleDriver(driver?._id?.toString());

    return {
      admin_commission_amount,
      commission_type,
      payout_amount,
      commission_gst,
      payout_gst,
      app_commission,
      city_fees,
      insurance_fees,
      infrastructure_fees,
      commissionable_amount,
      payoutTo,
      payoutOwnerId,
      isPass,
    };
  }

  async newCalculatePayout(booking: any, isRideCompleted = true) {

    const config = await this.model.appConfiguration.findOne({});

    let total_amount = Number(booking.total_amount);
    let admin_commission_amount = Number(booking?.admin_amount || 0);
    let commission_gst = Number(booking.commission_gst_amount || 0);
    let payout_gst = Number(booking.payout_gst_amount || 0);
    let payout_amount = Number(booking?.payout_amount || 0);
    let city_fees = Number(booking.city_fees || 0);
    let insurance_fees = Number(booking.insurance_fees || 0);
    let infrastructure_fees = Number(booking.infrastructure_fees || 0);
    const tollCharges = Number(booking?.toll_charges || 0);
    let commissionPercentage = Number(booking?.commission_percentage || 0);
    let taxAmountForAdmin = 0;
    let taxAmountForDriver = 0;

    // check is driver a fleet or Utrav driver
    const driver = await this.model.drivers.findOne({ _id: booking.driver_id });
    const isFleetDriver = driver?.fleet_id ? true : false;
    let payoutTo = isFleetDriver ? 'fleet' : 'driver';
    let payoutOwnerId = isFleetDriver ? driver?.fleet_id : driver?._id;
    const basicTripAmount = Number(booking?.basic_trip_amount || 0);
    let isPass = booking?.commission_type === CommissionType.Pass;

    if (isFleetDriver) {
      const fleet = await this.model.Fleet.findOne({ _id: driver?.fleet_id });
      commissionPercentage = Number(fleet?.commission_percentage || 0);
    }

    const adminCommissionOnBaseFare = this.getAdminCommissionAmountOnBaseFare(
      booking,
      isPass,
      commissionPercentage
    );
    commission_gst =
      adminCommissionOnBaseFare *
      (Number(config?.tax?.commission_tax_percentage || 0) / 100);

    const payoutAmount = basicTripAmount - adminCommissionOnBaseFare;
    payout_gst =
      payoutAmount * (Number(config?.tax?.payout_tax_percentage || 0) / 100);

    if (booking?.payment_method === PaymentType.Cash) {
      payout_gst = 0;
      commission_gst = 0;
    }

    // if driver is a Utrav's salaried driver
    const isSalaried =
      driver?.driver_service_type === ServiceType.SALARIED && !isFleetDriver;
    if (isSalaried) {
      admin_commission_amount = total_amount;
      payout_amount = 0;
    } else {
      console.log({
        adminCommissionOnBaseFare,
        commission_gst,
        insurance_fees,
        city_fees,
        airportPickup: Number(booking?.airport_pickup_charges || 0),
        airportDrop: Number(booking?.airport_drop_charges || 0)
      })
      admin_commission_amount = (adminCommissionOnBaseFare + commission_gst + insurance_fees + city_fees) + Number(driver?.cancellation_charges || 0);
      payout_amount = (payoutAmount + tollCharges) - Number(driver?.cancellation_charges || 0);
      taxAmountForAdmin = commission_gst;

      // check for airport charges payout
      switch (config?.airport_charges_payout) {
        case AirportChargesPayout.ADMIN:
          admin_commission_amount +=
            Number(booking?.airport_pickup_charges || 0) +
            Number(booking?.airport_drop_charges || 0);
          break;

        case AirportChargesPayout.DRIVER:
          payout_amount +=
            Number(booking?.airport_pickup_charges || 0) +
            Number(booking?.airport_drop_charges || 0);
          break;
      }

      // check for driver gst payout
      switch (config?.driver_gst_payout) {
        case DriverGstPayout.ADMIN:
          admin_commission_amount += payout_gst;
          taxAmountForAdmin += payout_gst;
          break;

        case DriverGstPayout.DRIVER:
          payout_amount += payout_gst;
          taxAmountForDriver += payout_gst;
          break;
      }
    }

    console.log("admin_commission_amount-----", admin_commission_amount)
    console.log("payout_amount-----", payout_amount)
    console.log("driver?.cancellation_charges-----", driver?.cancellation_charges)



    if (isRideCompleted) {
      this.changeServiceTypeForSingleDriver(driver?._id?.toString());
    }

    return {
      admin_commission_amount,
      commission_type: booking?.commission_type,
      payout_amount,
      commission_gst,
      payout_gst,
      city_fees,
      insurance_fees,
      infrastructure_fees,
      payoutTo,
      payoutOwnerId,
      isPass,
      isSalaried,
      taxAmountForAdmin,
      taxAmountForDriver,
    };
  }

  private getAdminCommissionAmountOnBaseFare(booking: any, isPass: boolean, commissionPercentage: number) {
    const basicTripAmount = Number(booking?.basic_trip_amount || 0);
    const infrastructureFees = Number(booking.infrastructure_fees || 0);
    const appCommission = Number(booking?.app_commission || 0);
    const baseFareToBeSplited =
      basicTripAmount - infrastructureFees - appCommission;

    console.log({
      basicTripAmount,
      infrastructureFees,
      appCommission,
      baseFareToBeSplited,
    });

    if (isPass) {
      return infrastructureFees + appCommission;
    }

    const commissionAmount =
      (baseFareToBeSplited * commissionPercentage) / 100;

    return commissionAmount + infrastructureFees + appCommission;
  }

  async newHandleUpdateDistanceTravelled(ongoingBooking: any) {
    try {
      const { booking, driver, customer_socket_id } = ongoingBooking;

      if (booking?.ride_status !== 'start_ride') return;

      const driverData = await this.model.drivers.findById(booking.driver_id);

      const totalDistanceTravelled =
        await this.calculateDriverTravelledDistance(driverData);

      // Rental usage
      const {
        baseFee,
        extraKmsTravelled,
        extraHoursTravelled,
        totalHoursTravelled,
        extraHoursAmount,
        extraKmsAmount,
        addOnKms
      } = this.calculateRentalUsage(booking, totalDistanceTravelled);

      // Pricing + GST
      const pricing = await this.calculateTotalBookingAmount(
        baseFee +
        Number(booking.surcharge_amount || 0) +
        Number(booking.waiting_charge || 0),
        booking,
        totalDistanceTravelled,
        addOnKms
      );


      // Drop location
      const dropOffPlaceName = await this.getPlaceNameByCoords(
        driver.latitude,
        driver.longitude,
      );

      // Update booking
      const bookingData = {
        base_fee: Number(baseFee.toFixed(2)),
        total_amount: pricing.total_amount,

        extra_kms: Number(extraKmsTravelled.toFixed(2)),
        extra_hours: Number(extraHoursTravelled.toFixed(2)),

        total_distance_covered: Number(totalDistanceTravelled.toFixed(2)),
        total_hours: totalHoursTravelled,

        gst: pricing.payout_gst_amount + pricing.commission_gst_amount,
        commission_gst_amount: pricing.commission_gst_amount,
        payout_gst_amount: pricing.payout_gst_amount,
        app_commission: pricing.app_commission,

        extra_hours_amount: Number(extraHoursAmount?.toFixed(2)),
        extra_kms_amount: Number(extraKmsAmount?.toFixed(2)),
        add_up_kms: Number(addOnKms?.toFixed(2)),

        drop_address: dropOffPlaceName,
        drop_lat: driver.latitude,
        drop_long: driver.longitude,
        toll_price: Number(booking.toll_amount || 0),
      };

      const updatedBooking = await this.model.booking
        .findByIdAndUpdate(booking._id, { $set: bookingData }, { new: true })
        .lean();

      this.server.to(customer_socket_id).emit('booking_update', updatedBooking);
      this.server.to(driver.socket_id).emit('booking_update', updatedBooking);
    } catch (error) {
      console.error('Error updating booking amount', error);
    }
  }

  async calculateTotalBookingAmount(base_fee, booking, totalDistanceTravelled, addOnKms) {
    const config = await this.model.appConfiguration.findOne({});
    const driverGstPct = Number(config?.tax?.payout_tax_percentage) || 0;
    const appGstPct = Number(config?.tax?.commission_tax_percentage) || 0;
    const driverBaseAmount = base_fee;
    // Platform commission
    const platformCommission = this.calculatePlatformCommission(
      driverBaseAmount,
      {
        app_commission_value: booking?.app_commission_value || 0,
        app_commission_unit: booking?.app_commission_unit || 'percentage',
      },
    );
    const commission_fee_percent = Number(booking?.commission_percentage) || 0;
    const commission = (driverBaseAmount * commission_fee_percent) / 100;
    // App earnings before GST
    const appEarningBeforeGst =
      platformCommission +
      Number(booking?.infrastructure_fees || 0) +
      commission;
    // Driver payout before GST
    const driverPayout = driverBaseAmount - commission;
    // GST calculations
    const payout_gst_amount = driverPayout * (driverGstPct / 100);
    const commission_gst_amount = appEarningBeforeGst * (appGstPct / 100);
    const basic_trip_amount =
      base_fee + platformCommission + Number(booking?.infrastructure_fees || 0);
    // calculate the insurance fees for at least kms limit and if exceeds limit calculate for total distance
    const insuranceFees = Math.max((Number(booking?.kms_limit || 0) + Number(addOnKms || 0)), Number(totalDistanceTravelled || 0)) * Number(booking?.insurance_fees_multiplier || 0);
    const totalAmountWithoutVariables =
      Number(booking?.total_amount || 0) -
      Number(booking?.basic_trip_amount || 0) -
      Number(booking?.payout_gst_amount || 0) -
      Number(booking?.commission_gst_amount || 0) -
      Number(booking?.insurance_fees || 0);
    // Final customer amount
    const total_amount =
      totalAmountWithoutVariables +
      basic_trip_amount +
      payout_gst_amount +
      insuranceFees +
      commission_gst_amount;
    return {
      driver_amount: Number(driverPayout.toFixed(2)),
      app_amount: Number(appEarningBeforeGst.toFixed(2)),
      basic_trip_amount: Number(basic_trip_amount.toFixed(2)),
      payout_gst_amount: Number(payout_gst_amount.toFixed(2)),
      commission_gst_amount: Number(commission_gst_amount.toFixed(2)),
      app_commission: Number(platformCommission.toFixed(2)),
      total_amount: Number(total_amount.toFixed(2)),
      insurance_fees: Number(insuranceFees.toFixed(2))
    };
  }

  calculateRentalUsage(booking: any, totalDistance: number) {
    const maxKmsPerHour = Number(booking.hourly_max_km) || 0;
    const perHourRate = Number(booking.hourly_rate) || 0;
    const extraKmsRate = Number(booking.hourly_km_rate) || 0;
    let extraKmsAmount = 0;
    let extraHoursAmount = 0;
    const totalHoursTravelled = Math.ceil(
      (Date.now() - booking.start_ride_at) / 3600000,
    );
    let extraHoursTravelled = 0;
    let extraKmsTravelled = 0;
    let addOnKms = 0;
    const allowedHours = booking.total_rental_hours;
    if (totalHoursTravelled > allowedHours) {
      extraHoursTravelled = totalHoursTravelled - allowedHours;
      addOnKms = extraHoursTravelled * maxKmsPerHour;
    }
    const kmsLimit =
      maxKmsPerHour * Math.max(totalHoursTravelled, allowedHours);
    if (totalDistance > kmsLimit) {
      extraKmsTravelled = totalDistance - kmsLimit;
    }
    if (extraHoursTravelled > 0) {
      extraHoursAmount = extraHoursTravelled * perHourRate;
    }
    if (extraKmsTravelled > 0) {
      extraKmsAmount = extraKmsTravelled * extraKmsRate;
    }
    const baseFee =
      perHourRate * Math.max(totalHoursTravelled, allowedHours) +
      extraKmsAmount;
    return {
      totalHoursTravelled,
      extraHoursTravelled,
      extraKmsTravelled,
      baseFee,
      extraHoursAmount,
      extraKmsAmount,
      addOnKms
    };
  }

  async isDriverHaveActiveVehicle(driverId: string): Promise<any> {
    const driver = await this.model.drivers.findById(driverId);
    if (!driver) return null;

    const tz = driver.timeZone || 'Asia/Kolkata';
    const now = moment().tz(tz);

    const serviceType = driver.driver_service_type;

    /* ------------------------------------------------------------------
     * 1️⃣ FREELANCE DRIVER
     * ------------------------------------------------------------------ */
    if (serviceType === 'freelance') {
      const vehicleDetail = await this.model.vehicle_detail.findOne({
        driver_id: driver._id,
        status: 'active',
      });

      return vehicleDetail;
    }

    /* ------------------------------------------------------------------
     * 2️⃣ SALARIED DRIVER
     * ------------------------------------------------------------------ */
    const assignments = await this.model.VehicleAssignment.find({
      driver_id: driver._id,
      isActive: true,
      isDeleted: false,
    });

    if (!assignments.length) return null;

    let activeVehicleDetailId: Types.ObjectId | null = null;

    for (const a of assignments) {
      let isAvailable = false;

      switch (a.assignment_type) {
        case 'permanent':
          isAvailable = true;
          break;

        case 'time_slot': {
          const currentMins = now.hours() * 60 + now.minutes();

          const [sh, sm] = a.start_time.split(':').map(Number);
          const [eh, em] = a.end_time.split(':').map(Number);

          const startM = sh * 60 + sm;
          const endM = eh * 60 + em;

          isAvailable =
            startM <= endM
              ? currentMins >= startM && currentMins <= endM
              : currentMins >= startM || currentMins <= endM;
          break;
        }

        case 'week_days': {
          const day = now.format('dddd').toUpperCase();
          const rule = a.weekdays?.find((w) => w.day === day);
          if (!rule) break;

          const slots = this.normalizeTimeSlots(rule.time_slots);
          for (const slot of slots) {
            const s = moment.tz(slot.start_time, 'HH:mm', tz).valueOf();
            const e = moment.tz(slot.end_time, 'HH:mm', tz).valueOf();

            if (now.valueOf() >= s && now.valueOf() <= e) {
              isAvailable = true;
              break;
            }
          }
          break;
        }

        case 'date_range': {
          const start = moment(a.start_date_time).tz(tz).valueOf();
          const end = moment(a.end_date_time).tz(tz).valueOf();

          isAvailable = now.valueOf() >= start && now.valueOf() <= end;
          break;
        }
      }

      if (isAvailable) {
        activeVehicleDetailId = new Types.ObjectId(a?.vehicle_detail_id);
        break;
      }
    }

    if (!activeVehicleDetailId) return null;

    const vehicleDetail = await this.model.vehicle_detail.findOne({
      _id: activeVehicleDetailId,
      status: 'active',
    });

    return vehicleDetail;
  }

  async transferMoneyToDriver(amount, destination) {
    try {
      let amountInCents = Math.round(amount * 100);

      const config = await this.model.appConfiguration.findOne();
      const payment_mode = config?.payment_mode?.toLowerCase() || 'stripe';

      switch (payment_mode?.toLowerCase()) {
        case 'stripe': {
          let createPayout = await this.stripeService.createTransfer({
            amount: amountInCents,
            currency: 'usd',
            destination: destination,
            transfer_group: 'CAB_95',
          });

          console.log('CreatePayout ---->', createPayout);

          if (createPayout) {
            return createPayout;
          }

          break;
        }

        case 'razorpay': {
          let createPayout = await this.razorpayService.transferMoneyToDriver({
            fund_account_id: destination,
            amount: amountInCents,
            narration: 'Utrav driver payout',
            reference_id: `rcab_${Math.floor(Math.random() * 1000000)}`,
          });

          console.log('CreatePayout ---->', createPayout);

          if (createPayout) {
            return createPayout;
          }

          break;
        }

        case 'cashfree': {
          let createPayout = await this.cashfreeService.transferMoneyToDriver({
            beneId: destination,
            amount: amountInCents,
            transferId: `rcab_${Math.floor(Math.random() * 1000000)}`,
            remarks: 'Utrav driver payout',
          });

          console.log('CreatePayout ---->', createPayout);

          if (createPayout) {
            return createPayout;
          }

          break;
        }

        default:
          throw new HttpException(
            'Invalid payment mode',
            HttpStatus.BAD_REQUEST,
          );
      }

      return false;
    } catch (error) {
      throw error;
    }
  }

  async sent_email_driver_for_pay_Commision(
    driver_detail,
    totalEarningAmount,
    numberOfTrips,
    total_base_fare,
    total_tip,
    toll_charges,
    total_commison_amount,
    total_cash_earning,
    net_payout,
    req?: any,
  ) {
    try {
      const today = new Date();
      const endDate = new Date(today);
      endDate.setDate(today.getDate() - 1);

      const startDate = new Date(today);
      startDate.setDate(today.getDate() - 7);

      const formattedStartDate = moment(startDate).format('DD-MM-YYYY');
      const formattedEndDate = moment(endDate).format('DD-MM-YYYY');
      const current = moment(endDate).add(7, 'days').format('DD-MM-YYYY');

      // 🌍 1. Resolve user language (REUSABLE everywhere)
      const language = this.getUserLanguage(req ?? null, driver_detail);

      // 📄 2. Fetch template
      const template = await this.model.EmailTemplateModel.findOne({
        name: 'pay-commision',
      }).lean();

      if (!template) {
        throw new Error('Email template not found');
      }

      // 🧠 3. Pick language content with fallback
      const emailContent = template[language] || template.english;

      if (!emailContent?.body) {
        throw new Error('Email template body not found');
      }

      // 🧩 4. Compile template
      const compiledTemplate = Handlebars.compile(emailContent.body);

      const htmlToSend = compiledTemplate({
        driverName: driver_detail.name,
        totalEarnings: totalEarningAmount,
        numberOfTrips: numberOfTrips,
        rideFares: total_base_fare,
        tips: total_tip,
        tollCharges: toll_charges,
        commission: total_commison_amount,
        cashEarnings: total_cash_earning,
        amountDue: net_payout,
        todayDate: current,
        startDate: formattedStartDate,
        endDate: formattedEndDate,
      });

      const subject = await this.addProductName(emailContent.subject);

      // 📧 5. Send email
      await this.sendmail(
        driver_detail.email,
        subject ||
        `Your Weekly Earnings Summary: ${formattedStartDate} to ${formattedEndDate}`,
        null,
        htmlToSend,
      );
    } catch (error) {
      throw error;
    }
  }

  async uploadImage(key: string, file, fileBuffer: Buffer) {
    const params: AWS.S3.Types.PutObjectRequest = {
      Bucket: process.env.BUCKET_NAME,
      Key: key,
      Body: fileBuffer,
      ACL: 'public-read',
      ContentType: file.mimetype,
    };
    return this.s3.upload(params).promise();
  }

  async checkIsVehicleAlreadyAssignedToDriver(payload) {
    try {
      const { driver_id, vehicle_detail_id, assignment_id } = payload;

      const driverAssignments = await this.model.VehicleAssignment.find({
        driver_id,
        isActive: true,
        isDeleted: false,
        _id: { $ne: assignment_id },
      });

      console.log('driverAssignments', driverAssignments);

      for (const existing of driverAssignments) {
        const conflict = this.checkCrossTypeConflict(payload, existing);
        if (conflict) {
          return {
            conflict: true,
            type: 'driver_conflict',
            message: `Driver conflict: ${conflict}`,
            existing,
          };
        }
      }

      const vehicleAssignments = await this.model.VehicleAssignment.find({
        vehicle_detail_id,
        isActive: true,
        isDeleted: false,
        driver_id: {
          $ne: driver_id,
        },
      });

      console.log('vehicleAssignments', vehicleAssignments);

      for (const existing of vehicleAssignments) {
        const conflict = this.checkCrossTypeConflict(payload, existing);
        if (conflict) {
          return {
            conflict: true,
            type: 'vehicle_conflict',
            message: `Vehicle conflict: ${conflict}`,
            existing,
          };
        }
      }

      return { conflict: false };
    } catch (error) {
      console.error('Error checking assignment conflict', error);
      throw error;
    }
  }

  async changeServiceTypeForSingleDriver(driver_id: string) {
    try {
      const driver = await this.model.drivers.findById(driver_id);

      if (!driver) {
        throw new HttpException(
          {
            error_code: 'DRIVER_NOT_FOUND',
            error_description: 'Driver not found.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      let hasActiveSubscription: boolean = false;

      if (driver.driver_service_type === ServiceType.FREELANCE) {

        const currentVehicleTypePasses = await this.model.Subscription.find({
          vehicleType: driver.vehicle_type_id
        });

        const currentVehicleTypePassesIds = currentVehicleTypePasses.map((pass) => pass._id);

        /**
         * 🚫 DO NOT CHANGE if driver has active subscription
         */
        const activeSubscription = await this.model.DriverSubscription.find({
          driverId: driver._id,
          isActive: true,
          endDate: { $gte: moment().utc().valueOf() },
          subscriptionId: { $in: currentVehicleTypePassesIds },
          limit_exceeded: false
        });

        hasActiveSubscription = activeSubscription?.length > 0;

      }


      if (hasActiveSubscription) {
        console.log(
          'Driver has active subscription. Service type not changed.',
        );
        return {
          message: 'Driver has active subscription. Service type not changed.',
        };
      }

      let allowedServiceTypes: string[] = [];

      /**
       * 🚚 Fleet Driver
       */
      if (driver.fleet_id) {
        const fleet = await this.model.Fleet.findById(driver.fleet_id).lean();

        if (!fleet) {
          throw new HttpException(
            {
              error_code: 'FLEET_NOT_FOUND',
              error_description: 'Fleet not found.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }

        allowedServiceTypes = fleet.service_type || [];
      } else {
        /**
         * 🛠 Admin Driver
         */
        const appConfig = await this.model.appConfiguration
          .findOne({
            _id: { $ne: null },
          })
          .lean();

        if (!appConfig) {
          throw new HttpException(
            {
              error_code: 'CONFIG_NOT_FOUND',
              error_description: 'App configuration not found.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }

        allowedServiceTypes = appConfig.driver_service_type || [];
      }

      /**
       * ✅ If current service type is allowed → DO NOTHING
       */
      if (allowedServiceTypes.includes(driver.driver_service_type)) {
        console.log('Driver service type already valid. No changes applied.');
        return {
          message: 'Driver service type already valid. No changes applied.',
        };
      }

      /**
       * 🔁 Otherwise → switch to first available service type
       */
      if (!allowedServiceTypes.length) {
        throw new HttpException(
          {
            error_code: 'NO_SERVICE_TYPE_AVAILABLE',
            error_description: 'No service type available for driver.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      if (driver?.driver_service_type === ServiceType.FREELANCE) {

        await this.model.vehicle_detail.findOneAndUpdate(
          {
            driver_id: driver_id,
            status: {
              $in: ['active', 'pending'],
            },
          },
          {
            status: 'deactive',
          },
        );
      }

      const updatedDriver = await this.model.drivers.findByIdAndUpdate(
        driver_id,
        {
          driver_service_type: allowedServiceTypes?.[0],
          status: 'offline',
        },
        { new: true },
      );

      const sessions = await this.model.sessions.find({
        user_id: updatedDriver?._id,
      });

      for (const session of sessions) {
        const title = 'Service Type Changed !';
        const message = `Your service type temporarily unavailable. You are now ${allowedServiceTypes?.[0]} driver.`;

        let pushData = {
          title: title,
          message: message,
        };

        let data_push = {
          type: 'service_type_update',
          title: title,
          body: message,
        };

        this.send_notification(pushData, session.fcm_token, data_push);
      }

      console.log('Driver service type updated successfully.');

      return {
        message: 'Driver service type updated successfully.',
      };
    } catch (error) {
      console.error('Error changing service type for driver', error);
      throw error;
    }
  }

  async changeServiceTypeForDrivers(fleet_id: string, serviceType: string[]) {
    try {
      if (fleet_id) {
        const fleet = await this.model.Fleet.findOne({ _id: fleet_id }).lean();

        if (!fleet) {
          throw new HttpException(
            {
              error_code: 'FLEET_NOT_FOUND',
              error_description: 'Fleet not found.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }

        await this.model.Fleet.findOneAndUpdate(
          {
            _id: fleet_id,
          },
          {
            service_type: serviceType,
          },
        );
      } else {
        console.log('serviceType', serviceType);

        await this.model.appConfiguration.findOneAndUpdate(
          {
            _id: {
              $ne: null,
            },
          },
          {
            driver_service_type: serviceType,
          },
        );
      }

      this.driverUpdatesForChangedServiceType({
        serviceTypes: serviceType,
        fleet_id: fleet_id,
      });

      return { message: 'Service type changed successfully.' };
    } catch (error) {
      console.error('Error changing service type for admin', error);
      throw error;
    }
  }

  async driverUpdatesForChangedServiceType(updateConfigurationDto) {
    try {
      const serviceTypes = updateConfigurationDto?.serviceTypes ?? [];
      const fleet_id = updateConfigurationDto?.fleet_id;

      const hasFreelance = serviceTypes.includes(ServiceType.FREELANCE);
      const hasSalaried = serviceTypes.includes(ServiceType.SALARIED);

      const currentTime = moment().utc().valueOf();

      const driversWithValidSubscriptions = await this.model.DriverSubscription.aggregate([
        {
          $match: {
            isActive: true,
            endDate: { $gte: currentTime },
            limit_exceeded: false
          }
        },
        {
          $lookup: {
            from: "drivers",
            localField: "driverId",
            foreignField: "_id",
            as: "driver"
          }
        },
        { $unwind: "$driver" },
        {
          $lookup: {
            from: "subscriptions",
            let: {
              subscriptionId: "$subscriptionId",
              vehicleTypeId: "$driver.vehicle_type_id"
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$_id", "$$subscriptionId"] },
                      { $eq: ["$vehicleType", "$$vehicleTypeId"] }
                    ]
                  }
                }
              }
            ],
            as: "subscriptionType"
          }
        },
        {
          $match: {
            subscriptionType: { $ne: [] }
          }
        }
      ]);

      const driversWithActiveSubscriptionsIds = driversWithValidSubscriptions.map((driver) => driver.driverId);

      /**
       * CASE 1: ONLY SALARIED
       */
      if (hasSalaried && !hasFreelance) {
        const driversWithCurrentModel = await this.model.drivers.find({
          fleet_id: fleet_id ? fleet_id : null,
          ride_status: 'free',
          driver_service_type: { $ne: ServiceType.SALARIED },
          _id: { $nin: driversWithActiveSubscriptionsIds },
        });

        await this.model.vehicle_detail.updateMany(
          {
            driver_id: {
              $in: driversWithCurrentModel.map((driver) => driver._id),
            },
          },
          {
            status: 'deactive',
          },
        );

        if (driversWithCurrentModel.length > 0) {
          const driverIds = driversWithCurrentModel.map((driver) => driver._id);

          const sessions = await this.model.sessions.find({
            user_id: { $in: driverIds },
          });

          for (const session of sessions) {
            const title = 'Service Type Changed !';
            const message =
              'Your service type temporarily unavailable. You are now salaried driver.';

            let pushData = {
              title: title,
              message: message,
            };
            let data_push = {
              type: 'service_type_update',
              title: title,
              body: message,
            };

            this.send_notification(pushData, session.fcm_token, data_push);
          }
        }

        await this.model.drivers.updateMany(
          {
            fleet_id: fleet_id ? fleet_id : null,
            ride_status: 'free',
            driver_service_type: { $ne: ServiceType.SALARIED },
            _id: { $nin: driversWithActiveSubscriptionsIds },
          },
          {
            driver_service_type: ServiceType.SALARIED,
            status: 'offline',
          },
        );
      } else if (hasFreelance && !hasSalaried) {
        /**
         * CASE 2: ONLY FREELANCE
         */
        const driversWithCurrentModel = await this.model.drivers.find({
          fleet_id: fleet_id ? fleet_id : null,
          ride_status: 'free',
          driver_service_type: { $ne: ServiceType.FREELANCE },
          _id: { $nin: driversWithActiveSubscriptionsIds },
        });

        if (driversWithCurrentModel.length > 0) {
          const driverIds = driversWithCurrentModel.map((driver) => driver._id);

          const sessions = await this.model.sessions.find({
            user_id: { $in: driverIds },
          });

          for (const session of sessions) {
            const title = 'Service Type Changed !';
            const message =
              'Your service type temporarily unavailable. Please add vehicle to continue riding with Utrav.';

            let pushData = {
              title: title,
              message: message,
            };
            let data_push = {
              type: 'service_type_update',
              title: title,
              body: message,
            };

            this.send_notification(pushData, session.fcm_token, data_push);
          }
        }

        await this.model.drivers.updateMany(
          {
            fleet_id: fleet_id ? fleet_id : null,
            ride_status: 'free',
            driver_service_type: { $ne: ServiceType.FREELANCE },
            _id: { $nin: driversWithActiveSubscriptionsIds },
          },
          {
            driver_service_type: ServiceType.FREELANCE,
            status: 'offline',
          },
        );
      }

      /**
       * CASE 3: FREELANCE & SALARIED
       */
      else if (hasFreelance && hasSalaried) {

        let existingServiceTypes = [];

        if (fleet_id) {
          const config = await this.model.Fleet.findOne({
            _id: fleet_id
          });
          existingServiceTypes = config?.service_type;
        } else {
          const config = await this.model.appConfiguration.findOne({});
          existingServiceTypes = config?.driver_service_type;
        }

        if (existingServiceTypes.length === 2 && existingServiceTypes.includes(ServiceType.FREELANCE) && existingServiceTypes.includes(ServiceType.SALARIED)) {
          return;
        }

        const allDrivers = await this.model.drivers.find({
          fleet_id: fleet_id ? fleet_id : null
        });

        for (const driver of allDrivers) {

          const sessions = await this.model.sessions.find({
            user_id: driver._id
          });

          for (const session of sessions) {

            const title = "Service Type Available !";
            const message = "Both service type is available now. You may choose your preffered service type.";

            let pushData = {
              title: title,
              message: message,
            };
            let data_push = {
              type: 'service_type_update',
              title: title,
              body: message,
            };

            this.send_notification(
              pushData,
              session.fcm_token,
              data_push,
            );

          }

        }

      }

    } catch (error) {
      throw error;
    }
  }

  checkCrossTypeConflict(newA, existing) {
    const newType = newA.assignment_type;
    const oldType = existing.assignment_type;

    if (newType === 'permanent' || oldType === 'permanent') {
      return 'Conflict with permanent assignment.';
    }

    if (newType === 'time_slot' && oldType === 'time_slot') {
      if (this.checkTimeSlotConflict(newA, existing))
        return 'Time slot conflicts.';
    }

    if (newType === 'time_slot' && oldType === 'week_days') {
      if (this.checkTimeSlotWeekdaysConflict(newA, existing))
        return 'Time slot conflicts with weekday availability.';
    }

    if (newType === 'week_days' && oldType === 'time_slot') {
      if (this.checkTimeSlotWeekdaysConflict(existing, newA))
        return 'Weekday availability conflicts with time slot.';
    }

    if (newType === 'time_slot' && oldType === 'date_range') {
      if (this.checkTimeSlotDateRangeConflict(newA, existing))
        return 'Time slot conflicts with date range.';
    }

    if (newType === 'date_range' && oldType === 'time_slot') {
      if (this.checkTimeSlotDateRangeConflict(existing, newA))
        return 'Date range conflicts with time slot.';
    }

    if (newType === 'week_days' && oldType === 'week_days') {
      if (this.checkWeekDayConflict(newA, existing))
        return 'Weekday schedule conflicts.';
    }

    if (newType === 'week_days' && oldType === 'date_range') {
      if (this.checkWeekDayDateRangeConflict(newA, existing))
        return 'Weekday availability conflicts with date range.';
    }

    if (newType === 'date_range' && oldType === 'week_days') {
      if (this.checkWeekDayDateRangeConflict(existing, newA))
        return 'Weekday availability conflicts with date range.';
    }

    if (newType === 'date_range' && oldType === 'date_range') {
      if (this.checkDateRangeConflict(newA, existing))
        return 'Date range overlaps.';
    }

    return null;
  }

  checkTimeSlotWeekdaysConflict(timeA, weekB) {
    const weekdays = weekB.weekdays || [];

    for (const day of weekdays) {
      const slots = this.normalizeTimeSlots(day.time_slots);
      for (const slot of slots) {
        if (
          this.isTimeOverlap(
            timeA.start_time,
            timeA.end_time,
            slot.start_time,
            slot.end_time,
          )
        ) {
          return true;
        }
      }
    }

    return false;
  }

  checkTimeSlotDateRangeConflict(slotA, rangeB) {
    if (
      !slotA?.start_time ||
      !slotA?.end_time ||
      !rangeB?.start_date_time ||
      !rangeB?.end_date_time
    ) {
      return false;
    }

    const rangeStart = moment(rangeB.start_date_time).startOf('minute');
    const rangeEnd = moment(rangeB.end_date_time).startOf('minute');

    let cursor = rangeStart.clone().startOf('day');

    const endDay = rangeEnd.clone().startOf('day');

    while (cursor.isSameOrBefore(endDay)) {
      let dayStartTime = '00:00';
      let dayEndTime = '23:59';

      if (cursor.isSame(rangeStart, 'day')) {
        dayStartTime = rangeStart.format('HH:mm');
      }

      if (cursor.isSame(rangeEnd, 'day')) {
        dayEndTime = rangeEnd.format('HH:mm');
      }

      if (
        this.isTimeOverlap(
          slotA.start_time,
          slotA.end_time,
          dayStartTime,
          dayEndTime,
        )
      ) {
        return true;
      }

      cursor.add(1, 'day');
    }

    return false;
  }

  checkWeekDayDateRangeConflict(weekA, rangeB) {
    const rangeStart = moment(rangeB.start_date_time).startOf('minute');
    const rangeEnd = moment(rangeB.end_date_time).startOf('minute');

    for (const dayObj of weekA?.weekdays || []) {
      const targetDay = dayObj.day;
      const slots = this.normalizeTimeSlots(dayObj.time_slots);

      let cursor = rangeStart.clone().startOf('day');
      const endDay = rangeEnd.clone().startOf('day');

      while (cursor.isSameOrBefore(endDay)) {
        const currentDayName = cursor.format('dddd').toUpperCase();

        console.log('currentDayName', currentDayName);
        console.log('targetDay', targetDay);

        if (currentDayName === targetDay) {
          let dayStartTime = '00:00';
          let dayEndTime = '23:59';

          if (cursor.isSame(rangeStart, 'day')) {
            dayStartTime = rangeStart.format('HH:mm');
          }

          if (cursor.isSame(rangeEnd, 'day')) {
            dayEndTime = rangeEnd.format('HH:mm');
          }

          for (const slot of slots) {
            if (
              this.isTimeOverlap(
                slot.start_time,
                slot.end_time,
                dayStartTime,
                dayEndTime,
              )
            ) {
              return true;
            }
          }
        }

        cursor.add(1, 'day');
      }
    }

    console.log('return false');

    return false;
  }

  checkWeekDayConflict(newData, existing) {
    const newDays = newData.weekdays || [];
    const existingDays = existing.weekdays || [];

    for (const newDay of newDays) {
      const matched = existingDays.find((d) => d.day === newDay.day);
      if (matched) {
        const newSlots = this.normalizeTimeSlots(newDay.time_slots);
        const existSlots = this.normalizeTimeSlots(matched.time_slots);
        for (const newSlot of newSlots) {
          for (const existSlot of existSlots) {
            if (
              this.isTimeOverlap(
                newSlot?.start_time,
                newSlot?.end_time,
                existSlot?.start_time,
                existSlot?.end_time,
              )
            ) {
              return true;
            }
          }
        }
      }
    }

    return false;
  }

  checkTimeSlotConflict(newData, existing) {
    return this.isTimeOverlap(
      newData.start_time,
      newData.end_time,
      existing.start_time,
      existing.end_time,
    );
  }

  checkDateRangeConflict(newData, existing) {
    return this.isDateRangeOverlap(
      newData.start_date_time,
      newData.end_date_time,
      existing.start_date_time,
      existing.end_date_time,
    );
  }

  timeToMinutes(timeStr: string) {
    const [h, m] = (timeStr || '00:00').split(':').map(Number);
    return h * 60 + m;
  }

  isTimeOverlap(start1: string, end1: string, start2: string, end2: string) {
    const s1 = this.timeToMinutes(start1);
    const e1 = this.timeToMinutes(end1);
    const s2 = this.timeToMinutes(start2);
    const e2 = this.timeToMinutes(end2);

    // normalize to ranges on [0,1440)
    const ranges1 =
      s1 <= e1
        ? [[s1, e1]]
        : [
          [s1, 1440],
          [0, e1],
        ];
    const ranges2 =
      s2 <= e2
        ? [[s2, e2]]
        : [
          [s2, 1440],
          [0, e2],
        ];

    for (const [aStart, aEnd] of ranges1) {
      for (const [bStart, bEnd] of ranges2) {
        if (aStart < bEnd && bStart < aEnd) return true;
      }
    }
    return false;
  }

  isDateRangeOverlap(start1, end1, start2, end2) {
    const s1 = moment(start1);
    const e1 = moment(end1);
    const s2 = moment(start2);
    const e2 = moment(end2);

    return s1.isBefore(e2) && s2.isBefore(e1);
  }

  normalizeTimeSlots(slots) {
    if (!slots || slots.length === 0) {
      return [{ start_time: '00:00', end_time: '23:59' }];
    }
    return slots;
  }

  // async sent_payout_email(
  //   payment_data,
  //   driver_detail,
  //   totalEarningAmount,
  //   numberOfTrips,
  //   total_base_fare,
  //   total_tip,
  //   toll_charges,
  //   total_commison_amount,
  //   total_cash_earning,
  //   pending_submit_cash,
  //   account_number,
  // ) {
  //   try {
  //     const today = new Date();
  //     const endDate = new Date(today);
  //     endDate.setDate(today.getDate() - 1);
  //     const startDate = new Date(today);
  //     startDate.setDate(today.getDate() - 7);
  //     const deposite_date = new Date(today);
  //     deposite_date.setDate(today.getDate() + 6);
  //     const formattedStartDate = moment(startDate).format('DD-MM-YYYY');
  //     const formattedEndDate = moment(endDate).format('DD-MM-YYYY');
  //     const formattedDepositeDate = moment(deposite_date).format('DD-MM-YYYY');
  //     const currentDir = __dirname;
  //     const cabAppDir = path.resolve(currentDir, '../../'); // Moves up two levels from dist/payment
  //     console.log('hello', cabAppDir);

  //     let file_path = path.join(
  //       __dirname,
  //       '../../dist/email-template/payout-template.hbs',
  //     );
  //     console.log('hello1');
  //     console.log('file_path', file_path);
  //     let html = fs.readFileSync(file_path, { encoding: 'utf-8' });

  //     // Compile the template
  //     const template = Handlebars.compile(html);

  //     // Create the data object
  //     const data = {
  //       driverName: driver_detail.name,
  //       totalEarnings: totalEarningAmount,
  //       numberOfTrips: numberOfTrips,
  //       rideFares: total_base_fare,
  //       tips: total_tip,
  //       tollCharges: toll_charges,
  //       commission: total_commison_amount,
  //       cashEarnings: total_cash_earning,
  //       netPayout: pending_submit_cash,
  //       depositDate: formattedDepositeDate,
  //       bankAccountNumber: account_number,
  //       startDate: formattedStartDate,
  //       endDate: formattedEndDate,
  //     };

  //     // Generate the HTML with the data
  //     const htmlToSend = template(data);

  //     console.log('hello2');
  //     const mailData = {
  //       to: driver_detail.email,
  //       subject: `Your Weekly Earnings Summary: ${formattedStartDate} to ${formattedEndDate}`,
  //       html: htmlToSend,
  //     };

  //     // Send an email with the response
  //     const mail = await this.sendmail(
  //       mailData.to,
  //       mailData.subject,
  //       null,
  //       mailData.html,
  //     );
  //   } catch (error) {
  //     console.log('error', error);
  //     throw error;
  //   }
  // }
  async sent_payout_email(
    payment_data,
    driver_detail,
    totalEarningAmount,
    numberOfTrips,
    total_base_fare,
    total_tip,
    toll_charges,
    total_commison_amount,
    total_cash_earning,
    pending_submit_cash,
    account_number,
  ) {
    try {
      const today = new Date();
      const endDate = new Date(today);
      endDate.setDate(today.getDate() - 1);

      const startDate = new Date(today);
      startDate.setDate(today.getDate() - 7);

      const deposite_date = new Date(today);
      deposite_date.setDate(today.getDate() + 6);

      const formattedStartDate = moment(startDate).format('DD-MM-YYYY');
      const formattedEndDate = moment(endDate).format('DD-MM-YYYY');
      const formattedDepositeDate = moment(deposite_date).format('DD-MM-YYYY');

      const template = await this.model.EmailTemplateModel.findOne({
        name: 'payout-template',
      });

      const language = this.getUserLanguage(null, driver_detail);
      const content = template[language] || template.english;

      const compiledTemplate = Handlebars.compile(content.body);
      const htmlToSend = compiledTemplate({
        driverName: driver_detail.name,
        totalEarnings: totalEarningAmount,
        numberOfTrips: numberOfTrips,
        rideFares: total_base_fare,
        tips: total_tip,
        tollCharges: toll_charges,
        commission: total_commison_amount,
        cashEarnings: total_cash_earning,
        netPayout: pending_submit_cash,
        depositDate: formattedDepositeDate,
        bankAccountNumber: account_number,
        startDate: formattedStartDate,
        endDate: formattedEndDate,
      });

      const subject = await this.addProductName(content.subject);

      await this.sendmail(
        driver_detail.email,
        subject ||
        `Your Weekly Earnings Summary: ${formattedStartDate} to ${formattedEndDate}`,
        null,
        htmlToSend,
      );
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  // async sendmail(to: string, subject: string, text: string, html?: any) {
  //   const mailoptions = {
  //     from: 'cab-app@gmail.com',
  //     to,
  //     subject,
  //     text,
  //     html,
  //   };
  //   console.log(mailoptions);
  //   return this.transporter.sendMail(mailoptions);
  // }

  // async sent_email_verify_mail(user_data, otp, body, payload) {
  //   try {
  //     const configuration = await this.model.appConfiguration.findOne();
  //     const currentDir = __dirname;
  //     const cabAppDir = path.resolve(currentDir, '../../');
  //     console.log('hello', cabAppDir);

  //     let file_path = path.join(
  //       __dirname,
  //       '../../dist/email-template/email-otp.hbs',
  //     );

  //     console.log('file_path', file_path);
  //     let html = fs.readFileSync(file_path, { encoding: 'utf-8' });
  //     let policy_url = (payload.scope === 'customer') ?
  //       'https://cabapp.henceforthsolutions.com/customer_policy' :
  //       'https://cabapp.henceforthsolutions.com/driver_policy'

  //     const template = Handlebars.compile(html);
  //     const data = {
  //       productName: configuration.product_name,
  //       name: user_data.name,
  //       otp: otp,
  //       policyUrl: policy_url,
  //     };
  //     const htmlToSend = template(data);

  //     let mailData = {
  //       to: body.email,
  //       subject: `Your ${configuration.product_name} account verification code`,
  //       html: htmlToSend,
  //     };

  //     this.sendmail(
  //       mailData.to,
  //       mailData.subject,
  //       null,
  //       mailData.html,
  //     );
  //   } catch (error) {
  //     throw error;
  //   }
  // }

  async addProductName(subject: string) {
    try {

      const config = await this.model.appConfiguration.findOne().lean();

      return subject?.replaceAll("${configuration.product_name}", config?.product_name);

    } catch (error) {

      throw error;

    }

  }

  async sent_email_verify_mail(user_data, otp, body, payload, req?: any) {
    try {
      const configuration = await this.model.appConfiguration.findOne();

      let policy_url;
      if (payload.scope === 'customer') policy_url = 'https://cabapp.henceforthsolutions.com/customer_policy'
      else if (payload.scope === 'driver') policy_url = 'https://cabapp.henceforthsolutions.com/driver_policy'
      else policy_url = 'https://cabapp.henceforthsolutions.com/driver_policy'

      const template = await this.model.EmailTemplateModel.findOne({
        name: 'email-otp',
      });

      const language = req
        ? this.getUserLanguage(req, user_data)
        : this.getUserLanguage(null, user_data);

      const content = template[language] || template.english;

      const compiledTemplate = Handlebars.compile(content.body);

      const htmlToSend = compiledTemplate({
        productName: configuration.product_name,
        name: user_data.name,
        otp: otp,
        policyUrl: policy_url,
      });

      const subject = await this.addProductName(content.subject);

      this.sendmail(
        body.email,
        subject ||
        `Your Utrav account verification code`,
        null,
        htmlToSend,
      );
    } catch (error) {
      throw error;
    }
  }

  async sendmail(
    to: string,
    subject: string,
    text: string,
    html?: any,
    attachments?: any,
  ): Promise<void> {
    try {
      const formattedAttachments = attachments?.map((file) => ({
        BinaryContent: file.content.toString('base64'),
        Name: file.filename,
        ContentType: file.contentType,
      }));

      console.log('sending email');

      await this.client.sendMail({
        from: {
          address: process.env.ZEPTOMAIL_MAIL,
          name: 'utravapp',
        },
        to: [
          {
            email_address: {
              address: to,
              name: to?.split('@')[0],
            },
          },
        ],
        subject,
        textbody: text,
        ...(html && { htmlbody: html }),
        ...(formattedAttachments && { attachments: formattedAttachments }),
      });

      console.log('Email sent successfully');
    } catch (error) {
      // console.dir(error, { depth: null });
      console.error('Error sending email:', error);
    }
  }

  async findNearestServiceArea(lng: number, lat: number) {
    const result = await this.model.ServiceArea.aggregate([
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [lng, lat] },
          distanceField: 'distance',
          spherical: true,
          query: { status: 'ACTIVE' },
        },
      },
      {
        $addFields: {
          serviceRadiusInMeters: { $multiply: ['$serviceRadius', 1000] },
        },
      },
      {
        $match: {
          $expr: { $lte: ['$distance', '$serviceRadiusInMeters'] },
        },
      },
      { $sort: { distance: 1 } },
      { $limit: 1 },
      {
        $project: {
          _id: 0,
          name: 1,
          surcharge: 1,
          distance: 1,
          serviceRadius: 1,
          pointAddress: 1,
        },
      },
    ]);

    if (result.length > 0) {
      return {
        isInside: true,
        nearestServiceArea: result[0],
        surcharge: result[0].surcharge,
      };
    }

    return { isInside: false, surcharge: null };
  }

  async checkPickupAndDropoff(
    pickupLng: number,
    pickupLat: number,
    dropLng: number,
    dropLat: number,
  ) {
    const pickupArea = await this.model.ServiceArea.aggregate([
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [pickupLng, pickupLat] },
          distanceField: 'distance',
          spherical: true,
          query: { status: 'ACTIVE' },
        },
      },
      {
        $addFields: {
          serviceRadiusInMeters: { $multiply: ['$serviceRadius', 1000] },
        },
      },
      {
        $match: { $expr: { $lte: ['$distance', '$serviceRadiusInMeters'] } },
      },
      { $sort: { distance: 1 } },
      { $limit: 1 },
    ]);

    if (pickupArea.length === 0) {
      return {
        success: false,
        reason: 'Sorry, Our pickup services are not available from this area.',
      };
    }

    const serviceAreaId = pickupArea[0]._id;

    const dropArea = await this.model.ServiceArea.aggregate([
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [dropLng, dropLat] },
          distanceField: 'distance',
          spherical: true,
          query: { _id: serviceAreaId },
        },
      },
      {
        $addFields: {
          serviceRadiusInMeters: { $multiply: ['$serviceRadius', 1000] },
        },
      },
      {
        $match: { $expr: { $lte: ['$distance', '$serviceRadiusInMeters'] } },
      },
      { $limit: 1 },
    ]);

    if (dropArea.length === 0) {
      return {
        success: false,
        reason:
          'Sorry, Our drop services are not available for this area. Please try intercity rides.',
      };
    }

    return {
      success: true,
      serviceArea: {
        name: pickupArea[0].name,
        surcharge: pickupArea[0].surcharge,
        pointAddress: pickupArea[0].pointAddress,
      },
    };
  }

  async emailReferralApplied(
    email: string,
    product_name: string,
    name: string,
    otp: string,

    amount?: number,
    no_of_deliveries?: number,
    no_of_days?: number,
  ): Promise<void> {
    try {
      const dynamicData: any = {
        name,
        otp,
        productName: product_name || 'MyEasyDrop',
      };

      if (amount && no_of_days && no_of_deliveries) {
        dynamicData.numberCondition = `${no_of_deliveries} ride within ${no_of_days} days to unlock $${amount} bonus — valid on eligible`;
      }

      const mailData = {
        from: {
          address: 'test@henceforthsolutions.com',
          name: 'MyEasyDrop Support',
        },
        to: [
          {
            email_address: {
              address: email,
            },
          },
        ],
        subject: 'Your MyEasyDrop Referral Code Applied',
        template_key: 'your-zeptomail-template-key', // Replace with your ZeptoMail template key
        merge_info: dynamicData,
      };

      console.log('Email sent successfully', email);
    } catch (error) {
      console.error('Error sending email:', error);
    }
  }

  async test() {
    try {
      const log: any = await this.model.DriverLocationLogs.findOne({
        _id: '690a7da9b5ac46f15b66b9f5',
      });

      const waypoints = log?.way_points;
      const chunkSize = 12;
      let totalDistance = 0;

      for (let i = 0; i < waypoints.length; i += chunkSize - 1) {
        const chunk = waypoints.slice(i, i + chunkSize);

        if (chunk.length < 2) continue;

        const origin = chunk[0];
        const destination = chunk[chunk.length - 1];
        const stops = chunk.slice(1, chunk.length - 1); // middle points only

        const distance = await this.calculateDistanceWithStopsForLogs(
          origin.lat,
          origin.lng,
          destination.lat,
          destination.lng,
          stops,
        );

        console.log('✅ Distance:', distance);

        totalDistance += Number(distance) || 0;
      }

      console.log('✅ Total distance:', totalDistance);
      console.log('✅ Total distance * 1.07:', totalDistance * 1.07);
    } catch (error) {
      console.error(error);
    }
  }

  async emailVerification(
    email: string,
    product_name: string,
    name: string,
    otp: number,
  ) {
    try {
      const dynamicData = {
        name,
        otp,

        productName: product_name || 'MyEasyDrop',
      };

      const mailData = {
        from: {
          address: 'test@henceforthsolutions.com',
          name: 'MyEasyDrop Support',
        },
        to: [
          {
            email_address: {
              address: email,
            },
          },
        ],
        subject: 'Your MyEasyDrop account verification code',
        template_key: 'your-zeptomail-template-key', // Replace with your actual ZeptoMail template key
        merge_info: dynamicData,
      };
      console.log('🚀 Sending email via ZeptoMail...', mailData);

      console.log('✅ Email sent successfully to:', email);
    } catch (error: any) {
      console.error(`❌ Email sending failed: ${error.message}`);
      if (error.response) {
        console.error('📩 ZeptoMail Response Error:', error.response.data);
      }
    }
  }

  async fetch_fcm_token(customer_id: string) {
    try {
      const data = await this.model.sessions.find(
        { user_id: new mongoose.Types.ObjectId(customer_id) },
        { fcm_token: 1 },
      );
      return data;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async getLocationData(lat, lng) {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${process.env.GOOGLEAPIKEY}`;
    const res = await fetch(url);
    const data = await res.json();

    const components = data.results[0].address_components;

    const city = components.find((c) =>
      c.types.includes('locality'),
    )?.long_name;
    const state = components.find((c) =>
      c.types.includes('administrative_area_level_1'),
    )?.long_name;
    const country = components.find((c) =>
      c.types.includes('country'),
    )?.long_name;

    return { city, state, country };
  }

  async checkHaveActivePassForBooking(customerId: string, body: any) {
    try {
      console.log('customerId', customerId);
      console.log('body', body);

      const currentTime: number = moment().utc().valueOf();
      let time = currentTime;

      if (body?.time) {
        time = moment(body?.time).utc().valueOf();
      }

      console.log('currentTime', currentTime);
      console.log('time', time);

      const pass = await this.model.UserPass.aggregate([
        {
          $match: {
            customerId: new mongoose.Types.ObjectId(customerId),
            isActive: true,
            endDate: { $gte: time },
          },
        },
        {
          $lookup: {
            from: 'passtypes',
            let: { passTypeId: '$passTypeId' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$_id', '$$passTypeId'] },
                      {
                        $eq: [
                          '$vehicleType',
                          new mongoose.Types.ObjectId(body.vehicle_id),
                        ],
                      },
                    ],
                  },
                },
              },
            ],
            as: 'passType',
          },
        },
        {
          $match: {
            passType: { $ne: [] },
          },
        },
      ]);

      return {
        isAvailable: pass.length > 0,
        pass: pass[0] || null,
      };
    } catch (error) {
      throw error;
    }
  }

  async checkFleetHasAcivePass(fleetId: string, body?: any) {
    try {
      console.log('fleetId', fleetId);
      console.log('body', body);

      const currentTime: number = moment().utc().valueOf();
      let time = currentTime;

      if (body?.time) {
        time = moment(body?.time).utc().valueOf();
      }

      const pass = await this.model.FleetSubscription.findOne({
        fleetId: new mongoose.Types.ObjectId(fleetId),
        isActive: true,
        endDate: { $gte: time },
        limit_exceeded: false
      }).sort({
        endDate: 1
      }).lean();

      return {
        isAvailable: pass ? true : false,
        pass: pass || null,
      };
    } catch (error) {
      throw error;
    }
  }

  async updatePassUsage(subscription: any) {
    try {
      if (subscription?.type === SubscriptionType.Limited) {
        const updatedSubscription =
          await this.model.DriverSubscription.findOneAndUpdate(
            { _id: subscription?._id },
            {
              $set: {
                avail_on_rides:
                  (parseInt(subscription?.avail_on_rides) || 0) + 1,
              },
            },
            { new: true },
          );

        if (updatedSubscription?.avail_on_rides >= updatedSubscription?.limit) {

          const subscription: any = await this.model.DriverSubscription.findOneAndUpdate({ _id: updatedSubscription?._id }, {
            $set: {
              limit_exceeded: true
            }
          }, {
            new: true
          }).populate([
            {
              path: 'subscriptionId',
              select: 'vehicleType price',
              populate: {
                path: 'vehicleType',
                select: 'vehicle_type image'
              }
            }
          ]).lean().exec();

          // const driver = await this.model.drivers.findOneAndUpdate({ _id: subscription?.driverId }, {
          //   $set: {
          //     status: "offline"
          //   }
          // });
          const driver = await this.model.drivers.findOne(
            { _id: subscription?.driverId },
            {},
          );

          this.resolveDriverModeAndServiceType(subscription?.driverId);

          const fcm_token = await this.fetch_fcm_token(subscription?.driverId);

          // ---------------- TEMPLATE FETCH ----------------
          const language = driver?.preferred_language || 'english';

          const template = await this.model.NotificationTemplateModel.findOne({
            key: 'PAYOUT_PASS_EXPIRED_MAX_RIDES',
          }).lean();

          if (!template || !template[language]) {
            throw new Error(
              'Payout pass expired (max rides) template not found',
            );
          }

          const vehicleType =
            subscription?.subscriptionId?.vehicleType?.vehicle_type ||
            'vehicle';

          const title = template[language].title;

          const description = template[language].body.replace(
            '{{vehicle_type}}',
            vehicleType,
          );
          // ------------------------------------------------

          for (const fcmTokens of fcm_token) {
            let pushData = {
              title: title,
              message: description,
            };

            let data_push = {
              type: 'payout_pass_limit_exceeded',
              subscription: subscription,
              title: title,
              body: description,
            };

            await this.send_notification(
              pushData,
              fcmTokens?.fcm_token,
              data_push,
            );
          }
        }
      }
    } catch (error) {
      console.log('error in pass_usage', error);
    }
  }

  async updatePassLimitForCancelCases(subscriptionId: string) {

    try {

      const subscription = await this.model.DriverSubscription.findOne({ _id: subscriptionId });

      console.log("subscription", subscription)

      if (subscription?.type === SubscriptionType.Limited) {

        const updatedSubscription = await this.model.DriverSubscription.findOneAndUpdate({
          _id: subscription?._id,
        }, {
          $set: {
            avail_on_rides: (subscription?.avail_on_rides || 0) - 1,
            limit_exceeded: false
          }
        }, {
          new: true
        });

      }

    } catch (error) {

      console.log("error in pass_usage", error)

    }

  }

  async updateFleetPassLimitForCancelCases(subscriptionId: string) {

    try {

      const subscription = await this.model.FleetSubscription.findOne({ _id: subscriptionId });

      if (subscription?.type === SubscriptionType.Limited) {

        await this.model.FleetSubscription.findOneAndUpdate({
          _id: subscription?._id,
        }, {
          $set: {
            avail_on_rides: (subscription?.avail_on_rides || 0) - 1,
            limit_exceeded: false
          }
        }, {
          new: true
        });

      }

    } catch (error) {

      console.log("error in pass_usage", error)

    }

  }

  async resolveDriverModeAndServiceType(driverId: string) {
    try {
      const driver = await this.model.drivers.findById(driverId);
      if (!driver) return;

      const appConfig = await this.model.appConfiguration
        .findOne({
          _id: { $ne: null },
        })
        .lean();

      if (!appConfig) return;

      const allowedPayoutModes = appConfig.payout_type || [];
      const allowedServiceTypes = appConfig.driver_service_type || [];

      let payoutModeToUpdate: string | null = null;
      let serviceTypeToUpdate: string | null = null;

      if (driver.payout_mode === PayoutType.SUBSCRIPTION) {
        /**
         * Selected = COMMISSION
         */
        if (
          driver.selected_payout_mode === PayoutType.COMMISSION &&
          allowedPayoutModes.includes(PayoutType.COMMISSION)
        ) {
          payoutModeToUpdate = PayoutType.COMMISSION;
        } else if (
          /**
           * Selected = PASS but PASS not allowed
           */
          driver.selected_payout_mode === PayoutType.SUBSCRIPTION &&
          !allowedPayoutModes.includes(PayoutType.SUBSCRIPTION) &&
          allowedPayoutModes.includes(PayoutType.COMMISSION)
        ) {
          payoutModeToUpdate = PayoutType.COMMISSION;
        }
        /**
         * Else → stick on PASS
         */
      }

      /**
       * ----------------------------------------
       * B️⃣ SERVICE TYPE RESOLUTION
       * ----------------------------------------
       */
      if (
        allowedServiceTypes.length &&
        !allowedServiceTypes.includes(driver.driver_service_type)
      ) {
        if (allowedServiceTypes.includes(ServiceTypeForDrivers.SALARIED)) {
          serviceTypeToUpdate = ServiceTypeForDrivers.SALARIED;
        } else {
          serviceTypeToUpdate = allowedServiceTypes?.[0];
        }
      }

      /**
       * ----------------------------------------
       * C️⃣ APPLY UPDATES (IF ANY)
       * ----------------------------------------
       */
      if (!payoutModeToUpdate && !serviceTypeToUpdate) return;

      const updatePayload: any = { status: 'offline' };

      if (payoutModeToUpdate) {
        updatePayload.payout_mode = payoutModeToUpdate;
      }

      if (serviceTypeToUpdate) {
        updatePayload.driver_service_type = serviceTypeToUpdate;
      }

      await this.model.drivers.findByIdAndUpdate(driverId, updatePayload);

      /**
       * ----------------------------------------
       * 🔔 NOTIFICATION
       * ----------------------------------------
       */
      const session = await this.model.sessions.findOne({
        user_id: driver._id,
      });

      if (session?.fcm_token) {
        const title = 'Driver Configuration Updated';
        const messageParts = [];

        if (payoutModeToUpdate) {
          messageParts.push(
            `Your payout mode has been changed to ${payoutModeToUpdate}.`,
          );
        }

        if (serviceTypeToUpdate) {
          messageParts.push(
            `Your service type has been changed to ${serviceTypeToUpdate}.`,
          );
        }

        const message = messageParts.join(' ');

        await this.send_notification({ title, message }, session.fcm_token, {
          type: 'driver_config_update',
          title,
          body: message,
        });
      }
    } catch (error) {
      throw error;
    }
  }

  async resolveFleetPayoutMode(fleetId: string) {
    try {
      const fleet = await this.model.Fleet.findById(fleetId);
      if (!fleet) return;

      let payoutModeToUpdate: string | null = null;

      const appConfig = await this.model.appConfiguration
        .findOne({
          _id: { $ne: null },
        })
        .lean();

      if (!appConfig) return;

      const allowedPayoutModes = appConfig.payout_type_fleet || [];

      if (fleet.payout_mode === PayoutType.SUBSCRIPTION) {
        /**
         * Selected = COMMISSION
         */
        if (
          fleet.selected_payout_mode === PayoutType.COMMISSION &&
          allowedPayoutModes.includes(PayoutType.COMMISSION)
        ) {
          payoutModeToUpdate = PayoutType.COMMISSION;
        } else if (
          /**
           * Selected = PASS
           */
          fleet.selected_payout_mode === PayoutType.SUBSCRIPTION &&
          allowedPayoutModes.includes(PayoutType.SUBSCRIPTION)
        ) {
          payoutModeToUpdate = PayoutType.SUBSCRIPTION;
        }
      }

      if (!payoutModeToUpdate) return;

      await this.model.Fleet.findByIdAndUpdate(fleetId, {
        payout_mode: payoutModeToUpdate,
      });
    } catch (error) {
      console.log('error', error);
    }
  }

  async getEligibleDriversByVehicleAndTime({
    vehicleTypeId,
    bookingTime,
    filter,
    fleet_id = null,
    is_upgrade_vehicle_search = false,
  }: {
    vehicleTypeId: any;
    bookingTime: moment.Moment;
    filter?: string[];
    fleet_id?: string | null;
    is_upgrade_vehicle_search?: boolean;
  }): Promise<string[]> {
    const eligibleDriverIds: string[] = [];

    /** ---------------- FREELANCE DRIVERS ---------------- */

    let vehicleTypeIds: Types.ObjectId[] = [vehicleTypeId];

    if (is_upgrade_vehicle_search) {
      const vehicleType = await this.model.vehicleType.findById(
        vehicleTypeId,
        { alternate_vehicle_types: 1 },
      );

      if (vehicleType?.alternate_vehicle_types?.length) {
        const alternateIds: Types.ObjectId[] = vehicleType.alternate_vehicle_types.map((id: any) =>
          id instanceof Types.ObjectId ? id : new Types.ObjectId(id as string),
        );
        vehicleTypeIds = [vehicleTypeId, ...alternateIds];
      }
    }

    const _selectedvehicle = await this.model.vehicleType.findOne({ _id: vehicleTypeId }, { bundle_vehicle_ids: 1, is_bundle: 1 }).lean();

    console.log('_selectedvehicle ############', _selectedvehicle)

    const freelanceVehicleQuery: any = {
      status: 'active',
      driver_id: { $ne: null },
      vehicle_id: { $in: _selectedvehicle?.is_bundle === true ? _selectedvehicle?.bundle_vehicle_ids : vehicleTypeIds },
    };

    if (filter?.includes('wheel_chair'))
      freelanceVehicleQuery.wheel_chair_availabilty = true;
    if (filter?.includes('child_seat'))
      freelanceVehicleQuery.child_seat_availabilty = true;

    // console.log('freelanceVehicleQuery ############', freelanceVehicleQuery)

    const freelanceVehicles = await this.model.vehicle_detail.find(
      freelanceVehicleQuery,
      {
        driver_id: 1,
      },
    );

    // console.log('freelanceVehicles ############', freelanceVehicles)

    const drivers = await this.model.drivers.find(
      {
        _id: { $in: freelanceVehicles.map((v) => v.driver_id) },
        $or: [
          { vehicle_type_id: { $in: _selectedvehicle?.is_bundle === true ? _selectedvehicle?.bundle_vehicle_ids : vehicleTypeIds } },
          { alternate_vehicle_types: vehicleTypeIds }
        ]
      },
      { _id: 1 },
    );

    console.log('drivers ##############', drivers)

    eligibleDriverIds.push(
      ...drivers.map((v) => v._id.toString()),
    );

    /** ---------------- SALARIED DRIVERS ---------------- */
    const salariedVehicles = await this.model.vehicle_detail.find({
      status: 'active',
      vehicle_id: vehicleTypeId,
      driver_id: null,
      fleet_id: fleet_id ?? null,
    });

    if (!salariedVehicles.length) return eligibleDriverIds;

    const vehicleDetailIds = salariedVehicles.map((v) => v._id);

    const assignments: any = await this.model.VehicleAssignment.find({
      vehicle_detail_id: { $in: vehicleDetailIds },
      isActive: true,
      isDeleted: false,
      ...(fleet_id
        ? { owner: 'fleet', owner_id: fleet_id }
        : { owner: 'admin', owner_id: null }),
    }).populate('driver_id');

    for (const a of assignments) {
      if (!a.driver_id) continue;

      const tz = a.driver_id?.timeZone || 'Asia/Kolkata';
      let isAvailable = false;

      switch (a.assignment_type) {
        case 'permanent':
          isAvailable = true;
          break;

        case 'time_slot': {
          const bm = bookingTime.clone().tz(tz);
          const currentM = bm.hours() * 60 + bm.minutes();

          const [sh, sm] = a.start_time.split(':').map(Number);
          const [eh, em] = a.end_time.split(':').map(Number);

          const startM = sh * 60 + sm;
          const endM = eh * 60 + em;

          isAvailable =
            startM <= endM
              ? currentM >= startM && currentM <= endM
              : currentM >= startM || currentM <= endM;
          break;
        }

        case 'week_days': {
          const day = bookingTime.clone().tz(tz).format('dddd').toUpperCase();
          const rule = a.weekdays.find((w) => w.day === day);
          if (!rule) break;

          for (const slot of this.normalizeTimeSlots(rule.time_slots)) {
            const s = moment(slot.start_time, 'HH:mm').valueOf();
            const e = moment(slot.end_time, 'HH:mm').valueOf();
            if (bookingTime.valueOf() >= s && bookingTime.valueOf() <= e) {
              isAvailable = true;
              break;
            }
          }
          break;
        }

        case 'date_range': {
          const st = moment(a.start_date_time).tz(tz).valueOf();
          const et = moment(a.end_date_time).tz(tz).valueOf();
          isAvailable =
            bookingTime.valueOf() >= st && bookingTime.valueOf() <= et;
          break;
        }
      }

      if (isAvailable) {
        eligibleDriverIds.push(a.driver_id?._id.toString());
      }
    }

    return [...new Set(eligibleDriverIds)];
  }

  async updateFleetPassUsage(subscription: any) {
    try {
      if (subscription?.type === SubscriptionType.Limited) {
        const updatedSubscription =
          await this.model.FleetSubscription.findOneAndUpdate(
            {
              _id: subscription?._id,
            },
            {
              $set: {
                avail_on_rides:
                  (parseInt(subscription?.avail_on_rides) || 0) + 1,
              },
            },
            {
              new: true,
            },
          );

        if (updatedSubscription?.avail_on_rides >= updatedSubscription?.limit) {

          const subscription = await this.model.FleetSubscription.findOneAndUpdate({ _id: updatedSubscription?._id }, {
            $set: {
              limit_exceeded: true
            }
          }, {
            new: true
          });

          // update fleet payout mode if subscription mode is not available anymore
          const fleet = await this.model.Fleet.findOne({
            _id: subscription?.fleetId,
          });

          this.resolveFleetPayoutMode(fleet?._id?.toString());
        }
      }
    } catch (error) {
      console.log('error in pass_usage', error);
    }
  }

  async checkHaveActiveSubscription(driverId: string) {
    try {
      const driver = await this.model.drivers.findOne({
        _id: new mongoose.Types.ObjectId(driverId),
      });

      const currentTime: number = moment().utc().valueOf();
      let time = currentTime;

      const subscription = await this.model.DriverSubscription.aggregate([
        {
          $match: {
            driverId: new mongoose.Types.ObjectId(driverId),
            isActive: true,
            endDate: { $gte: time },
            limit_exceeded: false
          }
        },
        {
          $lookup: {
            from: 'subscriptions',
            let: { subscriptionId: '$subscriptionId' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$_id', '$$subscriptionId'] },
                      { $eq: ['$vehicleType', driver?.vehicle_type_id] },
                    ],
                  },
                },
              },
            ],
            as: 'subscriptionType',
          },
        },
        {
          $match: {
            subscriptionType: { $ne: [] }
          }
        },
        {
          $sort: {
            endDate: 1
          }
        }
      ]);

      return {
        isAvailable: subscription.length > 0,
        subscription: subscription?.[0] || null
      };
    } catch (error) {
      throw error;
    }
  }

  async calculateDistanceWithStops(
    pickUpLat: any,
    pickUpLong: any,
    dropLat: any,
    dropLong: any,
    stops: any[],
  ): Promise<number | null> {
    const apiKey = process.env.GOOGLEAPIKEY;
    try {
      let waypoints = '';

      if (stops) {
        waypoints = stops
          .map((stop) => `${stop.lat},${stop.long || stop.lng}`)
          .join('|');
      }

      const response = await axios.get(
        `https://maps.googleapis.com/maps/api/directions/json?origin=${pickUpLat},${pickUpLong}&destination=${dropLat},${dropLong}&waypoints=${waypoints}&key=${apiKey}`,
      );

      const routes = response.data.routes;
      if (routes && routes.length > 0) {
        // Sum up distances of all legs in the route
        let totalDistance = 0;
        routes.forEach((route) => {
          route.legs.forEach((leg) => {
            totalDistance += leg.distance.value;
          });
        });
        const distance: any = (totalDistance / 1000).toFixed(2); // Convert meters to kilometers
        return distance;
      } else {
        throw new Error('No routes found');
      }
    } catch (error) {
      console.error('Error:', error);
      throw error;
    }
  }

  async calculateDistanceWithStopsForLogs(
    pickUpLat: any,
    pickUpLong: any,
    dropLat: any,
    dropLong: any,
    stops: any[],
  ): Promise<number> {
    // Convert everything into a single ordered list of points
    const points = [
      { lat: pickUpLat, lng: pickUpLong },
      ...stops.map((s) => ({ lat: s.lat, lng: s.lng || s.long })), // same behavior as your code
      { lat: dropLat, lng: dropLong },
    ];

    // Haversine helper
    const toRad = (val: number) => (val * Math.PI) / 180;

    const haversine = (p1: any, p2: any) => {
      const R = 6371000; // meters
      const lat1 = toRad(Number(p1.lat));
      const lat2 = toRad(Number(p2.lat));
      const dLat = lat2 - lat1;

      const lng1 = toRad(Number(p1.lng));
      const lng2 = toRad(Number(p2.lng));
      const dLng = lng2 - lng1;

      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return R * c; // meters
    };

    let total = 0;

    // Sum distances between consecutive segments
    for (let i = 0; i < points.length - 1; i++) {
      total += haversine(points[i], points[i + 1]);
    }

    // return in km (same format as your Google function)
    return Number((total / 1000).toFixed(3));
  }

  async getPlaceNameByCoords(lat: string, lng: string) {
    try {
      const apiKey = process.env.GOOGLEAPIKEY;
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}`;

      const response = await axios.get(url);
      const data = response.data;

      return data?.results?.[0]?.formatted_address || '';
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async getDuration(
    pickUpLat: string,
    pickUpLong: string,
    driverLat: string,
    driverLong: string,
  ): Promise<string> {
    try {
      const url = `https://maps.googleapis.com/maps/api/distancematrix/json?units=metric&origins=${driverLat},${driverLong}&destinations=${pickUpLat},${pickUpLong}&key=${process.env.GOOGLEAPIKEY}`;

      const response = await axios.get(url);
      const data = response.data;

      if (data.status === 'OK') {
        const duration = data.rows[0].elements[0].duration.text;
        return duration;
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }
  async calculate_radius_distance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Radius of the earth in km
    const qqq = await this.deg2rad(lat1); // deg2rad below
    const www = await this.deg2rad(lat2);
    const dLat = await this.deg2rad(lat2 - lat1); // deg2rad below
    const dLon = await this.deg2rad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(qqq) * Math.cos(www) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const d = R * c; // Distance in km
    return d;
  }



  async isAnyBookingScheduled(driver_id: string, agent_customer_id?: string) {
    try {
      const current_time = moment().valueOf();

      let query: any = {
        booking_type: BookingType.Schedule,
        booking_status: BookingStatus.Accept,
        schedule_date: {
          $lt: moment(current_time).add(15, 'minutes').valueOf(),
        },
      };

      if (driver_id) {
        query.driver_id = driver_id;
      } else if (agent_customer_id) {
        query.agent_customer_id = agent_customer_id;
        query.driver_id = null; // Agent bookings before assignment have null driver_id
      } else {
        return {
          isBookingScheduled: false,
          scheduledBooking: null,
        };
      }

      const schedule_booking = await this.model.booking.findOne(query);

      if (schedule_booking) {
        if (schedule_booking.driver_id) {
          await this.model.drivers.updateOne(
            { _id: schedule_booking.driver_id },
            { current_booking: schedule_booking._id },
          );
        }

        if (schedule_booking.customer_id) {
          await this.model.customers.updateOne(
            { _id: schedule_booking.customer_id },
            { current_booking: schedule_booking._id },
          );
        } else if (schedule_booking.agent_customer_id) {
          await this.model.agentCustomers.updateOne(
            { _id: schedule_booking.agent_customer_id },
            { current_booking: schedule_booking._id },
          );
        }

        await this.model.booking.updateOne(
          { _id: schedule_booking._id },
          {
            is_ride_started: true,
            booking_type: BookingType.Current,
          },
        );

        return {
          isBookingScheduled: true,
          scheduledBooking: schedule_booking,
        };
      }

      return {
        isBookingScheduled: false,
        scheduledBooking: null,
      };
    } catch (error) {
      throw error;
    }
  }

  async finishPayment(
    paymentType: PaymentType,
    booking,
    payer, // customer OR company OR agent
    language: string,
    isBookingScheduled: boolean,
    scheduledBooking?,
  ) {
    try {
      if (!paymentType) {
        throw new HttpException(
          {
            error_code: 'INVALID_PAYMENT_TYPE',
            error_description: 'Payment type is required',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      let passAvailability = null;

      switch (paymentType) {
        case PaymentType.Pass: {
          passAvailability =
            await this.checkHaveActivePassForBooking(payer._id, {
              vehicle_id: booking.vehicle_id,
              time: booking?.schedule_date ?? booking?.created_at,
            });

          if (!passAvailability?.isAvailable) {
            throw new HttpException(
              {
                error_code: 'NO_ACTIVE_PASS',
                error_description: 'No active pass available for this booking.',
              },
              HttpStatus.BAD_REQUEST,
            );
          }

          break;
        }

        // case PaymentType.Credit: {
        //   const totalAmountHave = payer.credit_limit + payer.wallet_balance;

        //   if (totalAmountHave < booking.total_amount) {
        //     const title = await this.localization(
        //       language,
        //       'insufficient_fund_title',
        //     );
        //     const desc = await this.localization(
        //       language,
        //       'insufficient_fund_descrpition',
        //     );

        //     throw new HttpException(
        //       {
        //         error_code: title[language],
        //         error_description: desc[language],
        //       },
        //       HttpStatus.BAD_REQUEST,
        //     );
        //   }

        //   if (payer.hold_balance) payer.hold_balance = payer.hold_balance - booking.total_amount;

        //   // wallet deduction
        //   await this.model.wallet.create({
        //     company_id: payer._id,
        //     booking_id: booking._id,
        //     amount: booking.total_amount,
        //     status: 'deduct',
        //   });

        //   break;
        // }

        case PaymentType.Wallet: {

          console.log("PaymentType.Wallet..........................")

          // if (booking.company_id) {
          //   const company = await this.model.CompanyModel.findOne({ _id: booking.company_id });
          //   // const customer = await this.model.customers.findOne({ _id: booking.customer_id });

          //   const totalWalletBalance = company?.wallet_balance;
          //   const amountToPay = Number(company?.pending_amount) + Number(booking?.total_amount);

          //   if (totalWalletBalance >= amountToPay) {
          //     let total_add_amount = 0;
          //     let total_deduct_amount = 0;

          //     await this.model.wallet.create({
          //       company_id: company._id,
          //       booking_id: booking._id,
          //       amount: amountToPay,
          //       status: 'deduct',
          //     });

          //     //update customer wallet balance
          //     const add_money = await this.model.wallet.find({
          //       company_id: company.id,
          //       status: 'add',
          //     });

          //     const deduct_money = await this.model.wallet.find({
          //       company_id: company.id,
          //       status: 'deduct',
          //     });

          //     for (const add of add_money) {
          //       total_add_amount += add.amount;
          //     }
          //     for (const deduct of deduct_money) {
          //       total_deduct_amount += deduct.amount;
          //     }

          //     const total_wallet_balance = (
          //       total_add_amount - total_deduct_amount
          //     ).toFixed(2);

          //     // update driver pending amounts as settled
          //     await this.model.CompanyModel.updateOne(
          //       { _id: company._id },
          //       {
          //         wallet_balance: total_wallet_balance,
          //         pending_amount: 0,
          //         hold_balance: Number(company.hold_balance) - Number(amountToPay)
          //       },
          //     );

          //   } else {

          //     const key1 = 'insufficient_fund_title';
          //     const key2 = 'insufficient_fund_descrpition';

          //     const insufficient_fund_title = await this.localization(
          //       language,
          //       key1,
          //     );

          //     const insufficient_fund_descrpition =
          //       await this.localization(language, key2);

          //     throw new HttpException(
          //       {
          //         error_code: insufficient_fund_title[language],
          //         error_description: insufficient_fund_descrpition[language],
          //       },
          //       HttpStatus.BAD_REQUEST,
          //     );
          //   }
          // } else {

          if (!booking.company_id) {

            const customer = await this.model.customers.findOne({ _id: booking.customer_id });

            const totalWalletBalance = customer?.wallet_balance;
            const amountToPay = Number(customer?.pending_amount) + Number(booking?.total_amount);

            if (totalWalletBalance >= amountToPay) {
              let total_add_amount = 0;
              let total_deduct_amount = 0;

              await this.model.wallet.create({
                customer_id: customer._id,
                booking_id: booking._id,
                amount: amountToPay,
                status: 'deduct',
              });

              //update customer wallet balance
              const add_money = await this.model.wallet.find({
                customer_id: customer.id,
                status: 'add',
              });

              const deduct_money = await this.model.wallet.find({
                customer_id: customer.id,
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

              // update driver pending amounts as settled
              await this.model.customers.updateOne(
                { _id: customer._id },
                {
                  wallet_balance: total_wallet_balance,
                  pending_amount: 0,
                },
              );

            } else {
              const key1 = 'insufficient_fund_title';
              const key2 = 'insufficient_fund_descrpition';

              const insufficient_fund_title = await this.localization(
                language,
                key1,
              );

              const insufficient_fund_descrpition =
                await this.localization(language, key2);

              throw new HttpException(
                {
                  error_code: insufficient_fund_title[language],
                  error_description: insufficient_fund_descrpition[language],
                },
                HttpStatus.BAD_REQUEST,
              );
            }

          }
          // }

          break;

        }


      }

      const customer = await this.model.customers.findOneAndUpdate({
        _id: booking.customer_id
      }, {
        $set: {
          pending_amount: 0
        }
      });

      // common calculation method
      let {
        admin_commission_amount,
        payout_amount,
        payoutOwnerId,
        payoutTo,
        isSalaried,
        taxAmountForAdmin,
        taxAmountForDriver,
      } = await this.newCalculatePayout(booking);

      console.log({
        admin_commission_amount,
        payout_amount,
        payoutOwnerId,
        payoutTo
      });

      // add cancellation charges to total and admin commission in cash case
      let totalAmount = Number(booking.total_amount);
      const pendingAmount = Number(customer?.pending_amount || 0);

      if (paymentType === PaymentType.Cash && pendingAmount > 0) {

        totalAmount += pendingAmount;
        admin_commission_amount += pendingAmount;

      }

      // creating document of payment for booking
      await this.model.payments.findOneAndUpdate(
        {
          booking_id: booking._id,
          [payoutTo === 'fleet' ? 'fleet_id' : 'driver_id']:
            payoutOwnerId,
        },
        {
          $set: {
            ...(booking?.company_id
              ? { company_id: payer._id }
              : { customer_id: payer._id }),

            amount: totalAmount,
            commision_amount: admin_commission_amount.toFixed(2),
            // agent_commission: booking.agent_commission,
            payout_amount: payout_amount.toFixed(2),
            status: 'completed',
            payment_type: paymentType,
            pending_amount_status: 'due',

            ...(paymentType === 'pass' && {
              pass_id: passAvailability?.pass?._id,
            }),
            admin_gst_amount: taxAmountForAdmin,
            driver_gst_amount: taxAmountForDriver,
            tip_amount: Number(booking?.tip_amount || 0),
            created_at: Date.now(),
          },
          $setOnInsert: {
            booking_id: booking._id,
            // if driver is Utrav's salaried don't store driver id as payment is being settled outside the app
            ...(isSalaried
              ? {}
              : {
                [payoutTo === 'fleet' ? 'fleet_id' : 'driver_id']:
                  payoutOwnerId,
              }),
          },
        },
        { upsert: true },
      );

      await this.model.booking.findOneAndUpdate(
        { _id: booking._id },
        {
          $set: {
            payment_confirmed: true,
            is_salaried_booking: isSalaried
          }
        },
      );

      this.getReciept(
        booking._id.toString(),
        payer?.timeZone || payer?.timezone || 'Asia/Kolkata',
      );

      if (!isBookingScheduled) {
        await this.model.customers.updateOne(
          { _id: booking.customer_id },
          { current_booking: null },
        );

        const driver = await this.model.drivers.findOne({ _id: booking.driver_id });

        const driverBooking = await this.model.booking.findOne({ _id: driver?.current_booking });

        if (driverBooking?.booking_status === "completed") {
          await this.model.drivers.updateOne(
            { _id: booking.driver_id },
            { current_booking: null, ride_status: 'free' },
          );
        }

      }

      const driverSessions = await this.model.sessions.find({
        user_id: booking.driver_id,
        scope: 'driver',
      });

      if (isBookingScheduled) {
        const customerSessions = await this.model.sessions.find({
          user_id: scheduledBooking.customer_id,
          scope: 'customer',
        });
      } else {
        const title = await this.localization(
          language,
          'payment_done_title',
        );

        const desc = await this.localization(
          language,
          'payment_done_description',
        );

        for (const s of driverSessions) {
          this.send_notification(
            {
              title: title?.[language],
              message: desc?.[language],
            },
            s.fcm_token,
            {
              type: 'payment_done',
              title: title?.[language],
              body: desc?.[language],
            },
          );
        }
      }

      const config = await this.model.appConfiguration.findOne({});

      if (config?.payout_mode === 'IMMEDIATE' && payoutTo === 'driver') {
        this.transferImmediatePayout(booking._id);
      }

      const completed = await this.localization(
        language,
        'payment_completed',
      );

      return { message: completed?.[language] };
    } catch (error) {
      console.log(error, '<---- finishPayment');
      throw error;
    }
  }

  async calculateEstimatedTimeInMinutes(lat1: string, lon1: string, lat2: string, lon2: string) {

    try {

      const url = `https://maps.googleapis.com/maps/api/distancematrix/json?units=metric&origins=${lat1},${lon1}&destinations=${lat2},${lon2}&mode=driving&departure_time=now&traffic_model=best_guess&key=${process.env.GOOGLEAPIKEY}`;

      const response = await axios.get(url);
      const data = response.data;

      if (data.status === 'OK') {
        const duration = Number(data?.rows?.[0]?.elements[0]?.duration?.value || 0) / 60;
        return duration;
      }

    } catch (error) {

      console.log('error', error);
      throw error;

    }

  }

  async cal(lat1, lon1, lat2, lon2) {
    const R = 6371; // Radius of the earth in km
    const qqq = await this.deg2rad(lat1); // deg2rad below
    const www = await this.deg2rad(lat2);
    const dLat = await this.deg2rad(lat2 - lat1); // deg2rad below
    const dLon = await this.deg2rad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(qqq) * Math.cos(www) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const d = R * c; // Distance in km
    return d;
  }
  async deg2rad(deg) {
    return deg * (Math.PI / 180);
  }

  async updateDriverLocationLogs(driver_id: string) {
    try {
      // const driver = await this.model.drivers.findOne({ _id: driver_id });
      const driver = await this.model.drivers.findOne(
        { _id: driver_id },
        {
          _id: 1,
          name: 1,
          email: 1,
          phone: 1,
          country_code: 1,
          image: 1,
          latitude: 1,
          longitude: 1,
          service_prefrence: 1,
        },
      );

      if (!driver) {
        return;
      }

      if (driver?.status === status.Online) {
        if (!driver?.way_points || driver?.way_points?.length === 0) {
          return;
        }

        const appConfig = await this.model.appConfiguration.findOne({});

        // idle case
        if (driver?.ride_status === ride_status.free) {
          if (appConfig?.logs_required?.idle) {
            const totalDistanceTravelled =
              await this.calculateDriverTravelledDistance(driver);
            if (totalDistanceTravelled > 0) {
              const log = await this.model.DriverLocationLogs.create({
                driver_id: driver_id,
                phase: Phase.IDLE,
                start_time: driver?.phase_start_at || moment().utc().valueOf(),
                end_time: moment().utc().valueOf(),
                way_points: driver?.way_points || [],
                distance: totalDistanceTravelled,
              });
              console.log('Log created:-', log);
            }
          }

          const waypoints = [];

          if (driver?.latitude && driver?.longitude) {
            waypoints.push({ lat: driver?.latitude, lng: driver?.longitude });
          }

          const driverUpdated = await this.model.drivers.findOneAndUpdate(
            { _id: driver_id },
            {
              $set: {
                phase_start_at: moment().utc().valueOf(),
                way_points: waypoints,
              },
            },
            { new: true },
          );
        } else if (driver?.ride_status === ride_status.busy) {
          const booking = await this.model.booking.findOne({
            _id: driver?.current_booking,
          });
          if (!booking) {
            return;
          }

          // going to pickup case
          if (
            !booking?.ride_status &&
            booking?.booking_status === BookingStatus.Accept
          ) {
            if (appConfig?.logs_required?.going_to_pickup) {
              const totalDistanceTravelled =
                await this.calculateDriverTravelledDistance(driver);
              if (totalDistanceTravelled > 0) {
                const log = await this.model.DriverLocationLogs.create({
                  driver_id: driver_id,
                  phase: Phase.GOING_TO_PICKUP,
                  start_time:
                    driver?.phase_start_at || moment().utc().valueOf(),
                  end_time: moment().utc().valueOf(),
                  way_points: driver?.way_points || [],
                  distance: totalDistanceTravelled,
                  ride_id: booking._id,
                });
                console.log('Log created:-', log);
              }
            }

            const waypoints = [];

            if (driver?.latitude && driver?.longitude) {
              waypoints.push({ lat: driver?.latitude, lng: driver?.longitude });
            }

            const driverUpdated = await this.model.drivers.findOneAndUpdate(
              { _id: driver_id },
              {
                $set: {
                  phase_start_at: moment().utc().valueOf(),
                  way_points: waypoints,
                },
              },
              { new: true },
            );

            console.log('Driver updated:-', driverUpdated);
          }
          // on ride case
          else {
            if (appConfig?.logs_required?.on_ride) {
              const totalDistanceTravelled =
                await this.calculateDriverTravelledDistance(driver);
              if (totalDistanceTravelled > 0) {
                const log = await this.model.DriverLocationLogs.create({
                  driver_id: driver_id,
                  phase: Phase.ON_RIDE,
                  start_time:
                    driver?.phase_start_at || moment().utc().valueOf(),
                  end_time: moment().utc().valueOf(),
                  way_points: driver?.way_points || [],
                  distance: totalDistanceTravelled,
                  ride_id: booking._id,
                });
                console.log('Log created:-', log);
              }
            }

            const waypoints = [];

            if (driver?.latitude && driver?.longitude) {
              waypoints.push({ lat: driver?.latitude, lng: driver?.longitude });
            }

            const driverUpdated = await this.model.drivers.findOneAndUpdate(
              { _id: driver_id },
              {
                $set: {
                  phase_start_at: moment().utc().valueOf(),
                  way_points: waypoints,
                },
              },
              { new: true },
            );

            console.log('Driver updated:-', driverUpdated);
          }
        }
      } else {
        const waypoints = [];

        if (driver?.latitude && driver?.longitude) {
          waypoints.push({ lat: driver?.latitude, lng: driver?.longitude });
        }

        // const driverUpdated = await this.model.drivers.findOneAndUpdate(
        //   { _id: driver_id },
        //   {
        //     $set: {
        //       phase_start_at: moment().utc().valueOf(),
        //       way_points: waypoints,
        //     },
        //   },
        //   { new: true },
        // );

        const driverUpdated = await this.model.drivers.findOneAndUpdate(
          { _id: driver_id },
          {
            $set: {
              phase_start_at: moment().utc().valueOf(),
              way_points: waypoints,
            },
          },
          {
            new: true,
            projection: {
              _id: 1,
              name: 1,
              email: 1,
              phone: 1,
              country_code: 1,
              image: 1,
              latitude: 1,
              longitude: 1,
              service_prefrence: 1,
              phase_start_at: 1,
              way_points: 1,
            },
          },
        ).lean();

        console.log('Driver updated:-', driverUpdated);
      }
    } catch (error) { }
  }

  async calculateDriverTravelledDistance(driver: any) {
    try {
      if (!driver?.way_points || driver.way_points.length < 2) {
        return 0;
      }

      const waypoints = driver.way_points;
      const chunkSize = 12;
      let totalDistance = 0;

      for (let i = 0; i < waypoints.length - 1; i += chunkSize - 1) {
        const startIndex = i;
        const endIndex = Math.min(i + chunkSize - 1, waypoints.length - 1);

        const chunk = waypoints.slice(startIndex, endIndex + 1);

        if (chunk.length < 2) continue;

        const origin = chunk[0];
        const destination = chunk[chunk.length - 1];
        const midPoints = chunk.slice(1, chunk.length - 1);

        const distance = await this.calculateDistanceWithStopsForLogs(
          origin?.lat,
          origin?.lng,
          destination?.lat,
          destination?.lng,
          midPoints,
        );

        console.log('Distance:-', distance);
        totalDistance += Number(distance) || 0;
      }

      return totalDistance * 1.1;
    } catch (error) {
      console.error('Error calculating driver travelled distance:', error);
      return 0;
    }
  }

  calculateAgentPayableAmount(booking) {
    const refundAmount = booking.total_amount - booking.agent_commission;
    return refundAmount;
  }

  async refund(
    booking,
    refundAmount: number,
  ) {

    const payment_gateway = booking?.payment_gateway?.toLowerCase() || 'stripe';
    let refund;

    switch (payment_gateway) {
      case 'stripe':

        console.log("refund amount in stripe : ", refundAmount)
        refund = await this.stripeService.createRefund(booking.stripe_intent_id, refundAmount);
        console.log("refund in stripe : ", refund)
        booking.cancelled_by = 'agent';
        booking.cancelled_reason = 'Booking Cancelled by Agent';
        booking.booking_status = BookingStatus.Cancelled;
        booking.refund_confirmed = true;
        await booking.save();
        break;
      case 'razorpay':

        refund = await this.razorpayService.createRefund(booking.payment_id, refundAmount);
        console.log("refund in razorpay : ", refund)
        booking.cancelled_by = 'agent';
        booking.cancelled_reason = 'Booking Cancelled by Agent';
        booking.booking_status = BookingStatus.Cancelled;
        booking.refund_confirmed = true;
        await booking.save();

        break;
      case 'cashfree':

        refund = await this.cashfreeService.createRefund(booking.cashfree_refund_id, refundAmount, booking.booking_id);
        console.log("refund in cashfree : ", refund)
        booking.cancelled_by = 'agent';
        booking.cancelled_reason = 'Booking Cancelled by Agent';
        booking.booking_status = BookingStatus.Cancelled;
        booking.refund_confirmed = true;
        await booking.save();

        break;
    }

    return refund;

  }

  send_notification = async (
    pushData: any,
    fcm_tokens: any,
    data: any,
    device_type?: string,
  ) => {
    try {
      const stringData: { [key: string]: string } = {};
      console.log('send_notification data ==>>', data)
      for (const key in data) {
        if (data.hasOwnProperty(key)) {
          stringData[key] = String(data[key]);
        }
      }
      if (data['booking']) {
        stringData['booking'] = JSON.stringify(data['booking']);
      }
      // Validate FCM token
      if (
        !fcm_tokens ||
        typeof fcm_tokens !== 'string' ||
        fcm_tokens.trim() === ''
      ) {
        throw new Error('Invalid FCM token');
      }
      // Validate pushData
      if (!pushData.title || !pushData.message) {
        throw new Error('Invalid pushData: title and message are required');
      }

      const isAndroidBookingRequest =
        data.type === 'booking_request' && device_type === 'android';
      const isIOSBookingRequest =
        data.type === 'booking_request' && device_type === 'ios';

      console.log('isIOSBookingRequest', isIOSBookingRequest)
      const notificationBlock = isAndroidBookingRequest
        ? undefined
        : {
          title: pushData.title,
          body: pushData.message,
        };

      console.log('send_notification stringData ==>>', stringData)


      const payload: admin.messaging.Message = {
        data: stringData,
        ...(notificationBlock ? { notification: notificationBlock } : {}),
        ...(isAndroidBookingRequest
          ? {
            //android notificatin option changes only for booking request
            android: {
              priority: 'high',
              collapseKey: 'ride_request',
              data: {
                content_available: 'true',
              },
            },
          }
          : {
            android: {
              priority: 'high',
              ttl: 60 * 1000,
              collapseKey: 'ride_request',
              notification: {
                sound: 'sound',
                channelId:
                  'com.google.firebase.messaging.default_notification_channel_id2',
              },
            },
          }),
        ...(isIOSBookingRequest
          ? {
            apns: {
              headers: {
                'apns-expiration': `${Math.floor((Date.now() + 60000) / 1000)}`,
                'apns-priority': '10',
              },
              payload: {
                aps: {
                  sound: 'sound.caf',
                  contentAvailable: true,
                  category: 'ride_request',
                  alert: {
                    title: pushData.title,
                    subtitle: 'Long press to accept or reject',
                    body: pushData.message,
                  },
                },
              },
            },
          }
          : {}),
        token: fcm_tokens, // Specify the single device token here
      };

      console.log('notification payload');
      const response = await this.firebaseAdmin.messaging().send(payload);
      console.log('Notification sent successfully:', response);
    } catch (error) {
      // console.error('Error sending notification:', error);
      console.error('Error sending notification:', error?.message);
    }
  };

  calculatePlatformCommission(amount: number, pricing: any) {
    if (pricing?.app_commission_unit == CommissionUnit.Fixed) {
      return pricing?.app_commission_value;
    } else {
      return (
        ((Number(amount) || 0) * (Number(pricing?.app_commission_value) || 0)) /
        100
      );
    }
  }

  calculateCityFeeCommission(amount: number, pricing: any) {
    if (pricing?.app_commission_unit == CommissionUnit.Fixed) {
      return pricing?.app_commission_value;
    } else {
      return (
        ((Number(amount) || 0) * (Number(pricing?.app_commission_value) || 0)) /
        100
      );
    }
  }

  async getRoutePolyline(origin, destination, waypoints) {
    const API_KEY = process.env.GOOGLEAPIKEY;

    const batches = [];
    for (let i = 0; i < waypoints?.length || 0; i += 25) {
      batches.push(waypoints.slice(i, i + 25));
    }

    let fullDecoded = [];

    console.log('batches', batches);

    let start = origin;

    if (batches.length === 0) {
      const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${start.lat},${start.lng}&destination=${destination.lat},${destination.lng}&key=${API_KEY}`;

      console.log('url', url);

      const res = await axios.get(url);

      console.log('res', res);

      if (res?.data?.routes?.length === 0) return '';

      const encoded = res?.data?.routes[0].overview_polyline.points;

      return encoded;
    }

    for (const batch of batches) {
      const wp = batch.map((p) => `${p?.lat},${p?.lng}`).join('|');

      console.log('wp', wp);

      const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${start.lat},${start.lng}&destination=${destination.lat},${destination.lng}&waypoints=${wp}&key=${API_KEY}`;

      console.log('url', url);

      const res = await axios.get(url);

      console.log('res', res);

      if (res?.data?.routes?.length === 0) continue;

      const encoded = res?.data?.routes[0].overview_polyline.points;

      const decoded = polyline.decode(encoded);

      // console.log('decoded', decoded);

      fullDecoded.push(...decoded);

      // console.log('fullDecoded', fullDecoded);

      const last = batch[batch.length - 1];
      start = { lat: last[0], lng: last[1] };
    }

    return polyline.encode(fullDecoded);
  }

  async calculateDriverPayoutData(driverId: string) {
    const [payments, cashPayments, referralsAdded, referralsDeducted] =
      await Promise.all([
        this.model.payments.find({
          driver_id: driverId,
          payout_to_driver: 'pending',
        }),
        this.model.payments.find({
          driver_id: driverId,
          payout_to_driver: 'pending',
          payment_type: 'cash',
        }),
        this.model.wallet.find({
          driver_id: driverId,
          wallet_type: { $in: ['from_driver_refer', 'for_owner_refer'] },
          status: 'add',
        }),
        this.model.wallet.find({
          driver_id: driverId,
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
    const bookingDocs = await this.model.booking.find({
      _id: { $in: bookingIds },
    });

    const bookingMap: Record<string, any> = {};
    bookingDocs.forEach((b) => {
      bookingMap[b?._id?.toString()] = b;
    });

    for (const c of cashPayments) {
      totalCashEarning += Number(c?.amount || 0);

      if (c.pending_amount_status !== 'no_due') {
        unpaidCash += Number(c?.amount || 0);
      } else {
        settledCash += Number(c?.payout_amount || 0);
      }
    }

    for (const p of payments) {
      const b = bookingMap[p.booking_id?.toString()];

      numberOfTrips++;

      totalBaseFare += Number(b?.base_fee || 0);
      totalTip += Number(b?.tip_driver || 0);
      totalToll += Number(b?.toll_price || 0);

      totalEarningAmount += Number(p?.amount || 0);
      totalCommissionAmount += Number(p?.commision_amount || 0);

      // GST
      totalPayoutAmount += Number(p?.amount || 0);
      totalPayoutAmount -= Number(p?.commision_amount || 0);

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



  async generateStaticRouteImage(origin, destination, waypoints) {
    try {
      const GOOGLE_KEY = process.env.GOOGLEAPIKEY;
      const encodedPolyline = await this.getRoutePolyline(
        origin,
        destination,
        waypoints,
      );
      console.log('origin', origin);
      console.log('destination', destination);
      console.log('waypoints', waypoints);
      console.log('encodedPolyline', encodedPolyline);
      const staticMapUrl =
        `https://maps.googleapis.com/maps/api/staticmap` +
        `?size=600x300` +
        `&markers=icon:https://demoprojectsbucket.sgp1.digitaloceanspaces.com/dev/round.png|${origin.lat},${origin.lng}` +
        `&markers=size:small|${destination.lat},${destination.lng}` +
        `&path=weight:5|color:blue|enc:${encodedPolyline}` +
        `&key=${GOOGLE_KEY}`;

      return { staticMapUrl };
    } catch (error) {
      console.error('Error generating static route image:', error);
      return { staticMapUrl: null };
    }
  }

  async payment_with_cash(
    booking,
    language,
    scheduleBooking,
    schedule_booking,
  ) {
    try {
      console.log('scheduleBooking.................', scheduleBooking);

      const customer = await this.model.customers
        .findOne({ _id: booking.customer_id })
        .populate('referral_id');

      const {
        admin_commission_amount,
        commission_type,
        payout_amount,
        commission_gst,
        payout_gst,
        app_commission,
        payoutOwnerId,
        payoutTo,
      } = await this.calculateFare(booking);

      await this.model.payments.findOneAndUpdate(
        { booking_id: booking._id },
        {
          $set: {
            customer_id: booking.customer_id,
            [payoutTo === 'fleet' ? 'fleet_id' : 'driver_id']: payoutOwnerId,
            amount: booking.total_amount,
            commision_amount: admin_commission_amount.toFixed(2),
            payout_amount: payout_amount.toFixed(2),
            status: 'completed',
            payment_type: 'cash',
            pending_amount_status: 'due',
          },
          $setOnInsert: {
            booking_id: booking._id,
            created_at: Date.now(),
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
          app_commission: app_commission,
          commission_type: commission_type,
        },
      );

      this.getReciept(
        booking?._id?.toString(),
        customer?.timeZone || 'Asia/Kolkata',
      );

      const fcm_token = await this.model.sessions.find({
        user_id: booking.driver_id,
        scope: 'driver',
      });

      // ======================================================
      // SCHEDULE BOOKING FLOW
      // ======================================================
      if (scheduleBooking === true) {
        const cus_fcm_token = await this.model.sessions.find({
          user_id: schedule_booking.customer_id,
          scope: 'customer',
        });

        // ---------- DRIVER TEMPLATE ----------
        const driverTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: 'DRIVER_RIDE_COMPLETED_NEXT_SCHEDULED',
          }).lean();

        if (!driverTemplate || !driverTemplate[language]) {
          throw new Error(
            'Driver scheduled ride notification template not found',
          );
        }

        for (const fcmTokens of fcm_token) {
          await this.send_notification(
            {
              title: driverTemplate[language].title,
              message: driverTemplate[language].body,
            },
            fcmTokens.fcm_token,
            {
              booking: schedule_booking,
              type: 'dispatcher_request',
              title: driverTemplate[language].title,
              body: driverTemplate[language].body,
            },
          );
        }

        // ---------- CUSTOMER TEMPLATE ----------
        const customerTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: 'CUSTOMER_NEXT_SCHEDULED_RIDE_REMINDER',
          }).lean();

        if (!customerTemplate || !customerTemplate[language]) {
          throw new Error(
            'Customer scheduled ride reminder template not found',
          );
        }

        for (const fcmTokens of cus_fcm_token) {
          await this.send_notification(
            {
              title: customerTemplate[language].title,
              message: customerTemplate[language].body,
            },
            fcmTokens.fcm_token,
            {
              booking: schedule_booking,
              type: 'dispatcher_request',
              title: customerTemplate[language].title,
              body: customerTemplate[language].body,
            },
          );
        }

        // ======================================================
        // NORMAL RIDE COMPLETION FLOW
        // ======================================================
      } else {
        if (booking?.requested_by !== RequestedBy.Driver) {
          await this.model.customers.updateOne(
            { _id: booking.customer_id },
            { current_booking: null },
          );
        }

        await this.model.drivers.updateOne(
          { _id: booking.driver_id },
          { current_booking: null, ride_status: 'free' },
        );

        // ---------- PAYMENT DONE TEMPLATE ----------
        const paymentDoneTemplate =
          await this.model.NotificationTemplateModel.findOne({
            key: 'PAYMENT_DONE',
          }).lean();

        if (!paymentDoneTemplate || !paymentDoneTemplate[language]) {
          throw new Error('Payment done notification template not found');
        }

        for (const fcmTokens of fcm_token) {
          await this.send_notification(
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
      }

      const config = await this.model.appConfiguration.findOne();
      if (config?.payout_mode === 'IMMEDIATE') {
        this.transferImmediatePayout(booking?._id);
      }

      const localization = await this.localization(
        language,
        'payment_completed',
      );

      return { message: localization[language] };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  //old notification function
  // send_notification = async (pushData: any, fcm_tokens: any, data: any) => {
  //   try {
  //     const stringData: { [key: string]: string } = {};
  //     for (const key in data) {
  //       if (data.hasOwnProperty(key)) {
  //         stringData[key] = String(data[key]);
  //       }
  //     }
  //     if (data["booking"]) {
  //       stringData["booking"] = JSON.stringify(data["booking"]);
  //     }
  //     // Validate FCM token
  //     if (!fcm_tokens || typeof fcm_tokens !== 'string' || fcm_tokens.trim() === '') {
  //       throw new Error('Invalid FCM token');
  //     }
  //     // Validate pushData
  //     if (!pushData.title || !pushData.message) {
  //       throw new Error('Invalid pushData: title and message are required');
  //     }

  //     const payload: admin.messaging.Message = {
  //       data: stringData,
  //       notification: {
  //         title: pushData.title,
  //         body: pushData.message,
  //       },
  //       android: {
  //         priority: "high",
  //         notification: {
  //           sound: "default",
  //         },
  //       },
  //       apns: {
  //         payload: {
  //           aps: {
  //             contentAvailable: true,
  //             sound: "default",
  //           },
  //         },
  //       },
  //       token: fcm_tokens  // Specify the single device token here
  //     };
  //     const response = await this.firebaseAdmin.messaging().send(payload);
  //     console.log('Notification sent successfully:', response);
  //   } catch (error) {
  //     console.error('Error sending notification:', error);
  //   }
  // };

  async localization(language, key) {
    try {
      const data = await this.model.language.findOne({ key: key });
      return data;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async set_options(pagination: number, limit: number) {
    try {
      let options: any = {
        lean: true,
        sort: { _id: -1 },
      };
      if (pagination == undefined && limit == undefined) {
        options = {
          lean: true,
          sort: { _id: -1 },
          limit: 100,
          pagination: 0,
          skip: 0,
        };
      } else if (pagination == undefined && typeof limit != undefined) {
        options = {
          lean: true,
          sort: { _id: -1 },
          limit: Number(limit),
          skip: 0,
        };
      } else if (typeof pagination != undefined && limit == undefined) {
        options = {
          lean: true,
          sort: { _id: -1 },
          skip: Number(pagination) * Number(process.env.DEFAULT_LIMIT),
          limit: Number(process.env.DEFAULT_LIMIT),
        };
      } else if (typeof pagination != undefined && typeof limit != undefined) {
        options = {
          lean: true,
          sort: { _id: -1 },
          limit: Number(limit),
          skip: 0 + (pagination - 1) * limit,
        };
      }
      return options;
    } catch (err) {
      throw err;
    }
  }

  async sendotp(otp, phone): Promise<any> {
    try {
      let twilio_client = twillio(
        process.env.TWILIO_ACCOUNT_SID,
        process.env.TWILIO_AUTH_TOKEN,
      );
      console.log('otp');
      console.log('phone', phone);

      return twilio_client.messages.create({
        body: `DO NOT SHARE this code with anyone for account safety. \n\nYour Utrav Account verification code is: ${otp}`,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: '+' + phone,
      });
    } catch (error) {
      throw error;
    }
  }

  async sendOtpSMS(otp, country_code, phone): Promise<any> {
    try {
      console.log("Sending OTP", otp, "to", country_code, phone);
      const url = "https://control.msg91.com/api/v5/flow/";

      const payload = {
        template_id: this.templateId,
        sender: this.senderId,
        mobiles: `${country_code}${phone}`,
        var: otp
      };

      const headers = {
        authkey: this.authKey,
        'Content-Type': 'application/json',
      };
      // const payload = {
      //   sender: this.senderId,
      //   template_id: this.templateId,
      //   route: '4',
      //   country: "+" + country_code,
      //   sms: [
      //     {
      //       message: `Your OTP for login on Ricky is ${otp}. It is valid for 10 minutes - MEALSFLY`,
      //       to: ["+" + country_code + phone], //[phone],
      //     },
      //   ],
      // };

      console.log("otp", `${otp}`)
      console.log("phone", phone);
      const response = await axios.post(url, payload, { headers });
      console.log("response", response.data);
      return response.config.data;
    }
    catch (error) {
      throw error;
    }

  }

  async reverseGeocode(lat: string, long: string): Promise<string> {
    try {
      const apiKey = process.env.GOOGLEAPIKEY; // Replace with your Google Maps API key
      console.log('lat,', lat);
      console.log('lat,', long);
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${long}&key=${apiKey}`;

      const response = await axios.get(url);
      // console.log("Response from Google Geocode API:", response.data);

      if (response.data.status === 'OK') {
        const results = response.data.results;

        for (const result of results) {
          const addressComponents = result.address_components;

          // Try to find the 'locality' (city)
          const cityComponent = addressComponents.find((component) =>
            component.types.includes('locality'),
          );

          if (cityComponent) {
            console.log('City Found:', cityComponent.long_name);
            return cityComponent.long_name; // Return the city name
          }

          // Try to find the 'sublocality' (smaller area)
          const sublocalityComponent = addressComponents.find((component) =>
            component.types.includes('sublocality'),
          );

          if (sublocalityComponent) {
            console.log('Sublocality Found:', sublocalityComponent.long_name);
            return sublocalityComponent.long_name; // Return the sublocality
          }

          // Try to find the 'administrative_area_level_1' (state/region)
          const adminAreaComponent = addressComponents.find((component) =>
            component.types.includes('administrative_area_level_1'),
          );

          if (adminAreaComponent) {
            console.log('Admin Area Found:', adminAreaComponent.long_name);
            return adminAreaComponent.long_name; // Return the state/region
          }
        }

        throw new HttpException(
          'City not found in reverse geocoding results',
          HttpStatus.NOT_FOUND,
        );
      } else {
        throw new HttpException(
          'Geocoding API Error: ' + response.data.status,
          HttpStatus.BAD_REQUEST,
        );
      }
    } catch (error) {
      console.error('Error in reverseGeocode:', error.message);
      throw new HttpException(
        'Error in reverse geocoding API',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  // async getPaymentAuth() {
  //   try {

  //     const config = await this.model.appConfiguration.findOne();

  //     switch (config?.payment_mode?.toLowerCase()) {

  //       case 'stripe': {
  //         await this.initializeStripe(config?.stripe?.secret);
  //         break;
  //       }

  //       case 'razorpay': {
  //         if (config?.razorpay?.key || config?.razorpay?.secret) {
  //           this.auth = {
  //             username: config?.razorpay?.key,
  //             password: config?.razorpay?.secret,
  //           };
  //           this.razorpay = new Razorpay({
  //             key_id: config?.razorpay?.key,
  //             key_secret: config?.razorpay?.secret,
  //           });
  //         }
  //         break;
  //       }

  //     }

  //   } catch (error) {

  //     console.log('Error in getPaymentAuth:', error.message);
  //     Logger.log('Error in getPaymentAuth:', error.message);

  //   }
  // }

  // async pagination(last_id: string, limit: number) {
  //   try {
  //     const options = {
  //       lean: true,
  //       sort: { _id: -1 },
  //       limit: limit,
  //     };
  //     const query = {
  //       is_deleted: false,
  //       is_active: true,
  //       ...(last_id) && { _id: { $lt: last_id } }
  //     }
  //     const data = await this.model.drivers.find(query, {}, options)
  //     const count = await this.model.drivers.countDocuments(query)
  //     return { data, count };
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  private createInvoiceId(): string {
    const timestamp = Date.now().toString().slice(-5);
    const random = Math.floor(1000 + Math.random() * 9000);
    return `INV-${timestamp}${random}`;
  }

  async runPayouts(intervalType: BillingDuration) {
    try {
      const companies = await this.model.CompanyModel.find({
        is_deleted: false,
      });
      if (!companies?.length) return;

      await Promise.all(
        companies
          .filter((c) => c?.billing_duration === intervalType)
          .map(async (company) => {
            let start_date: Date;
            let end_date: Date;

            if (intervalType === BillingDuration.WEEKLY) {
              // Last week: Sunday 00:00:00 to Saturday 23:59:59
              start_date = moment()
                .startOf('week')
                .subtract(1, 'week')
                .toDate(); // Last Sunday
              end_date = moment()
                .startOf('week')
                .subtract(1, 'second')
                .toDate(); // Last Saturday 23:59:59
            } else if (intervalType === BillingDuration.MONTHLY) {
              // Last month: 1st 00:00:00 to last day 23:59:59
              start_date = moment()
                .subtract(1, 'month')
                .startOf('month')
                .toDate();
              end_date = moment().subtract(1, 'month').endOf('month').toDate();
            }

            const [bookings] = await this.model.booking.aggregate([
              {
                $match: {
                  company_id: company._id,
                  created_at: { $gte: start_date, $lte: end_date },
                  status: BookingStatus.Completed,
                },
              },
              {
                $group: {
                  _id: null,
                  rides_count: {
                    $sum: 1,
                  },
                  total_amount: {
                    $sum: '$total_amount',
                  },
                  total_base_fare: {
                    $sum: '$basic_trip_amount',
                  },
                  commission_gst_amount: {
                    $sum: '$commission_gst_amount',
                  },
                  payout_gst_amount: {
                    $sum: '$payout_gst_amount',
                  },
                  toll_price: {
                    $sum: '$toll_price',
                  },
                  wallet_amount: {
                    $sum: {
                      $cond: [
                        { $eq: ['$payment_method', Payment_type.Wallet] },
                        '$total_amount',
                        0,
                      ],
                    },
                  },
                  credit_amount: {
                    $sum: {
                      $cond: [
                        { $eq: ['$payment_method', Payment_type.Credit] },
                        '$total_amount',
                        0,
                      ],
                    },
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  _user: 1,
                  rides_count: 1,
                  total_amount: 1,
                  wallet_amount: 1,
                  credit_amount: 1,
                  total_base_fare: 1,
                  commission_gst_amount: 1,
                  payout_gst_amount: 1,
                  toll_price: 1,
                  status: 1,
                },
              },
            ]);

            if (bookings) {
              await this.model.InvoiceModel.create({
                company_id: company._id,
                amount: bookings?.total_amount ?? 0,
                rides_count: bookings?.rides_count ?? 0,
                adjusted_from_wallet: bookings?.wallet_amount ?? 0,
                due_amount: bookings?.credit_amount ?? 0,
                status: InvoiceStatus.UNPAID,
                total_base_fare: bookings?.total_base_fare ?? 0,
                commission_gst_amount: bookings?.commission_gst_amount ?? 0,
                payout_gst_amount: bookings?.payout_gst_amount ?? 0,
                total_tollCharge: bookings?.toll_price ?? 0,
                payout: intervalType,
                invoiceId: this.createInvoiceId(),
                start_date,
                end_date,
                invoice_url: null,
              });
            }

            console.log(`Payout processed for company ${company._id}`);
          }),
      );
    } catch (error) {
      console.error(
        `Error in ${intervalType} payout cron:`,
        error.stack || error.message,
      );
    }
  }
}
