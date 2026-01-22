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

@Injectable()
export class PayoutSubscriptionService {
  constructor(
    private readonly model: DbService,
    private readonly commonService: CommonService,
    private readonly stripe: StripeService,
    private readonly razorpayService: RazorpayService,
    private readonly cashfreeService: CashfreeService,
  ) { }

  async create(createPayoutSubscriptionDto: CreateSubscriptionDto) {
    try {
      if (
        !createPayoutSubscriptionDto.vehicleType ||
        !createPayoutSubscriptionDto.price
      ) {
        throw new HttpException(
          'All fields are required',
          HttpStatus.BAD_REQUEST,
        );
      }

      const alreadyExist = await this.model.Subscription.findOne({
        vehicleType: createPayoutSubscriptionDto.vehicleType,
        type: createPayoutSubscriptionDto.type,
        category: createPayoutSubscriptionDto.category,
      });

      if (alreadyExist) {
        throw new HttpException(
          {
            error_code: 'Subscription already exists for this vehicle.',
            error_description: 'Subscription already exists for this vehicle.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      await this.model.Subscription.create(createPayoutSubscriptionDto);

      return {
        message: 'Subscription created successfully.',
      };
    } catch (error) {
      throw error;
    }
  }

  async findAll(dto: PaginationDto) {
    try {
      let options = await this.commonService.set_options(dto.page, dto.limit);

      const matchStage: any = {
        type: dto.type,
      };

      if (dto.category && dto.category != 'all') {
        matchStage.category = dto.category;
      }

      const aggregatePipeline: any[] = [
        { $match: matchStage },
        {
          $lookup: {
            from: 'vehicle_types',
            localField: 'vehicleType',
            foreignField: '_id',
            as: 'vehicleType',
          },
        },
        { $unwind: { path: '$vehicleType', preserveNullAndEmptyArrays: true } },
      ];

      if (dto.search) {
        aggregatePipeline.push({
          $match: {
            $or: [
              { category: { $regex: dto.search, $options: 'i' } },
              { 'vehicleType.vehicle_type': { $regex: dto.search, $options: 'i' } },
            ],
          },
        });
      }

      const data = await this.model.Subscription.aggregate([
        ...aggregatePipeline,
        { $sort: options.sort || { _id: -1 } },
        { $skip: options.skip || 0 },
        { $limit: options.limit || 10 },
        { $project: { __v: 0 } }
      ]);

      const countResult = await this.model.Subscription.aggregate([
        ...aggregatePipeline,
        { $count: 'total' }
      ]);
      const count = countResult[0]?.total || 0;

      const limited_count = await this.model.Subscription.countDocuments({
        type: 'limited',
      });

      const unlimited_count = await this.model.Subscription.countDocuments({
        type: 'unlimited',
      });

      return { data, count, limited_count, unlimited_count };

    } catch (error) {
      throw error;
    }
  }

  async findOne(id: string) {
    try {
      const data = await this.model.Subscription.findById(id, { __v: 0 })
        .populate('vehicleType')
        .lean()
        .exec();

      return data;
    } catch (error) {
      throw error;
    }
  }

  async update(id: string, updatePayoutSubscriptionDto: UpdateSubscriptionDto) {
    try {
      if (!updatePayoutSubscriptionDto.price) {
        throw new HttpException(
          {
            error_code: 'Price is required.',
            error_description: 'Price is required.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const data = await this.model.Subscription.findByIdAndUpdate(
        id,
        {
          $set: {
            price: updatePayoutSubscriptionDto?.price,
            limit: updatePayoutSubscriptionDto?.limit,
          },
        },
        { new: true },
      );

      return {
        message: 'Subscription updated successfully.',
      };
    } catch (error) {
      throw error;
    }
  }

  async changeStatus(id: string, status: string) {
    try {
      const subscription = await this.model.Subscription.findOne({
        _id: new Types.ObjectId(id),
      });

      if (status !== 'active') {
        const isAnyActive = await this.model.Subscription.findOne({
          isActive: true,
          vehicleType: subscription?.vehicleType,
          _id: { $ne: subscription?._id },
        });
        if (!isAnyActive) {
          throw new HttpException(
            {
              error_code:
                'At least one subscription must be active for this vehicle type when payout mode is subscription.',
              error_description:
                'At least one subscription must be active for this vehicle type when payout mode is subscription.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      subscription.isActive = status === 'active';

      await subscription.save();

      return {
        message: 'Subscription status changed successfully.',
      };
    } catch (error) {
      throw error;
    }
  }

  async purchaseSubscription(driverId: string, subscriptionId: string) {
    try {
      const subscription =
        await this.model.Subscription.findById(subscriptionId);

      console.log('subscription', subscription);

      if (!subscription) {
        throw new HttpException(
          {
            error_code: 'Subscription not found.',
            error_description: 'Subscription not found.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      if (!subscription.isActive) {
        throw new HttpException(
          {
            error_code: 'Subscription is not active anymore.',
            error_description: 'Subscription is not active anymore.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const userAlreadyHaveSameActiveSubscription = await this.model.DriverSubscription.findOne({
        driverId,
        subscriptionId,
        limit_exceeded: false,
        isActive: true,
        endDate: { $gte: moment().utc().valueOf() }
      });

      if (userAlreadyHaveSameActiveSubscription) {
        throw new HttpException(
          {
            error_code: 'You already have same active subscription.',
            error_description: 'You already have same active subscription.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const config = await this.model.appConfiguration.findOne({});
      const paymentGateway = config?.payment_mode || 'STRIPE';

      switch (paymentGateway?.toLowerCase()) {
        case 'stripe': {
          console.log('driverId', driverId);

          const customer = await this.model.drivers.findOne({ _id: driverId });

          console.log('driver', customer);

          let update_customer;

          if (!customer.customer_id) {
            const stripe_customer = await this.stripe.createCustomer({
              name: customer.name,
              email: customer.email,
            });

            update_customer = await this.model.drivers.findOneAndUpdate(
              { _id: customer._id },
              { customer_id: stripe_customer.id },
              { new: true },
            );
          }

          const intent = await this.stripe.createPaymentIntent({
            amount: parseFloat(subscription?.price?.toFixed(2)) * 100,
            currency: 'usd',
            customer: customer?.customer_id || update_customer.customer_id,
            payment_method_options: {
              card: {
                setup_future_usage: 'none',
              },
            },
            metadata: {
              type: PaymentType.Subscription,
              subscriptionId: subscriptionId,
              user_id: String(customer?._id),
              amount: parseFloat(subscription?.price?.toFixed(2)),
            },
          });

          let ephemeralKey;

          try {
            ephemeralKey = await this.stripe.createEphemeralKey(
              {
                customer: customer?.customer_id || update_customer.customer_id,
              },
              { apiVersion: '2025-02-24.acacia' },
            );
          } catch (error) {
            console.log(error, '<---empheralkey');
          }

          return {
            client_secret: intent?.client_secret,
            amount: parseFloat(subscription?.price?.toFixed(2)),
            ephemeralKey: ephemeralKey?.secret ?? '',
            customer: customer?.customer_id || update_customer?.customer_id,
          };
        }

        case 'razorpay': {
          const notes = {
            type: PaymentType.Subscription,
            subscriptionId: subscriptionId,
            user_id: String(driverId),
            amount: parseFloat(subscription?.price?.toFixed(2)),
          };

          const order = await this.razorpayService.createOrder(
            Number(subscription?.price?.toFixed(2)),
            'INR',
            notes,
          );

          return {
            order_id: order.id,
            amount: order?.amount,
          };
        }
        case 'cashfree': {
          const notes = {
            type: PaymentType.Subscription,
            subscriptionId: subscriptionId,
            user_id: String(driverId),
            amount: parseFloat(subscription?.price?.toFixed(2)),
          };

          const driver_data = await this.model.drivers.findOne({
            _id: driverId,
          });

          const customerForCashfree = {
            customer_id: String(driver_data?._id),
            customer_phone:
              '+' + driver_data?.country_code + driver_data?.phone,
            customer_email: driver_data?.email,
            customer_name: driver_data?.name,
          };
          const total_amount_in_cents = Math.round(subscription?.price);
          const order = await this.cashfreeService.createOrder(
            total_amount_in_cents,
            'INR',
            customerForCashfree,
            notes,
          );
          console.log('cashfree order:::::::::::::::::::', order);

          return {
            order_id: order.order_id,
            cf_order_id: order?.cf_order_id,
            payment_sessions_id: order?.payment_session_id,
            amount: total_amount_in_cents * 100,
          };
        }

        default: {
          throw new HttpException(
            {
              error_code: 'Invalid payment gateway.',
              error_description: 'Invalid payment gateway.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async togglePayoutType(payoutType: string) {
    try {
      if (payoutType !== 'SUBSCRIPTION' && payoutType !== 'COMMISSION') {
        throw new HttpException(
          {
            error_code: 'Invalid payout type.',
            error_description: 'Invalid payout type.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const config = await this.model.appConfiguration.findOne({});

      if (payoutType === 'SUBSCRIPTION') {
        const vehicle_types = await this.model.vehicleType.find({});

        const activeSubscriptions = await this.model.Subscription.find({
          isActive: true,
        });

        const subscribedTypeIds = new Set(
          activeSubscriptions.map((s) => s.vehicleType.toString()),
        );

        const allHaveSubscription = vehicle_types.every((v) =>
          subscribedTypeIds.has(v._id.toString()),
        );

        if (!allHaveSubscription) {
          throw new HttpException(
            {
              error_code: 'All vehicle types must have an active subscription.',
              error_description:
                'All vehicle types must have an active subscription.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }

        this.offlineNonSubscriptionActiveDrivers();

        config.payout_type = ['SUBSCRIPTION'];
      } else {
        config.payout_type = ['COMMISSION'];
      }

      await config.save();

      return {
        message: 'Payout type updated successfully.',
      };
    } catch (error) {
      throw error;
    }
  }

  async offlineNonSubscriptionActiveDrivers() {
    try {
      const drivers = await this.model.drivers.find({
        status: 'online',
        ride_status: 'free',
      });

      for (const driver of drivers) {
        const driverSubscription =
          await this.commonService.checkHaveActiveSubscription(
            driver._id?.toString(),
          );

        if (!driverSubscription.isAvailable) {
          await this.model.drivers.updateOne(
            { _id: driver._id },
            { $set: { status: 'offline' } },
          );
        }
      }
    } catch (error) {
      console.log('Error in offline the drivers', error);
    }
  }



  async updateSubscriptionExpiry() {
    try {
      const currentTime = moment().utc().valueOf();

      console.log('currentTime', currentTime);

      const subscriptionsToExpire: any =
        await this.model.DriverSubscription.find({
          endDate: { $lte: currentTime },
          isActive: true,
        })
          .populate([
            {
              path: 'subscriptionId',
              select: 'vehicleType price',
              populate: {
                path: 'vehicleType',
                select: 'vehicle_type image',
              },
            },
          ])
          .lean()
          .exec();

      await this.model.DriverSubscription.updateMany(
        { endDate: { $lte: currentTime }, isActive: true },
        { $set: { isActive: false } },
      );

      for (const subscription of subscriptionsToExpire) {
        if (subscription?.driverId) {
          const driver = await this.model.drivers.findOne({
            _id: subscription.driverId,
          });

          const language = driver?.preferred_language || 'english';
          this.commonService.resolveDriverModeAndServiceType(subscription?.driverId);



          // ---------------- TEMPLATE FETCH ----------------
          const template = await this.model.NotificationTemplateModel.findOne({
            key: 'PAYOUT_SUBSCRIPTION_EXPIRED',
          }).lean();

          if (!template || !template[language]) {
            throw new Error(
              'Payout subscription expired notification template not found',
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

          const fcm_token = await this.commonService.fetch_fcm_token(
            subscription?.driverId,
          );

          for (const fcmTokens of fcm_token) {
            let pushData = {
              title: title,
              message: description,
            };

            let data_push = {
              type: 'payout_subscription_expired',
              subscription: subscription,
              title: title,
              body: description,
            };

            await this.commonService.send_notification(
              pushData,
              fcmTokens?.fcm_token,
              data_push,
            );
          }

          await this.model.drivers.updateOne(
            { _id: subscription?.driverId },
            { $set: { status: 'offline' } },
          );

          console.log('Subscription expired :-', subscription);
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async getSubscriptionsListing(userId: string) {
    try {
      const driver = await this.model.drivers.findOne({ _id: userId });

      const currentVehicleTypePasses = await this.model.Subscription.find({ vehicleType: driver?.vehicle_type_id });

      const currentVehicleTypePassIds = currentVehicleTypePasses.map((p) => p._id);

      // Get all purchased passes of the driver
      const driverPasses = await this.model.DriverSubscription.find({
        driverId: userId,
        isActive: true,
        subscriptionId: { $in: currentVehicleTypePassIds }
      }).lean();

      console.log("driverPasses", driverPasses);

      // ALL passes must be time_exceeded = true
      const canPurchase =
        driverPasses.length === 0 ||
        driverPasses.every((p) => p.limit_exceeded === true);

      console.log("canPurchase", canPurchase);

      // Fetch subscriptions
      const subscriptions = await this.model.Subscription.aggregate([
        {
          $match: {
            vehicleType: driver?.vehicle_type_id,
            // isActive: true
          }
        },
        {
          $lookup: {
            from: 'driversubscriptions',
            let: {
              subId: '$_id',
              driverId: new mongoose.Types.ObjectId(userId),
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$subscriptionId", "$$subId"] },
                      { $eq: ["$driverId", "$$driverId"] },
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
            type: 1,
            limit: 1,
            category: 1,
            is_purchased: 1,
            is_available: 1,
            purchased_subscription: 1
          }
        }
      ]);

      return {
        data: subscriptions || null
      };
    } catch (error) {
      throw error;
    }
  }


  async getRemainingVehicleTypes() {
    try {
      const remainingVehicleTypes = await this.model.vehicleType.aggregate([
        {
          $lookup: {
            from: 'subscriptions',
            let: { vehicleTypeId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$vehicleType', '$$vehicleTypeId'] },
                },
              },
              {
                $project: { type: 1, category: 1 },
              },
            ],
            as: 'subscriptions',
          },
        },
        {
          $addFields: {
            hasDailyLimited: {
              $in: [
                'limited',
                {
                  $map: {
                    input: {
                      $filter: {
                        input: '$subscriptions',
                        cond: { $eq: ['$$this.category', 'daily'] },
                      },
                    },
                    as: 'd',
                    in: '$$d.type',
                  },
                },
              ],
            },
            hasDailyUnlimited: {
              $in: [
                'unlimited',
                {
                  $map: {
                    input: {
                      $filter: {
                        input: '$subscriptions',
                        cond: { $eq: ['$$this.category', 'daily'] },
                      },
                    },
                    as: 'd',
                    in: '$$d.type',
                  },
                },
              ],
            },

            hasMonthlyLimited: {
              $in: [
                'limited',
                {
                  $map: {
                    input: {
                      $filter: {
                        input: '$subscriptions',
                        cond: { $eq: ['$$this.category', 'monthly'] },
                      },
                    },
                    as: 'm',
                    in: '$$m.type',
                  },
                },
              ],
            },
            hasMonthlyUnlimited: {
              $in: [
                'unlimited',
                {
                  $map: {
                    input: {
                      $filter: {
                        input: '$subscriptions',
                        cond: { $eq: ['$$this.category', 'monthly'] },
                      },
                    },
                    as: 'm',
                    in: '$$m.type',
                  },
                },
              ],
            },
          },
        },
        {
          $match: {
            $or: [
              { hasDailyLimited: false },
              { hasDailyUnlimited: false },
              { hasMonthlyLimited: false },
              { hasMonthlyUnlimited: false },
            ],
          },
        },
        {
          $project: {
            _id: 1,
            vehicle_type: 1,
            image: 1,
            hasDailyLimited: 1,
            hasDailyUnlimited: 1,
            hasMonthlyLimited: 1,
            hasMonthlyUnlimited: 1,
          },
        },
      ]);

      return {
        data: remainingVehicleTypes,
      };
    } catch (error) { }
  }
}
