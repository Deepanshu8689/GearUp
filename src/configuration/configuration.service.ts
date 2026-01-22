import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { UpdateConfigurationDto } from './dto/update-configuration.dto';
import { DbService } from 'src/db/db.service';
import { RazorpayService } from 'src/common/helpers/razorpay-helper.service';
import { StripeService } from 'src/common/helpers/stripe.service';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';
import { PayoutType } from './schema/app-configuration.schema';
import { UsersType } from 'src/auth/role/user.role';
import * as moment from 'moment';
import { CommonService } from 'src/common/common.service';

@Injectable()
export class ConfigurationService {
  constructor(
    public readonly model: DbService,
    public readonly stripeService: StripeService,
    public readonly razorpayService: RazorpayService,
    public readonly cashfreeService: CashfreeService,
    public readonly commonService: CommonService,
  ) { }

  async findAll() {
    const data = await this.model.appConfiguration.find();
    return { data: data };
  }

  async update(id: string, updateConfigurationDto: UpdateConfigurationDto) {
    try {

      // if(!updateConfigurationDto?.payment_method?.card && !updateConfigurationDto?.payment_method?.wallet && !updateConfigurationDto?.payment_method?.cash) {
      //   throw new HttpException(
      //     {
      //       code: "PAYMENT_METHOD_NOT_CONFIGURED",
      //       message: 'Please select at least one payment method.',
      //     },
      //     HttpStatus.BAD_REQUEST
      //   );
      // }

      // switch (updateConfigurationDto?.payment?.gateway?.toLowerCase()) {
      //   case 'stripe':
      //     if (!updateConfigurationDto?.stripe?.key && !updateConfigurationDto?.stripe?.secret || !updateConfigurationDto?.stripe?.webhook) {
      //       throw new HttpException(
      //         {
      //           code: "STRIPE_KEYS_NOT_CONFIGURED",
      //           message: 'Please enter stripe credentials.',
      //         },
      //         HttpStatus.BAD_REQUEST
      //       );
      //     }
      //     break;
      //   case 'razorpay':
      //     if (!updateConfigurationDto?.razorpay?.key || !updateConfigurationDto?.razorpay?.secret || !updateConfigurationDto?.razorpay?.webhook || !updateConfigurationDto?.razorpay?.x_account) {
      //       throw new HttpException(
      //         {
      //           code: "RAZORPAY_KEYS_NOT_CONFIGURED",
      //           message: 'Please enter razorpay credentials.',
      //         },
      //         HttpStatus.BAD_REQUEST
      //       );
      //     }
      //     break;
      //   default:

      // }

      await this.driverUpdates(updateConfigurationDto);
      await this.fleetUpdates(updateConfigurationDto);

      await this.model.appConfiguration.updateOne(
        {},
        {
          ...updateConfigurationDto,
          payment_mode: updateConfigurationDto?.payment?.gateway,
          currency: updateConfigurationDto?.payment?.currency,
          payout_mode: updateConfigurationDto?.payout_mode,
          payment_methods: updateConfigurationDto?.payment_method
        }
      );

      if (updateConfigurationDto?.payment?.gateway?.toLowerCase() === 'stripe') {
        await this.stripeService.initializeStripe();
      } else if (updateConfigurationDto?.payment?.gateway?.toLowerCase() === 'razorpay') {
        await this.razorpayService.initializeRazorpay();
      } else if (updateConfigurationDto?.payment?.gateway?.toLowerCase() === 'cashfree') {
        await this.cashfreeService.initializeCashfree();
      }

      return { mesage: 'configuration successfully updated' };
    } catch (error) {
      throw error;
    }
  }

  async bootstrap_configuration() {
    let fetch_data: any = await this.model.appConfiguration.find();
    if (fetch_data.length < 1) {
      const saveData = [
        {
          product_name: "Utrav",
          support: { email: null, call: null, skype: null },
          stripe: { stripe_publishable_key: null, stripe_secret_key: null },
          twilio: {
            twilio_account_sid: null,
            twilio_auth_token: null,
            twilio_phone_number: null,
          },
          payment_mode: "STRIPE",
          currency: "USD",
          fcm_key: null,
          email_creds: { AppEmail: null, AppPassword: null },
          social_links: {
            facebook_url: null,
            instagram_url: null,
            youtube_url: null,
          },
        },
      ];

      let data = await this.model.appConfiguration.create(saveData);
    }
  }

