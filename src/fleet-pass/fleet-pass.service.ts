import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateSubscriptionDto, PaginationDto } from './dto/create-payout-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-payout-subscription.dto';
import { DbService } from 'src/db/db.service';
import { CommonService } from 'src/common/common.service';
import mongoose, { Types } from 'mongoose';
import * as moment from 'moment';
import { StripeService } from 'src/common/helpers/stripe.service';
import { RazorpayService } from 'src/common/helpers/razorpay-helper.service';
import { PaymentType } from 'src/payment/dto/payment.dto';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';
import { PayoutType } from 'src/configuration/schema/app-configuration.schema';

@Injectable()
export class fleetPassService {

  constructor(
    private readonly model: DbService,
    private readonly commonService: CommonService,
    private readonly stripe: StripeService,
    private readonly razorpayService: RazorpayService,
    private readonly cashfreeService: CashfreeService,

  ) { }

  async create(createPayoutSubscriptionDto: CreateSubscriptionDto) {
    try {
      const alreadyExist = await this.model.FleetPass.findOne({
        type: createPayoutSubscriptionDto.type,
        category: createPayoutSubscriptionDto.category
      });

      if (alreadyExist) {
        throw new HttpException({
          error_code: "Pass already exists for this category.",
          error_description: "Pass already exists for this category.",
        }, HttpStatus.BAD_REQUEST);
      }

      await this.model.FleetPass.create(createPayoutSubscriptionDto);

      return {
        message: "Pass created successfully."
      }

    } catch (error) {

      throw error;

    }

  }

  async findAll(dto: PaginationDto) {

    try {

      let options = await this.commonService.set_options(dto.page, dto.limit);

      const query: any = {
        type: dto.type
      }

      if (dto.category && dto.category != "all") {
        query.category = dto.category;
      }

      if (dto.search) {
        const regex = new RegExp(dto.search, 'i');
        query.$or = [
          { name: regex },
          { category: regex },
          { type: regex },
        ];
      }

      const data = await this.model.FleetPass.find(query, { __v: 0 }, options).lean().exec();
      const count = await this.model.FleetPass.countDocuments(query);

      const limited_count = await this.model.FleetPass.countDocuments({
        type: 'limited',
      });

      const unlimited_count = await this.model.FleetPass.countDocuments({
        type: 'unlimited',
      });

      return { data, count, limited_count, unlimited_count };

    } catch (error) {

      throw error;

    }

  }

  async findOne(id: string) {

    try {

      const data = await this.model.FleetPass.findById(id, { __v: 0 }).lean().exec();

      return data;

    } catch (error) {

      throw error;

    }

  }

  async update(id: string, updatePayoutSubscriptionDto: UpdateSubscriptionDto) {

    try {

      if (!updatePayoutSubscriptionDto.price) {
        throw new HttpException({
          error_code: "Price is required.",
          error_description: "Price is required.",
        }, HttpStatus.BAD_REQUEST);
      }

      const data = await this.model.FleetPass.findByIdAndUpdate(id, {
        $set: {
          price: updatePayoutSubscriptionDto?.price,
          limit: updatePayoutSubscriptionDto?.limit
        }
      }, { new: true });

      return {
        message: "Pass updated successfully."
      };

    } catch (error) {

      throw error;

    }

  }


  async changeStatus(id: string, status: string) {

    try {

      const subscription = await this.model.FleetPass.findOne({ _id: new Types.ObjectId(id) });

      if (status !== 'active') {
        const isAnyActive = await this.model.FleetPass.findOne({ isActive: true, _id: { $ne: subscription?._id } });
        const config = await this.model.appConfiguration.findOne({});
        if (!isAnyActive && config?.payout_type_fleet?.includes(PayoutType?.SUBSCRIPTION)) {
          throw new HttpException({
            error_code: "At least one pass must be active.",
            error_description: "At least one pass must be active.",
          }, HttpStatus.BAD_REQUEST);
        }
      }

      subscription.isActive = status === 'active';

      await subscription.save();

      return {
        message: "Pass status changed successfully."
      };

    } catch (error) {

      throw error;

    }

  }


