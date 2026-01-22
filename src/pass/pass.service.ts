import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreatePassDto, PaginationAdminListDto } from './dto/create-pass.dto';
import { UpdatePassDto } from './dto/update-pass.dto';
import { DbService } from 'src/db/db.service';
import { CommonService } from 'src/common/common.service';
import mongoose, { Types } from 'mongoose';
import * as moment from 'moment';
import { StripeService } from 'src/common/helpers/stripe.service';
import { PaymentType } from 'src/payment/dto/payment.dto';
import { RazorpayService } from 'src/common/helpers/razorpay-helper.service';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';

@Injectable()
export class PassService {
  constructor(
    private readonly model: DbService,
    private readonly commonService: CommonService,
    private readonly stripe: StripeService,
    private readonly razorpayService: RazorpayService,
    private readonly cashfreeService: CashfreeService,
  ) {}

  async create(createPassDto: CreatePassDto) {
    try {
      if (
        !createPassDto.name ||
        !createPassDto.category ||
        !createPassDto.vehicleType ||
        !createPassDto.price
      ) {
        throw new HttpException(
          'All fields are required',
          HttpStatus.BAD_REQUEST,
        );
      }

      const alreadyExist = await this.model.PassType.findOne({
        vehicleType: createPassDto.vehicleType,
        category: createPassDto.category,
      });

      if (alreadyExist) {
        throw new HttpException(
          {
            error_code:
              'Pass already exists for this vehicle in same category.',
            error_description:
              'Pass already exists for this vehicle in same category.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      await this.model.PassType.create(createPassDto);

      return {
        message: 'Pass created successfully.',
      };
    } catch (error) {
      throw error;
    }
  }

  async findAllByCategory(dto: PaginationAdminListDto) {
    try {
      let options = await this.commonService.set_options(dto.page, dto.limit);

      const data = await this.model.PassType.find(
        { category: dto.category },
        { __v: 0 },
        options,
      )
        .populate('vehicleType')
        .lean()
        .exec();
      const count = await this.model.PassType.countDocuments({
        category: dto.category,
      });

      const daily_count = await this.model.PassType.countDocuments({
        category: 'daily'
      });

      const weekly_count = await this.model.PassType.countDocuments({
        category: 'weekly'
      });
      const monthly_count = await this.model.PassType.countDocuments({
        category: 'monthly'
      });
      const yearly_count = await this.model.PassType.countDocuments({
        category: 'yearly'
      });

      return { data, count, daily_count, weekly_count, monthly_count, yearly_count };

    } catch (error) {
      throw error;
    }
  }

  async findOne(id: string) {
    try {
      const data = await this.model.PassType.findById(id, { __v: 0 })
        .populate('vehicleType')
        .lean()
        .exec();

      return data;
    } catch (error) {
      throw error;
    }
  }

  async update(id: string, updatePassDto: UpdatePassDto) {
    try {
      if (!updatePassDto.name || !updatePassDto.price) {
        throw new HttpException(
          {
            error_code: 'All fields are required.',
            error_description: 'All fields are required.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const data = await this.model.PassType.findByIdAndUpdate(
        id,
        {
          $set: {
            name: updatePassDto?.name,
            price: updatePassDto?.price,
            description: updatePassDto?.description,
          },
        },
        { new: true },
      );

      return {
        message: 'Pass updated successfully.',
      };
    } catch (error) {
      throw error;
    }
  }

  async changeStatus(id: string, status: string) {
    try {
      await this.model.PassType.findByIdAndUpdate(
        new Types.ObjectId(id),
        {
          $set: {
            isActive: status === 'active',
          },
        },
        { new: true },
      );

      return {
        message: 'Pass status changed successfully.',
      };
    } catch (error) {
      throw error;
    }
  }

  async getPassesGroupedByVehicleType(userId: string, query: any) {
    try {
      const current_time = moment().utc().valueOf();

      const userPasses = await this.model.UserPass.find({
        customerId: userId,
        isActive: true,
        endDate: { $gte: current_time },
      });

      const purchasedPassIds = userPasses.map((p) => p.passTypeId);
      const purchasedVehicleTypeIds = await this.model.PassType.distinct(
        'vehicleType',
        { _id: { $in: purchasedPassIds } },
      );

      const config = await this.model.appConfiguration.findOne({});
      const isPassPaymentActive = config?.payment_methods?.pass;

      const page = Number(query.page) || 1;
      const limit = Number(query.limit) || 10;
      const skip = (page - 1) * limit;

      const totalVehicleTypes = await this.model.PassType.aggregate([
        {
          $match: {
            $or: [{ isActive: true }, { _id: { $in: purchasedPassIds } }],
          },
        },
        {
          $lookup: {
            from: 'vehicle_types',
            localField: 'vehicleType',
            foreignField: '_id',
            as: 'vehicleTypeDetails',
            pipeline: [
              {
                $lookup: {
                  from: 'vehiclesprices',
                  localField: '_id',
                  foreignField: 'vehicle_id',
                  as: 'vehiclePriceDetails',
                  pipeline: [{ $match: { is_active: true } }],
                },
              },
              { $match: { vehiclePriceDetails: { $ne: [] } } },
            ],
          },
        },
        { $unwind: '$vehicleTypeDetails' },
        { $group: { _id: '$vehicleTypeDetails._id' } },
        { $count: 'total' },
      ]);

      const totalItems = totalVehicleTypes[0]?.total || 0;
      const totalPages = Math.ceil(totalItems / limit);

      const result = await this.model.PassType.aggregate([
        {
          $match: {
            $or: [{ isActive: true }, { _id: { $in: purchasedPassIds } }],
          },
        },

        { $sort: { _id: 1 } },

        {
          $lookup: {
            from: 'vehicle_types',
            localField: 'vehicleType',
            foreignField: '_id',
            as: 'vehicleTypeDetails',
            pipeline: [
              {
                $lookup: {
                  from: 'vehiclesprices',
                  localField: '_id',
                  foreignField: 'vehicle_id',
                  as: 'vehiclePriceDetails',
                  pipeline: [{ $match: { is_active: true } }],
                },
              },
              { $match: { vehiclePriceDetails: { $ne: [] } } },
              { $project: { vehicle_type: 1, image: 1 } },
            ],
          },
        },

        { $unwind: '$vehicleTypeDetails' },

        {
          $lookup: {
            from: 'userpasses',
            let: { passId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$passTypeId', '$$passId'] },
                      {
                        $eq: [
                          '$customerId',
                          new mongoose.Types.ObjectId(userId),
                        ],
                      },
                      { $eq: ['$isActive', true] },
                      { $gte: ['$endDate', current_time] },
                    ],
                  },
                },
              },
            ],
            as: 'purchasedDetails',
          },
        },

        {
          $group: {
            _id: '$vehicleTypeDetails._id',
            vehicleType: { $first: '$vehicleTypeDetails' },
            passes: {
              $push: {
                _id: '$_id',
                name: '$name',
                category: '$category',
                price: '$price',
                description: '$description',
                is_purchased: { $gt: [{ $size: '$purchasedDetails' }, 0] },
                purchased_data: {
                  $cond: [
                    { $gt: [{ $size: '$purchasedDetails' }, 0] },
                    { $arrayElemAt: ['$purchasedDetails', 0] },
                    null,
                  ],
                },
              },
            },
          },
        },

        {
          $addFields: {
            hasPurchased: {
              $gt: [
                {
                  $size: {
                    $filter: {
                      input: '$passes',
                      as: 'p',
                      cond: { $eq: ['$$p.is_purchased', true] },
                    },
                  },
                },
                0,
              ],
            },
          },
        },

        {
          $addFields: {
            passes: {
              $map: {
                input: '$passes',
                as: 'p',
                in: {
                  $mergeObjects: [
                    '$$p',
                    { is_available: { $not: ['$hasPurchased'] } },
                  ],
                },
              },
            },
          },
        },
        {
          $addFields: {
            passes: {
              $map: {
                input: '$passes',
                as: 'p',
                in: {
                  $mergeObjects: [
                    '$$p',
                    {
                      sortOrder: {
                        $switch: {
                          branches: [
                            {
                              case: { $eq: ['$$p.category', 'daily'] },
                              then: 1,
                            },
                            {
                              case: { $eq: ['$$p.category', 'weekly'] },
                              then: 2,
                            },
                            {
                              case: { $eq: ['$$p.category', 'monthly'] },
                              then: 3,
                            },
                            {
                              case: { $eq: ['$$p.category', 'yearly'] },
                              then: 4,
                            },
                          ],
                          default: 99,
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
        },

        {
          $set: {
            passes: {
              $sortArray: {
                input: '$passes',
                sortBy: { sortOrder: 1 },
              },
            },
          },
        },

        {
          $addFields: {
            passes: {
              $map: {
                input: '$passes',
                as: 'p',
                in: {
                  _id: '$$p._id',
                  name: '$$p.name',
                  category: '$$p.category',
                  price: '$$p.price',
                  description: '$$p.description',
                  is_purchased: '$$p.is_purchased',
                  is_available: '$$p.is_available',
                  purchased_data: '$$p.purchased_data',
                },
              },
            },
          },
        },

        { $sort: { _id: 1 } },

        { $skip: skip },
        { $limit: limit },

        {
          $project: {
            _id: 0,
            vehicleType: 1,
            passes: 1,
          },
        },
      ]);

      if (!isPassPaymentActive) {
        result.forEach((vehicle) => {
          vehicle.passes = vehicle.passes.map((p) => ({
            ...p,
            is_available: false,
          }));
        });
      }

      return {
        message: 'Passes fetched successfully.',
        pagination: {
          totalItems,
          totalPages,
          currentPage: page,
          perPage: limit,
          nextPage: page < totalPages ? page + 1 : null,
          prevPage: page > 1 ? page - 1 : null,
        },
        data: result,
      };
    } catch (error) {
      throw error;
    }
  }

  async purchasePass(customerId: string, passTypeId: string) {
    try {
      const pass = await this.model.PassType.findById(passTypeId);

      if (!pass) {
        throw new HttpException(
          {
            error_code: 'Pass not found.',
            error_description: 'Pass not found.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      if (!pass.isActive) {
        throw new HttpException(
          {
            error_code: 'Pass is not active anymore.',
            error_description: 'Pass is not active anymore.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const userAlreadyHaveSameActivePass = await this.model.UserPass.findOne({
        customerId,
        passTypeId,
        isActive: true,
        endDate: { $gte: moment().utc().valueOf() },
      });

      if (userAlreadyHaveSameActivePass) {
        throw new HttpException(
          {
            error_code: 'You already have same active pass.',
            error_description: 'You already have same active pass.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const config = await this.model.appConfiguration.findOne({});
      const paymentGateway = config?.payment_mode || 'STRIPE';

      switch (paymentGateway?.toLowerCase()) {
        case 'stripe': {
          const customer = await this.model.customers.findOne({
            _id: customerId,
          });

          let update_customer;

          if (!customer.customer_id) {
            const stripe_customer = await this.stripe.createCustomer({
              name: customer.name,
              email: customer.email,
            });

            update_customer = await this.model.customers.findOneAndUpdate(
              { _id: customer._id },
              { customer_id: stripe_customer.id },
              { new: true },
            );
          }

          const intent = await this.stripe.createPaymentIntent({
            amount: parseFloat(pass?.price?.toFixed(2)) * 100,
            currency: 'usd',
            customer: customer?.customer_id || update_customer.customer_id,
            payment_method_options: {
              card: {
                setup_future_usage: 'none',
              },
            },
            metadata: {
              type: PaymentType.Pass,
              passTypeId: passTypeId,
              user_id: String(customer?._id),
              amount: parseFloat(pass?.price?.toFixed(2)),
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
            console.error(error, '<---empheralkey');
          }

          return {
            client_secret: intent?.client_secret,
            amount: parseFloat(pass?.price?.toFixed(2)),
            ephemeralKey: ephemeralKey?.secret ?? '',
            customer: customer?.customer_id || update_customer?.customer_id,
          };
        }

        case 'razorpay': {
          const notes = {
            type: PaymentType.Pass,
            passTypeId: passTypeId,
            user_id: String(customerId),
            amount: parseFloat(pass?.price?.toFixed(2)),
          };

          const order = await this.razorpayService.createOrder(
            Number(pass?.price?.toFixed(2)),
            'INR',
            notes,
          );

          return {
            order_id: order.id,
            amount: order?.amount,
          };
        }

        case 'cashfree': {
          const customer_data = await this.model.customers.findById(customerId);

          const notes = {
            type: PaymentType.Pass,
            passTypeId: passTypeId,
            purpose: 'driver_payment',
            user_id: String(customerId),
            amount: parseFloat(pass?.price?.toFixed(2)),
          };

          const customer = {
            customer_id: String(customerId),
            customer_phone:
              '+' + customer_data?.country_code + customer_data?.phone,
            customer_email: customer_data?.email,
            customer_name: customer_data?.name,
          };

          const order = await this.cashfreeService.createOrder(pass?.price, 'INR', customer, notes);
          return {
            order_id: order.order_id,
            amount: order?.order_amount,
            cf_order_id: order?.cf_order_id,
            payment_sessions_id: order?.payment_session_id,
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

  async updatePassExpiry() {
    try {
      const currentTime = moment().utc().valueOf();
      const passesToExpire: any = await this.model.UserPass.find({ endDate: { $lte: currentTime }, isActive: true }).populate([
        {
          path: 'passTypeId',
          select: 'name category vehicleType price description',
          populate: {
            path: 'vehicleType',
            select: 'vehicle_type image'
          }
        }
      ]).lean().exec();

      await this.model.UserPass.updateMany(
        { endDate: { $lte: currentTime }, isActive: true },
        { $set: { isActive: false } },
      );

      for (const pass of passesToExpire) {
        if (pass?.customerId) {
          const customer = await this.model.customers.findOne({
            _id: pass.customerId,
          });

          const language = customer?.preferred_language || 'english';

          // ---------------- TEMPLATE FETCH ----------------
          const template = await this.model.NotificationTemplateModel.findOne({
            key: 'PASS_EXPIRED',
          }).lean();

          if (!template || !template[language]) {
            throw new Error('Pass expired notification template not found');
          }

          const passCategory =
            pass?.passTypeId?.category || pass?.passTypeId?.name || 'ride';

          const vehicleType =
            pass?.passTypeId?.vehicleType?.vehicle_type || 'rides';

          const title = template[language].title;

          const description = template[language].body
            .replace('{{pass_category}}', passCategory)
            .replace('{{vehicle_type}}', vehicleType);
          // ------------------------------------------------

          const fcm_token = await this.commonService.fetch_fcm_token(
            pass?.customerId,
          );

          for (const fcmTokens of fcm_token) {
            let pushData = {
              title: title,
              message: description,
            };

            let data_push = {
              type: 'pass_expired',
              pass: pass,
              title: title,
              body: description,
            };

            await this.commonService.send_notification(
              pushData,
              fcmTokens?.fcm_token,
              data_push,
            );
          }
        }
      }
    } catch (error) {
    }
  }

  async getCustomerPasses(customerId: string, status: string) {
    try {
      const currentTime: number = moment().utc().valueOf();

      let passes: any;

      if (status === 'active') {
        passes = await this.model.UserPass.find({
          customerId,
          isActive: true,
          endDate: { $gte: currentTime },
        })
          .populate([
            {
              path: 'passTypeId',
              select: 'name category vehicleType price description',
              populate: {
                path: 'vehicleType',
                select: 'vehicle_type image',
              },
            },
          ])
          .lean()
          .exec();
      } else {
        passes = await this.model.UserPass.find({
          customerId,
          $or: [{ isActive: false }, { endDate: { $lte: currentTime } }],
        })
          .populate([
            {
              path: 'passTypeId',
              select: 'name category vehicleType price description',
              populate: {
                path: 'vehicleType',
                select: 'vehicle_type image',
              },
            },
          ])
          .lean()
          .exec();
      }

      return {
        message: 'Passes fetched successfully.',
        data: passes,
      };
    } catch (error) {
      throw error;
    }
  }

  async checkHaveActivePassForBooking(customerId: string, query: any) {
    return await this.commonService.checkHaveActivePassForBooking(
      customerId,
      query,
    );
  }
}
