import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateCompanyDto } from './dto/create-company.dto';
import { AddCompanyRiderRequestDto, BlockUnblockStaffDto, CreateCompanyStaffDto, DashboardCardDto, GetCompanyStaffQueryDto, ListCompanyBookingDto, ListCompanyDto, UpdateCompanyDto, UpdateCompanyStaffDto } from './dto/update-company.dto';
import { DbService } from 'src/db/db.service';
import { CompanyRoleType } from './schema/company.schema';
import { PipelineStage, Types } from 'mongoose';
import { BookingStatus } from 'src/booking/schema/booking.schema';

const invoice_list = [
  {
    "_id": "66a1f0a1b2c3d4e500000002",
    "invoiceId": "INV-2025-0002",
    "amount": 18450,
    "rides_count": 73,
    "adjusted_from_wallet": 0,
    "due_amount": 18450,
    "status": "PAID",
    "start_date": "2025-02-08T00:00:00.000Z",
    "end_date": "2025-02-14T23:59:59.999Z",
    "createdAt": "2025-02-15T09:20:15.000Z",
    "updatedAt": "2025-02-15T11:05:40.000Z",
    "company": {
      "name": "Qixs Mobility Pvt Ltd",
      "phone_number": "9876543210",
      "country_code": "+91",
      "email": "billing@qixs.com"
    }
  }
];

enum CompanyListingStatus {

  ACTIVE = "active",
  BLOCKED = "blocked",
  DELETED = "deleted"

}

@Injectable()
export class CompanyService {

  constructor(
    private readonly model: DbService,
  ) { }

  private getDateRange(filter: 'day' | 'week' | 'month') {
    const now = new Date();
    let start: Date;

    switch (filter) {
      case 'day':
        start = new Date(now.setHours(0, 0, 0, 0));
        break;

      case 'week':
        const day = now.getDay() || 7; // Sunday fix
        start = new Date(now);
        start.setDate(now.getDate() - day + 1);
        start.setHours(0, 0, 0, 0);
        break;

      case 'month':
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        break;

      default:
        start = new Date(0);
    }

    return {
      startTimestamp: start.getTime(),
      endTimestamp: Date.now()
    };
  }