  async purchaseSubscription(fleetId: string, subscriptionId: string) {
    try {
      const subscription = await this.model.FleetPass.findById(subscriptionId);
      if (!subscription) {
        throw new HttpException({
          error_code: "Subscription not found.",
          error_description: "Subscription not found.",
        }, HttpStatus.BAD_REQUEST);
      }

      if (!subscription.isActive) {
        throw new HttpException({
          error_code: "Subscription is not active anymore.",
          error_description: "Subscription is not active anymore.",
        }, HttpStatus.BAD_REQUEST);
      }

      const userAlreadyHaveSameActiveSubscription = await this.model.FleetSubscription.findOne({
        fleetId,
        passId: subscriptionId,
        isActive: true,
        endDate: { $gte: moment().utc().valueOf() },
        limit_exceeded: false
      });

      if (userAlreadyHaveSameActiveSubscription) {
        throw new HttpException({
          error_code: "You already have same active subscription.",
          error_description: "You already have same active subscription.",
        }, HttpStatus.BAD_REQUEST);
      }

      const config = await this.model.appConfiguration.findOne({});
      const paymentGateway = config?.payment_mode || 'STRIPE';

      switch (paymentGateway?.toLowerCase()) {
        case 'stripe': {
          const customer = await this.model.Fleet.findOne({ _id: fleetId });
          let update_customer;

          if (!customer?.customer_id) {

            const stripe_customer = await this.stripe.createCustomer({
              name: customer?.name,
              email: customer?.email,
            });

            update_customer = await this.model.Fleet.findOneAndUpdate(
              { _id: customer?._id },
              { customer_id: stripe_customer?.id },
              { new: true },
            );
          }

          const intent = await this.stripe.createPaymentIntent({
            amount: parseFloat(subscription?.price?.toFixed(2)) * 100,
            currency: 'usd',
            customer: customer?.customer_id || update_customer.customer_id,
            payment_method_options: {
              card: {
                setup_future_usage: 'none'
              }
            },
            metadata: {
              type: "FleetPass",
              subscriptionId: subscriptionId,
              user_id: String(customer?._id),
              amount: parseFloat(subscription?.price?.toFixed(2))
            },
          });

          let ephemeralKey;

          try {
            ephemeralKey = await this.stripe.createEphemeralKey(
              { customer: customer?.customer_id || update_customer.customer_id },
              { apiVersion: "2025-02-24.acacia" }
            );
          } catch (error) {
            console.log(error, '<---empheralkey');
          }

          return {
            client_secret: intent?.client_secret,
            amount: parseFloat(subscription?.price?.toFixed(2)),
            ephemeralKey: ephemeralKey?.secret ?? "",
            customer: customer?.customer_id || update_customer?.customer_id
          };

        }

        case 'razorpay': {

          const notes = {
            type: "FleetPass",
            subscriptionId: subscriptionId,
            user_id: String(fleetId),
            amount: parseFloat(subscription?.price?.toFixed(2))
          }

          const order = await this.razorpayService.createOrder(Number(subscription?.price?.toFixed(2)), 'INR', notes);

          return {
            order_id: order.id,
            amount: order?.amount
          };

        }
        case 'cashfree': {

          const notes = {
            type: "FleetPass",
            subscriptionId: subscriptionId,
            user_id: String(fleetId),
            amount: String(parseFloat(subscription?.price?.toFixed(2)))
          }

          const fleet_data = await this.model.Fleet.findOne({ _id: fleetId });

          const customerForCashfree = {
            customer_id: String(fleet_data?._id),
            customer_phone: '+' + fleet_data?.country_code + fleet_data?.phone,
            customer_email: fleet_data?.email,
            customer_name: fleet_data?.name,
          }

          const total_amount_in_cents = Math.round(subscription?.price);
          const order = await this.cashfreeService.createOrder(total_amount_in_cents, 'INR', customerForCashfree, notes);

          return {
            order_id: order.order_id,
            cf_order_id: order?.cf_order_id,
            payment_sessions_id: order?.payment_session_id,
            amount: total_amount_in_cents * 100,
          };

        }

        default: {

          throw new HttpException({
            error_code: "Invalid payment gateway.",
            error_description: "Invalid payment gateway.",
          }, HttpStatus.BAD_REQUEST);

        }

      }


    } catch (error) {

      throw error;

    }

  }

  async togglePayoutType(payoutType: string) {

    try {

      if (payoutType !== 'SUBSCRIPTION' && payoutType !== 'COMMISSION') {
        throw new HttpException({
          error_code: "Invalid payout type.",
          error_description: "Invalid payout type.",
        }, HttpStatus.BAD_REQUEST);
      }

      const config = await this.model.appConfiguration.findOne({});

      if (payoutType === 'SUBSCRIPTION') {

        const vehicle_types = await this.model.vehicleType.find({});

        const activeSubscriptions = await this.model.Subscription.find({
          isActive: true
        });

        const subscribedTypeIds = new Set(
          activeSubscriptions.map((s) => s.vehicleType.toString())
        );

        const allHaveSubscription = vehicle_types.every((v) =>
          subscribedTypeIds.has(v._id.toString()),
        );

        if (!allHaveSubscription) {
          throw new HttpException({
            error_code: "All vehicle types must have an active subscription.",
            error_description: "All vehicle types must have an active subscription.",
          }, HttpStatus.BAD_REQUEST);
        }

        this.offlineNonSubscriptionActiveDrivers();

        config.payout_type = ['SUBSCRIPTION'];

      } else {

        config.payout_type = ['COMMISSION'];

      }

      await config.save();

      return {
        message: "Payout type updated successfully."
      };

    } catch (error) {

      throw error;

    }

  }

  async offlineNonSubscriptionActiveDrivers() {
    try {
      const drivers = await this.model.drivers.find({
        status: "online",
        ride_status: "free"
      });

      for (const driver of drivers) {

        const driverSubscription = await this.commonService.checkHaveActiveSubscription(driver._id?.toString());

        if (!driverSubscription.isAvailable) {
          await this.model.drivers.updateOne({ _id: driver._id }, { $set: { status: "offline" } });
        }

      }
    } catch (error) {
      console.log("Error in offline the drivers", error)
    }
  }

