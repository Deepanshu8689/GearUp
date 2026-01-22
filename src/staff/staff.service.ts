import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateStaffDto, FindStaffdto, staffStatus } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { DbService } from 'src/db/db.service';
import * as bcrypt from 'bcrypt';
import { Types } from 'mongoose';
import * as moment from 'moment';
import { CommonService } from 'src/common/common.service';
import { FleetStatus } from 'src/fleet/schema/fleet.schema';
import { UsersType } from 'src/auth/role/user.role';
@Injectable()
export class StaffService {
  constructor(
    private readonly model: DbService,
    private readonly common: CommonService,
  ) { }

  async create(body: CreateStaffDto, req: any) {
    try {
      let already_exist = await this.model.admin.findOne({ email: body.email.toLowerCase() });

      const already_exist_in_fleet = await this.model.Fleet.findOne({ email: body.email.toLowerCase(), temp_email: body.email.toLowerCase(), status: { $ne: FleetStatus.DELETED } });

      if (already_exist || already_exist_in_fleet) {
        throw new HttpException(
          {
            error_code: 'EMAIL_ALREADY_EXIST',
            error_description: 'Email already exist',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      let password = await bcrypt.hash(body.password, 10);

      let data = null;

      if (req?.fleet_id) {

        data = await this.model.Fleet.create({
          ...body,
          roles: body?.roles || [],
          password,
          is_email_verify: true,
          is_phone_verify: true,
          status: FleetStatus.APPROVED,
          owner: req?.fleet_id,
          type: UsersType.FleetStaff
        });

      } else {

        data = await this.model.admin.create({
          ...body, roles: body?.roles || [], password
        });

      }

      return { message: 'Staff added successfully', data };

    } catch (error) {
      throw error;
    }

  }

  async findAll(body: any) {
    try {

      const query = {
        superAdmin: false,
        is_deleted: false,
        ...(body?.status && {
          is_active: (body.status == staffStatus.active),
        }),
        ...(body?.search && {
          $or: [
            { name: { $regex: body?.search, $options: 'i' } },
            { email: { $regex: body?.search, $options: 'i' } },
          ],
        }),
        ...(body?.start_date && {
          created_at: {
            $gte: parseInt(body.start_date) || 0,
            $lte: parseInt(body.end_date) || moment().valueOf()
          },
        }),
      };

      const options = await this.common.set_options(body?.page, body?.limit)
      const data = await this.model.admin.find(query, {}, options);
      const count = await this.model.admin.countDocuments(query);
      return { data, count };
    } catch (error) {
      throw error;
    }
  }

  async findAllFleetStaff(body: FindStaffdto, req: any): Promise<{ data: any, count: number }> {
    try {

      const query = {
        owner: req?.fleet_id,
        type: UsersType.FleetStaff,
        _id: {
          $ne: new Types.ObjectId(req?.payload?.user_id)
        },
        status: {
          $ne: FleetStatus.DELETED
        },
        ...(body?.status && {
          is_active: (body.status == staffStatus.active),
        }),
        ...(body?.search && {
          $or: [
            { name: { $regex: body?.search, $options: 'i' } },
            { email: { $regex: body?.search, $options: 'i' } },
          ],
        })
      };

      const options = await this.common.set_options(body?.page, body?.limit)
      const data = await this.model.Fleet.find(query, {}, options);
      const count = await this.model.Fleet.countDocuments(query);
      return { data, count };
    } catch (error) {
      throw error;
    }
  }

  async dispatureDetails(id: string, req: any) {
    try {
      let data = null;

      if (req?.fleet_id) {
        data = await this.model.Fleet.findOne({ _id: new Types.ObjectId(id), owner: req?.fleet_id, type: UsersType.FleetStaff });
      } else {
        data = await this.model.admin.findOne({ _id: new Types.ObjectId(id) });
      }

      if (!data) {
        throw new HttpException({ error_description: 'Something went wrong!!', error_code: 'INVALID_REQUEST' }, HttpStatus.BAD_REQUEST)
      }

      return { data: data };

    } catch (error) {
      throw error;
    }
  }

  async update(id: string, body: UpdateStaffDto, req: any) {
    try {
      let password;
      let dispatcher = null;
      if (body.password) password = await bcrypt.hash(body?.password, 10);

      if (req?.fleet_id) {
        dispatcher = await this.model.Fleet.findOneAndUpdate(
          { _id: new Types.ObjectId(id), status: { $ne: FleetStatus.DELETED } },
          { ...body, password, roles: body?.roles || [], updated_at: moment().utc().valueOf() },
          { new: true }
        );
      } else {
        dispatcher = await this.model.admin.findOneAndUpdate(
          { _id: new Types.ObjectId(id), is_deleted: false },
          { ...body, password, roles: body?.roles || [], updated_at: moment().utc().valueOf() },
          { new: true }
        );
      }

      if (!dispatcher) {
        throw new HttpException({ error_desription: "Something went wrong!!", error_code: "INVALID_REQUEST" }, HttpStatus.BAD_REQUEST)
      }

      return { message: 'staff update successfully', dispatcher };

    } catch (error) {
      throw error;
    }

  }

  async remove(id: string, req: any) {
    try {
      await this.model.admin.findOneAndDelete(
        { _id: new Types.ObjectId(id) }
      );
      throw new HttpException({ message: "Deleted successfully" }, HttpStatus.OK)
    } catch (error) {
      throw error
    }
  }

  async update_status(id: string, req: any) {
    try {
      let dispature = null;
      if (req?.fleet_id) {
        dispature = await this.model.Fleet.findOne({ _id: new Types.ObjectId(id), owner: req?.fleet_id, type: UsersType.FleetStaff });
        if (dispature) {
          if (dispature.status === FleetStatus.BLOCK) {
            dispature.status = FleetStatus.APPROVED;
          } else {
            dispature.status = FleetStatus.BLOCK;
          }
          await dispature.save();
        }
      } else {
        dispature = await this.model.admin.findOne({ _id: new Types.ObjectId(id), is_deleted: false });
        if (dispature) {
          dispature.is_active = !dispature.is_active;
          await dispature.save();
        }
      }
      return { message: 'Staff status update successfully', dispature };
    } catch (error) {
      throw error;
    }
  }
}