  getDashbord = async (req: any, dto: DashboardCardDto) => {
    try {
      const { _id: companyId } = req.user;
      const { startTimestamp, endTimestamp } = this.getDateRange(dto.duration || 'month');

      const result = await this.model.booking.aggregate([
        {
          $match: {
            company_id: companyId,
            created_at: {
              $gte: startTimestamp,
              $lte: endTimestamp
            }
          }
        },
        {
          $group: {
            _id: null,

            total_bookings: { $sum: 1 },

            total_expenses: {
              $sum: { $ifNull: ['$total_amount', 0] }
            },

            pending_bookings: {
              $sum: {
                $cond: [
                  { $eq: ['$booking_status', BookingStatus.Request] },
                  1,
                  0
                ]
              }
            },

            active_rides: {
              $sum: {
                $cond: [
                  { $eq: ['$booking_status', BookingStatus.Accept] },
                  1,
                  0
                ]
              }
            },

            completed_rides: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$booking_status', BookingStatus.Completed] },
                      { $ne: ['$complete_delivery_at', null] },
                      { $ne: ['$complete_delivery_at', 0] }
                    ]
                  },
                  1,
                  0
                ]
              }
            }

          }
        },
        {
          $project: {
            _id: 0,
            total_bookings: 1,
            total_expenses: 1,
            pending_bookings: 1,
            active_rides: 1,
            completed_rides: 1
          }
        }
      ]);

      return {
        data:
          result[0] || {
            total_bookings: 0,
            total_expenses: 0,
            pending_bookings: 0,
            active_rides: 0,
            completed_rides: 0
          }
      };
    } catch (error) {
      throw error;
    }
  };


  create(createCompanyDto: CreateCompanyDto) {
    try {
      const { name, email, phone } = createCompanyDto;
      const normalizedEmail = email.toLowerCase();

      const is_existing = this.model.CompanyModel.findOne({
        $or: [
          { email: normalizedEmail },
          {
            $and: [
              { country_code: createCompanyDto.country_code },
              { phone: createCompanyDto.phone }
            ]
          }
        ]
      });

      if (is_existing) {
        throw new HttpException(
          'Company with this email or phone number already exists.',
          HttpStatus.BAD_REQUEST,
        );
      }

      const company = this.model.CompanyModel.create({
        name,
        email: normalizedEmail,
        phone,
        country_code: createCompanyDto.country_code,
        department: createCompanyDto.department,
        credit_limit: createCompanyDto.credit_limit,
        billing_duration: createCompanyDto.billing_duration,
      });

      return {
        message: "Company created successfully",
        data: company
      };
    } catch (error) {
      throw error;
    };
  }

  async findAll(
    dto: ListCompanyDto
  ) {
    try {

      const {
        page = 1,
        limit = 10,
        search = "",
        status = CompanyListingStatus.ACTIVE
      } = dto;

      const skip = (Number(page || 1) - 1) * Number(limit || 10);

      // filter by status
      let filter: any = {
        role_type: CompanyRoleType.COMPANY_ADMIN
      };

      switch (status) {

        case CompanyListingStatus.ACTIVE:
          filter = {
            ...filter,
            is_block: false,
            is_deleted: false
          }
          break;

        case CompanyListingStatus.BLOCKED:
          filter = {
            ...filter,
            is_block: true,
            is_deleted: false
          }
          break;

        case CompanyListingStatus.DELETED:
          filter = {
            ...filter,
            is_deleted: true
          }
          break;

      }

      if (search) {
        filter.$or = [
          { name: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
          { phone: { $regex: search, $options: 'i' } },
        ];
      }

      const [data, total, activeCount, blockedCount, deletedCount] = await Promise.all([
        this.model.CompanyModel
          .find(filter)
          .skip(skip)
          .limit(Number(limit || 10))
          .sort({ created_at: -1 }),

        this.model.CompanyModel.countDocuments({ role_type: CompanyRoleType.COMPANY_ADMIN }),
        this.model.CompanyModel.countDocuments({ role_type: CompanyRoleType.COMPANY_ADMIN, is_block: false, is_deleted: false }),
        this.model.CompanyModel.countDocuments({ role_type: CompanyRoleType.COMPANY_ADMIN, is_block: true, is_deleted: false }),
        this.model.CompanyModel.countDocuments({ role_type: CompanyRoleType.COMPANY_ADMIN, is_deleted: true }),
      ]);

      return {
        message: 'Company list fetched successfully',
        data,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / Number(limit || 10)),
          activeCount,
          blockedCount,
          deletedCount
        },
      };
    } catch (error) {
      throw error;
    }
  }

  async update(id: string, updateCompanyDto: UpdateCompanyDto) {
    try {
      const company = await this.model.CompanyModel.findById(id);

      if (!company) {
        throw new HttpException('Company not found', HttpStatus.NOT_FOUND);
      }

      if (updateCompanyDto.email) {
        const normalizedEmail = updateCompanyDto.email.toLowerCase();

        const emailExists = await this.model.CompanyModel.findOne({
          _id: { $ne: id },
          email: normalizedEmail,
        });

        if (emailExists) {
          throw new HttpException(
            'Company with this email already exists',
            HttpStatus.BAD_REQUEST,
          );
        }

        updateCompanyDto.email = normalizedEmail;
      }

      if (updateCompanyDto.phone && updateCompanyDto.country_code) {
        const phoneExists = await this.model.CompanyModel.findOne({
          _id: { $ne: id },
          country_code: updateCompanyDto.country_code,
          phone: updateCompanyDto.phone,
        });

        if (phoneExists) {
          throw new HttpException(
            'Company with this phone number already exists',
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      const updatedCompany = await this.model.CompanyModel.findByIdAndUpdate(
        id,
        { $set: updateCompanyDto },
        { new: true },
      );

      return {
        message: 'Company updated successfully',
        data: updatedCompany,
      };
    } catch (error) {
      throw error;
    }
  }

  // remove(id: number) {
  //   return `This action removes a #${id} company`;
  // }


  request_rider = async (req: any, data: AddCompanyRiderRequestDto) => {
    try {
      const { name, email, phone } = data;
      const existingRequest = await this.model.CompanyRiderModel.findOne({
        $or: [
          { email: email },
          {
            $and: [
              { country_code: phone.prefix },
              { phone_number: phone.number }
            ]
          }
        ]
      });
      if (existingRequest) {
        throw new HttpException(
          'This email or phone number already exists.',
          HttpStatus.BAD_REQUEST,
        );
      }
      await this.model.CompanyRiderModel.create({
        name: name,
        email,
        phone_number: phone.number,
        country_code: phone.prefix
      })

      return {
        message: "Rider request sent successfully.",
      }
    } catch (error) {
      throw error
    }
  }

  create_client = async (req: any, data: AddCompanyRiderRequestDto) => {
    const { name, email, phone } = data;
    const existingRequest = await this.model.CompanyRiderModel.findOne({
      $or: [
        { email: email },
        {
          $and: [
            { country_code: phone.prefix },
            { phone_number: phone.number }
          ]
        }
      ]
    });

    if (existingRequest) {
      throw new HttpException(
        'This email or phone number already exists.',
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.model.CompanyRiderModel.create({
      name: name,
      email,
      phone_number: phone.number,
      country_code: phone.prefix
    })

    return {
      message: "Client cteated successfully.",
    }
  }

  async createCompanyStaff(req: any, data: CreateCompanyStaffDto) {
    try {
      const { _id: userId } = req.user;
      const { name, email, permissions, image = null } = data;
      const already_exist = await this.model.CompanyModel.findOne({
        email: email,
        is_deleted: false,
        // company_id: userId
      }).lean();

      if (already_exist) {
        throw new HttpException(
          {
            error_code: 'USER_ALREADY_EXIST',
            error_description: 'Email already in use! Please use a different email.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      if (already_exist?.is_block) {
        throw new HttpException(
          {
            error_code: 'ACCOUNT_ALREADY_EXIST_BUT_BLOCKED',
            error_description: 'Account already exist - but blocked - please activate',
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      const payload = {
        role_type: CompanyRoleType.COMPANY_STAFF,
        name: name,
        email,
        image,
        role: CompanyRoleType.COMPANY_STAFF,
        company_id: userId,
        permissions,
      }

      const user = await this.model.CompanyModel.create(payload);

      return {
        message: 'Company staff created successfully',
        data: user,
      };
    } catch (error) {
      throw error;
    }
  }


  async getCompanyStaffList(req: any, query: GetCompanyStaffQueryDto) {
    try {
      const { _id: companyId } = req.user;
      const { search = '', page = 1, limit = 10 } = query;

      const skip = (page - 1) * limit;

      const searchFilter =
        search
          ? {
            $or: [
              { name: { $regex: search, $options: 'i' } },
              { email: { $regex: search, $options: 'i' } },
              { phone: { $regex: search, $options: 'i' } },
            ],
          }
          : {};

      const filterQuery = {
        is_deleted: false,
        company_id: companyId,
        role_type: CompanyRoleType.COMPANY_STAFF,
        ...searchFilter,
      };

      const [list, total] = await Promise.all([
        this.model.CompanyModel.find(filterQuery)
          .skip(skip)
          .limit(Number(limit))
          .sort({ created_at: -1 })
          .lean(),

        this.model.CompanyModel.countDocuments(filterQuery),
      ]);

      return {
        message: 'Company staff fetched successfully',
        data: list || [],
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      // return proper error from HttpException
      if (error instanceof HttpException) {
        throw error;
      }

      // fallback for any unexpected errors
      throw new HttpException(
        {
          error_code: 'INTERNAL_SERVER_ERROR',
          error_description: error?.message || 'Something went wrong',
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async getStaffById(id: string) {
    try {

      const staff = await this.model.CompanyModel.findOne({
        _id: new Types.ObjectId(id),
        is_deleted: false,
      }).lean();

      if (!staff) {
        throw new HttpException(
          {
            error_code: `${staff?.role_type === CompanyRoleType.COMPANY_STAFF ? "STAFF_NOT_FOUND" : "COMPANY_NOT_FOUND"}`,
            error_description: `${staff?.role_type === CompanyRoleType.COMPANY_STAFF ? "Staff" : "Company"} does not exist.`
          },
          HttpStatus.BAD_REQUEST
        );
      }

      return {
        message: `${staff?.role_type === CompanyRoleType.COMPANY_STAFF ? "Staff" : "Company"} details fetched successfully.`,
        data: staff
      };

    } catch (error) {
      throw error;
    }
  }

  async updateStaff(id: string, data: UpdateCompanyStaffDto) {
    try {
      const staff = await this.model.CompanyModel.findOne({
        _id: new Types.ObjectId(id),
        is_deleted: false,
        role_type: CompanyRoleType.COMPANY_STAFF
      });

      if (!staff) {
        throw new HttpException(
          {
            error_code: "STAFF_NOT_FOUND",
            error_description: "Staff does not exist."
          },
          HttpStatus.BAD_REQUEST
        );
      }

      if (data.email) {
        const alreadyExist = await this.model.CompanyModel.findOne({
          email: data.email,
          _id: { $ne: id },
          is_deleted: false
        });

        if (alreadyExist) {
          throw new HttpException(
            {
              error_code: "EMAIL_ALREADY_IN_USE",
              error_description: "Email already in use by another staff."
            },
            HttpStatus.BAD_REQUEST
          );
        }
      }

      const updatePayload: any = {};

      if (data.name) updatePayload.name = data.name;
      if (data.email) updatePayload.email = data.email;
      if (data.phone) updatePayload.phone = data.phone;
      if (data.image) updatePayload.image = data.image;
      if (data.permissions) updatePayload.permissions = data.permissions;

      const updated = await this.model.CompanyModel.findByIdAndUpdate(
        id,
        { $set: updatePayload },
        { new: true }
      ).lean();

      return {
        message: "Staff updated successfully",
        data: updated
      };

    } catch (error) {
      throw error;
    }
  }

  async blockUnblockStaff(id: string, data: BlockUnblockStaffDto) {
    try {
      const { is_block, block_reason } = data;

      const staff = await this.model.CompanyModel.findOne({
        _id: new Types.ObjectId(id),
        is_deleted: false
      });

      if (!staff) {
        throw new HttpException(
          {
            error_code: staff?.role_type === CompanyRoleType.COMPANY_STAFF ? "STAFF_NOT_FOUND" : "COMPANY_NOT_FOUND",
            error_description: staff?.role_type === CompanyRoleType.COMPANY_STAFF ? "Staff does not exist." : "Company does not exist."
          },
          HttpStatus.BAD_REQUEST
        );
      }

      if (is_block === true && !block_reason) {
        throw new HttpException(
          {
            error_code: "BLOCK_REASON_REQUIRED",
            error_description: `Please provide a reason for blocking the ${staff?.role_type === CompanyRoleType.COMPANY_STAFF ? "staff" : "company"}.`
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const updatePayload: any = {
        is_block
      };

      if (is_block) {
        updatePayload.block_reason = block_reason;
        updatePayload.blocked_at = new Date();
      } else {
        updatePayload.block_reason = null;
        updatePayload.blocked_at = null;
      }

      const updated = await this.model.CompanyModel.findByIdAndUpdate(
        id,
        { $set: updatePayload },
        { new: true }
      ).lean();

      return {
        message: is_block
          ? `${staff?.role_type === CompanyRoleType.COMPANY_STAFF ? "Staff" : "Company"} blocked successfully`
          : `${staff?.role_type === CompanyRoleType.COMPANY_STAFF ? "Staff" : "Company"} unblocked successfully`,
        data: updated
      };

    } catch (error) {
      throw error;
    }
  }

  async removeStaff(id: string) {
    try {
      const result = await this.model.CompanyModel.updateOne(
        { _id: new Types.ObjectId(id), is_deleted: false },
        { is_deleted: true }
      );

      // No document found
      if (result.matchedCount === 0) {
        throw new HttpException(
          {
            error_code: "STAFF_NOT_FOUND",
            error_description: "Staff does not exist or is already deleted."
          },
          HttpStatus.BAD_REQUEST
        );
      }

      // Not updated for some reason
      if (result.modifiedCount === 0) {
        throw new HttpException(
          {
            error_code: "DELETE_FAILED",
            error_description: "Unable to delete staff. Try again later."
          },
          HttpStatus.INTERNAL_SERVER_ERROR
        );
      }

      // Success
      return {
        message: "Deleted successfully",
        status: true
      };

    } catch (error) {
      throw error;
    }
  }

  async getCompanyBookings(req: any, query: ListCompanyBookingDto) {
    try {
      const companyId = query?.company_id
        ? new Types.ObjectId(query.company_id)
        : req.user?._id;

      const page = Math.max(Number(query.page) || 1, 1);
      const limit = Math.max(Number(query.limit) || 10, 1);
      const skip = (page - 1) * limit;

      const search = query?.search?.trim();
      const dateFilter = query?.filter; // day | week | month | year

      let dateCondition = {};
      if (dateFilter) {
        const { startTimestamp, endTimestamp } =
          this.getDateRange(dateFilter);

        dateCondition = {
          created_at: {
            $gte: startTimestamp,
            $lte: endTimestamp,
          },
        };
      }

      const matchCondition = {
        $match: {
          company_id: new Types.ObjectId(companyId),
          ...dateCondition,
          ...(query.client && {
            company_client_id: new Types.ObjectId(query.client),
          }),
          ...(query.rider && {
            customer_id: new Types.ObjectId(query.rider),
          }),
        },
      };

      const pipeline: any[] = [
        matchCondition,

        // 🔹 Customer
        {
          $lookup: {
            from: 'customers',
            let: { id: '$customer_id' },
            pipeline: [
              { $match: { $expr: { $eq: ['$_id', '$$id'] } } },
              { $project: { _id: 1, name: 1, image: 1 } },
            ],
            as: 'customer',
          },
        },
        { $unwind: { path: '$customer', preserveNullAndEmptyArrays: true } },

        // 🔹 Company
        {
          $lookup: {
            from: 'companies',
            let: { id: '$company_id' },
            pipeline: [
              { $match: { $expr: { $eq: ['$_id', '$$id'] } } },
              { $project: { _id: 1, name: 1, image: 1 } },
            ],
            as: 'company',
          },
        },
        { $unwind: { path: '$company', preserveNullAndEmptyArrays: true } },

        // 🔹 Company Client
        {
          $lookup: {
            from: 'companyclients',
            let: { id: '$company_client_id' },
            pipeline: [
              { $match: { $expr: { $eq: ['$_id', '$$id'] } } },
              { $project: { _id: 1, name: 1, image: 1 } },
            ],
            as: 'companyclient',
          },
        },
        {
          $unwind: {
            path: '$companyclient',
            preserveNullAndEmptyArrays: true,
          },
        },
      ];

      // 🔥 Search (post lookup)
      if (search) {
        pipeline.push({
          $match: {
            $or: [
              { booking_id: { $regex: search, $options: 'i' } },
              { 'customer.name': { $regex: search, $options: 'i' } },
              { 'company.name': { $regex: search, $options: 'i' } },
              { 'companyclient.name': { $regex: search, $options: 'i' } },
            ],
          },
        });
      }

      pipeline.push(
        {
          $project: {
            customer: 1,
            company: 1,
            companyclient: 1,
            booking_id: 1,
            pickup_address: 1,
            drop_address: 1,
            request_type: 1,
            created_at: 1,
            status: 1,
            total_amount: 1,
            payment_status: 1,
            booking_status: 1,
            ride_status: 1,
            is_ride_started: 1,
          },
        },
        {
          $facet: {
            data: [
              { $sort: { _id: -1 } },
              { $skip: skip },
              { $limit: limit },
            ],
            count: [{ $count: 'total' }],
          },
        },
      );

      const bookings = await this.model.booking.aggregate(pipeline);
      const total = bookings[0]?.count[0]?.total || 0;

      return {
        message: 'Company bookings fetched successfully',
        data: bookings[0]?.data || [],
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      throw error;
    }
  }

  async getCompanyBookingDetails(req: any, companyId: string) {
    try {
      const matchCondition = {
        $match: {
          _id: new Types.ObjectId(companyId),
        },
      };

      const bookings = await this.model.booking.aggregate([
        matchCondition,
        {
          $lookup: {
            from: 'customers',
            let: { id: '$customer_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                  email: 1,
                  phone: 1,
                  country_code: 1,
                },
              },
            ],
            as: 'customer',
          },
        },
        { $unwind: { path: '$customer', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'companies',
            let: { id: '$company_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                  email: 1,
                  phone: 1,
                  country_code: 1,
                },
              },
            ],
            as: 'company',
          },
        },
        { $unwind: { path: '$company', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'companyclients',
            let: { id: '$company_client_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                  email: 1,
                  phone: 1,
                  country_code: 1,
                },
              },
            ],
            as: 'companyclient',
          },
        },
        { $unwind: { path: '$companyclient', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'drivers',
            let: { id: '$driver_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  image: 1,
                  email: 1,
                  phone: 1,
                  country_code: 1,
                },
              },
            ],
            as: 'driver',
          },
        },
        { $unwind: { path: '$driver', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'vehicle_types',
            let: { id: '$vehicle_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$_id', '$$id'] },
                },
              },
              {
                $project: {
                  _id: 1,
                  vehicle_type: 1,
                  image: 1,
                },
              },
            ],
            as: 'vehicle_types',
          },
        },
        { $unwind: { path: '$vehicle_types', preserveNullAndEmptyArrays: true } },
      ]);

      return {
        message: `Booking's details fetched successfully`,
        data: bookings[0] || {},
      };
    } catch (error) {
      throw error;
    }
  }

  getInvoices = async (req: any, filters: ListCompanyBookingDto) => {
    try {
      const { _id: companyId } = req.user;

      const page = Number(filters?.page) > 0 ? Number(filters.page) : 1;
      const limit = Number(filters?.limit) > 0 ? Number(filters.limit) : 10;
      const skip = (page - 1) * limit;

      const sortField = 'createdAt';
      const sortOrder = -1;

      const matchStage: Record<string, any> = {
        company_id: companyId,
      };

      if (filters?.status) {
        matchStage.status = filters.status;
      }

      const pipeline: PipelineStage[] = [
        { $match: matchStage },
        {
          $lookup: {
            from: 'companies',
            localField: 'company_id',
            foreignField: '_id',
            as: 'company',
          },
        },
        { $unwind: { path: '$company', preserveNullAndEmptyArrays: true } },
        {
          $sort: {
            [sortField]: sortOrder,
          },
        },
        { $skip: skip },
        { $limit: limit },
        {
          $project: {
            _id: 1,
            'company.name': 1,
            'company.phone_number': 1,
            'company.country_code': 1,
            'company.email': 1,
            invoiceId: 1,
            amount: 1,
            rides_count: 1,
            adjusted_from_wallet: 1,
            due_amount: 1,
            status: 1,
            start_date: 1,
            end_date: 1,
            createdAt: 1,
            updatedAt: 1,
          },
        },
      ];

      const data = await this.model.InvoiceModel.aggregate(pipeline);
      const totalCount = await this.model.InvoiceModel.countDocuments(matchStage);

      return {
        message: data.length ? 'Invoice found' : 'This is dummy invoice',
        data: data.length ? data : invoice_list,
        pagination: {
          total: totalCount,
          page,
          limit,
          totalPages: Math.ceil(totalCount / limit),
        },
      };
    } catch (error) {
      throw error;
    }
  };


  updateCreaditLimitByAdmin = async (company_id: string, credit_limit: number) => {
    try {
      const company = await this.model.CompanyModel.findOne({ _id: new Types.ObjectId(company_id), is_deleted: false });
      if (!company) {
        throw new HttpException(
          {
            error_code: "USER_NOT_FOUND",
            error_description: "company not found."
          },
          HttpStatus.NOT_FOUND
        );
      }

      company.credit_limit_assign = credit_limit;
      company.credit_limit = credit_limit;
      await company.save();

      return {
        message: `Credit limit assign successfully`,
        data: company
      }
    } catch (error) {
      throw error;
    }
  }




}
