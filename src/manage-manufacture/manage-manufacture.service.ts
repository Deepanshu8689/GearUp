import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DbService } from 'src/db/db.service';
import { CreateManufactureDto, ListManufactureDto, UpdateManufactureDto } from './dto/create-manage-manufacture.dto';
import { Types } from 'mongoose';

@Injectable()
export class ManageManufactureService {

  constructor(
    private readonly model: DbService,

  ) { }

  async create(dto: CreateManufactureDto) {
    const { name, vehicle_type } = dto;

    // Find already existing manufactures
    const existing = await this.model.ManageManufactureModel.find({
      name: { $in: name },
      vehicle_type,
      is_deleted: false,
    }).select('name');

    const existingNames = existing.map(e => e.name);

    // Filter only new names
    const newNames = name.filter(n => !existingNames.includes(n));

    if (!newNames.length) {
      throw new BadRequestException({
        message: 'All manufactures already exist',
        data: {},
      });
    }

    // Prepare documents
    const payload = newNames.map(n => ({
      name: n,
      vehicle_type,
    }));

    // Insert one by one (ordered)
    const result = await this.model.ManageManufactureModel.insertMany(payload);

    return {
      message: 'Manufacture added successfully',
      data: result,
    };
  }

  async update(id: string, dto: UpdateManufactureDto) {

    const result = await this.model.ManageManufactureModel.findOneAndUpdate(
      { _id: id, is_deleted: false },
      { $set: dto },
      { new: true }
    );

    if (!result) {
      throw new NotFoundException({
        message: 'Manufacture not found',
        data: {},
      });
    }

    return {
      message: 'Manufacture updated successfully',
      data: result,
    };
  }

  async getAll(dto: ListManufactureDto) {

    const page = Number(dto.page) || 1;
    const limit = Number(dto.limit) || 10;
    const skip = (page - 1) * limit;

    const filter: any = { is_deleted: false };

    if (dto.vehicle_type) {
      filter.vehicle_type = dto.vehicle_type;
    }

    const [list, total] = await Promise.all([
      this.model.ManageManufactureModel
        .find(filter)
        .skip(skip)
        .limit(limit)
        .sort({ created_at: -1 })
        .lean(),

      this.model.ManageManufactureModel.countDocuments(filter),
    ]);

    return {
      message: 'Manufacture list fetched successfully',
      data: {
        list,
        total,
        page,
        limit,
      },
    };
  }

  async getAllByVehicle(vehicle_id: string) {

    const filter: any = { is_deleted: false, vehicle_type: new Types.ObjectId(vehicle_id) };
    console.log("filter", filter);

    const [list, total] = await Promise.all([
      this.model.ManageManufactureModel
        .find(filter)
        .lean(),

      this.model.ManageManufactureModel.countDocuments(filter),
    ]);

    return {
      message: 'Manufacture list fetched successfully',
      data: {
        list,
        total
      },
    };
  }

  async delete(id: string) {

    const result = await this.model.ManageManufactureModel.findOneAndUpdate(
      { _id: id, is_deleted: false },
      { $set: { is_deleted: true } },
      { new: true }
    );

    if (!result) {
      throw new NotFoundException({
        message: 'Manufacture not found',
        data: {},
      });
    }

    return {
      message: 'Manufacture deleted successfully',
      data: {},
    };
  }
}