  async driverUpdates(updateConfigurationDto) {

    const payoutTypes = updateConfigurationDto?.payout_type ?? [];

    const hasCommission = payoutTypes.includes(PayoutType.COMMISSION);
    const hasSubscription = payoutTypes.includes(PayoutType.SUBSCRIPTION);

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
     * CASE 1: ONLY COMMISSION
     */
    if (hasCommission && !hasSubscription) {

      const updatedDrivers = await this.model.drivers.find({
        fleet_id: null,
        ride_status: "free",
        payout_mode: { $ne: PayoutType.COMMISSION },
        _id: { $nin: driversWithActiveSubscriptionsIds }
      });

      await this.model.drivers.updateMany(
        {
          fleet_id: null,
          ride_status: "free",
          payout_mode: { $ne: PayoutType.COMMISSION },
          _id: { $nin: driversWithActiveSubscriptionsIds }
        },
        {
          payout_mode: PayoutType.COMMISSION,
          status: "offline",
        },
      );

      const fcms = await this.model.sessions.find({
        user_id: {
          $in: updatedDrivers.map((driver) => driver._id)
        }
      });

      for (const fcm of fcms) {

        const title = "Payout Model Changed !";
        const message = "Your payout model temporarily unavailable. You are temporary shifted to commission mode.";

        let pushData = {
          title: title,
          message: message,
        };
        let data_push = {
          type: 'payout_model_update',
          title: title,
          body: message,
        };

        this.commonService.send_notification(
          pushData,
          fcm.fcm_token,
          data_push,
        );

      }


    }

    /**
     * CASE 2: ONLY SUBSCRIPTION (PASS)
     */
    else if (hasSubscription && !hasCommission) {

      // 🔒 Validate all vehicle types have active subscriptions
      const vehicleTypes = await this.model.vehicleType.find({});
      const activeSubscriptions = await this.model.Subscription.find({ isActive: true });

      const subscribedTypeIds = new Set(
        activeSubscriptions.map(s => s.vehicleType.toString()),
      );

      const allHaveSubscription = vehicleTypes.every(v =>
        subscribedTypeIds.has(v._id.toString()),
      );

      if (!allHaveSubscription) {
        throw new HttpException(
          {
            error_code:
              "All vehicle types must have an active driver pass to enable driver pass model.",
            error_description:
              "All vehicle types must have an active driver pass to enable driver pass payout.",
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const updatedDrivers = await this.model.drivers.find({
        fleet_id: null,
        ride_status: "free",
        payout_mode: { $ne: PayoutType.SUBSCRIPTION }
      });


      await this.model.drivers.updateMany(
        {
          fleet_id: null,
          ride_status: "free",
          payout_mode: { $ne: PayoutType.SUBSCRIPTION }
        },
        {
          payout_mode: PayoutType.SUBSCRIPTION,
          status: "offline",
        },
      );

      const fcms = await this.model.sessions.find({
        user_id: {
          $in: updatedDrivers.map((driver) => driver._id)
        }
      });

      for (const fcm of fcms) {

        const title = "Payout Model Changed !";
        const message = "Your payout model temporarily unavailable. You are temporary shifted to pass model. Please purchase a pass to continue accepting the rides.";

        let pushData = {
          title: title,
          message: message,
        };
        let data_push = {
          type: 'payout_model_update',
          title: title,
          body: message,
        };

        this.commonService.send_notification(
          pushData,
          fcm.fcm_token,
          data_push,
        );

      }
    }

    /**
   * CASE 3: BOTH COMMISSION + SUBSCRIPTION
   */
    else if (hasCommission && hasSubscription) {

      // 🔒 Validate pass availability
      const vehicleTypes = await this.model.vehicleType.find({});
      const activeSubscriptions = await this.model.Subscription.find({ isActive: true });

      const subscribedTypeIds = new Set(
        activeSubscriptions.map(s => s.vehicleType.toString()),
      );

      const allHaveSubscription = vehicleTypes.every(v =>
        subscribedTypeIds.has(v._id.toString()),
      );

      if (!allHaveSubscription) {
        throw new HttpException(
          {
            error_code:
              "All vehicle types must have an active driver pass to enable driver pass model.",
            error_description:
              "All vehicle types must have an active driver pass to enable driver pass payout.",
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      /**
       * 🔹 A) SUBSCRIPTION → COMMISSION (NO ACTIVE PASS)
       */
      const subToCommissionDrivers = await this.model.drivers.find({
        fleet_id: null,
        ride_status: "free",
        selected_payout_mode: PayoutType.COMMISSION,
        payout_mode: PayoutType.SUBSCRIPTION,
        _id: { $nin: driversWithActiveSubscriptionsIds },
      });

      await this.model.drivers.updateMany(
        {
          fleet_id: null,
          ride_status: "free",
          selected_payout_mode: PayoutType.COMMISSION,
          payout_mode: PayoutType.SUBSCRIPTION,
          _id: { $nin: driversWithActiveSubscriptionsIds },
        },
        {
          payout_mode: PayoutType.COMMISSION,
          status: "offline",
        },
      );

      /**
       * 🔹 B) COMMISSION → SUBSCRIPTION (SELECTED PASS)
       */
      const commissionToPassDrivers = await this.model.drivers.find({
        fleet_id: null,
        ride_status: "free",
        payout_mode: PayoutType.COMMISSION,
        selected_payout_mode: PayoutType.SUBSCRIPTION,
      });

      await this.model.drivers.updateMany(
        {
          fleet_id: null,
          ride_status: "free",
          payout_mode: PayoutType.COMMISSION,
          selected_payout_mode: PayoutType.SUBSCRIPTION,
        },
        {
          payout_mode: PayoutType.SUBSCRIPTION,
          status: "offline",
        },
      );

      /**
       * 🔔 Notifications
       */

      // Subscription → Commission (no active pass)
      const subToCommissionSessions = await this.model.sessions.find({
        user_id: { $in: subToCommissionDrivers.map(d => d._id) },
      });

      for (const fcm of subToCommissionSessions) {
        const title = "Payout Model Changed!";
        const message =
          "Commission model is now available. You have been switched to your preferred payout model (Commission).";

        this.commonService.send_notification(
          { title, message },
          fcm.fcm_token,
          {
            type: 'payout_model_update',
            title,
            body: message,
          },
        );
      }

      // Commission → Subscription
      const commissionToPassSessions = await this.model.sessions.find({
        user_id: { $in: commissionToPassDrivers.map(d => d._id) },
      });

      for (const fcm of commissionToPassSessions) {
        const title = "Payout Model Changed!";
        const message =
          "Pass model is now available. You have been switched to your preferred payout model (Pass).";

        this.commonService.send_notification(
          { title, message },
          fcm.fcm_token,
          {
            type: 'payout_model_update',
            title,
            body: message,
          },
        );
      }
    }

  }

  async fleetUpdates(updateConfigurationDto) {
    const payoutTypes = updateConfigurationDto?.payout_type_fleet ?? [];

    const hasCommission = payoutTypes.includes(PayoutType.COMMISSION);
    const hasSubscription = payoutTypes.includes(PayoutType.SUBSCRIPTION);

    const fleetsWithActiveSubscriptions = await this.model.FleetSubscription.find({
      isActive: true,
      endDate: { $gte: moment().utc().valueOf() }
    });

    const fleetsWithActiveSubscriptionsIds = fleetsWithActiveSubscriptions.map((fleet) => fleet.fleetId);

    /**
     * CASE 1: ONLY COMMISSION
     */
    if (hasCommission && !hasSubscription) {

      await this.model.Fleet.updateMany(
        {
          _id: { $nin: fleetsWithActiveSubscriptionsIds }
        },
        {
          payout_mode: PayoutType.COMMISSION,
        },
      );
    }

    /**
     * CASE 2: ONLY SUBSCRIPTION (PASS)
     */
    else if (hasSubscription && !hasCommission) {

      // 🔒 Validate have active subscriptions ?
      const activeSubscriptions = await this.model.FleetPass.find({ isActive: true });

      if (!activeSubscriptions.length) {
        throw new HttpException(
          {
            error_code:
              "At least one fleet pass must be active to enable fleet pass model.",
            error_description:
              "At least one fleet pass must be active to enable fleet pass model.",
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      await this.model.Fleet.updateMany(
        {},
        {
          payout_mode: PayoutType.SUBSCRIPTION
        },
      );

    }

    /**
    * CASE 3: BOTH SUBSCRIPTION & COMMISSION
    */
    else if (hasCommission && hasSubscription) {

      // 🔒 Validate have active subscriptions ?
      const activeSubscriptions = await this.model.FleetPass.find({ isActive: true });

      if (!activeSubscriptions.length) {
        throw new HttpException(
          {
            error_code:
              "At least one fleet pass must be active to enable fleet pass model.",
            error_description:
              "At least one fleet pass must be active to enable fleet pass model.",
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      /**
       * 🔹 A) SUBSCRIPTION → COMMISSION (NO ACTIVE PASS)
       */

      await this.model.Fleet.updateMany(
        {
          payout_mode: PayoutType.SUBSCRIPTION,
          _id: { $nin: fleetsWithActiveSubscriptionsIds },
        },
        {
          payout_mode: PayoutType.COMMISSION
        },
      );

      /**
       * 🔹 B) COMMISSION → SUBSCRIPTION (SELECTED PASS)
       */

      await this.model.Fleet.updateMany(
        {
          payout_mode: PayoutType.COMMISSION,
          selected_payout_mode: PayoutType.SUBSCRIPTION,
        },
        {
          payout_mode: PayoutType.SUBSCRIPTION
        },
      );
    }

  }


}