  async updateSubscriptionExpiry() {
    try {
      const currentTime = moment().utc().valueOf();

      const expiredPassFleets = await this.model.FleetSubscription.find({ endDate: { $lte: currentTime }, isActive: true });


      await this.model.FleetSubscription.updateMany({ endDate: { $lte: currentTime }, isActive: true }, { $set: { isActive: false } });

      for (const fleet of expiredPassFleets) {
        this.commonService.resolveFleetPayoutMode(fleet?._id?.toString())
      }

    } catch (error) {

      throw error;

    }

  }

  async getSubscriptionsListing(userId: string) {

    try {

      const fleet = await this.model.Fleet.findOne({ _id: userId });

      // Get all purchased passes of the fleet
      const fleetPasses = await this.model.FleetSubscription.find({
        fleetId: userId,
        isActive: true
      }).populate('passId').lean();

      console.log("FleetPasses", fleetPasses)

      // ALL passes must be limit_exceeded = true
      const canPurchase =
        fleetPasses.length === 0 ||
        fleetPasses.every((p) => p.limit_exceeded === true);

      console.log("canPurchase", canPurchase)

      let subscriptions = await this.model.FleetPass.aggregate([
        {
          $lookup: {
            from: "fleetsubscriptions",
            let: {
              subId: "$_id",
              fleetId: new mongoose.Types.ObjectId(userId)
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$passId", "$$subId"] },
                      { $eq: ["$fleetId", "$$fleetId"] },
                      { $eq: ["$isActive", true] }
                    ]
                  }
                }
              }
            ],
            as: "purchased_subscription"
          }
        },
        {
          $addFields: {
            is_purchased: {
              $gt: [{ $size: "$purchased_subscription" }, 0]
            },
            is_available: canPurchase
          }
        },

        {
          $project: {
            _id: 1,
            price: 1,
            is_purchased: 1,
            is_available: 1,
            // purchased_subscription: 1,
            type: 1,
            limit: 1,
            isActive: 1,
            category: 1
          }
        }
      ]);

      return {
        available_plans: subscriptions || null,
        purchased_plans: fleetPasses || null
      }

    } catch (error) {

      throw error;

    }

  }

  // async getRemainingVehicleTypes() {
  //   try {

  //     const remainingVehicleTypes = await this.model.vehicleType.aggregate([
  //       {
  //         $lookup: {
  //           from: "subscriptions",
  //           let: { vehicleTypeId: "$_id" },
  //           pipeline: [
  //             {
  //               $match: {
  //                 $expr: { $eq: ["$vehicleType", "$$vehicleTypeId"] },
  //               },
  //             },
  //             {
  //               $project: { type: 1, category: 1 },
  //             },
  //           ],
  //           as: "subscriptions",
  //         },
  //       },
  //       {
  //         $addFields: {
  //           hasDailyLimited: {
  //             $in: ["limited", {
  //               $map: {
  //                 input: {
  //                   $filter: {
  //                     input: "$subscriptions",
  //                     cond: { $eq: ["$$this.category", "daily"] }
  //                   }
  //                 },
  //                 as: "d",
  //                 in: "$$d.type"
  //               }
  //             }]
  //           },
  //           hasDailyUnlimited: {
  //             $in: ["unlimited", {
  //               $map: {
  //                 input: {
  //                   $filter: {
  //                     input: "$subscriptions",
  //                     cond: { $eq: ["$$this.category", "daily"] }
  //                   }
  //                 },
  //                 as: "d",
  //                 in: "$$d.type"
  //               }
  //             }]
  //           },

  //           hasMonthlyLimited: {
  //             $in: ["limited", {
  //               $map: {
  //                 input: {
  //                   $filter: {
  //                     input: "$subscriptions",
  //                     cond: { $eq: ["$$this.category", "monthly"] }
  //                   }
  //                 },
  //                 as: "m",
  //                 in: "$$m.type"
  //               }
  //             }]
  //           },
  //           hasMonthlyUnlimited: {
  //             $in: ["unlimited", {
  //               $map: {
  //                 input: {
  //                   $filter: {
  //                     input: "$subscriptions",
  //                     cond: { $eq: ["$$this.category", "monthly"] }
  //                   }
  //                 },
  //                 as: "m",
  //                 in: "$$m.type"
  //               }
  //             }]
  //           }
  //         },
  //       },
  //       {
  //         $match: {
  //           $or: [
  //             { hasDailyLimited: false },
  //             { hasDailyUnlimited: false },
  //             { hasMonthlyLimited: false },
  //             { hasMonthlyUnlimited: false },
  //           ],
  //         },
  //       },
  //       {
  //         $project: {
  //           _id: 1,
  //           vehicle_type: 1,
  //           image: 1,
  //           hasDailyLimited: 1,
  //           hasDailyUnlimited: 1,
  //           hasMonthlyLimited: 1,
  //           hasMonthlyUnlimited: 1,
  //         },
  //       },
  //     ]);



  //     return {
  //       data: remainingVehicleTypes
  //     }

  //   } catch (error) {

  //   }
  // }

}
