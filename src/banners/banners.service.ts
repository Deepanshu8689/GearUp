import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import { DbService } from 'src/db/db.service';
import { PaginationDto } from 'src/service-area/dto/create-service-area.dto';
import { Types } from 'mongoose';

@Injectable()
export class BannersService {

  constructor(
    private readonly model: DbService
  ) { }

  async create(createBannerDto: CreateBannerDto) {

    try {

      if (!createBannerDto?.image) {
        throw new HttpException({
          error_code:
            'Image is required',
          error_description:
            'Image is required',
        }, HttpStatus.BAD_REQUEST);
      }

      const totalBanners = await this.model.Banners.countDocuments();

      if (totalBanners >= 5) {
        throw new HttpException({
          error_code:
            'Only 5 banners are allowed at a time.',
          error_description:
            'Only 5 banners are allowed at a time.',
        }, HttpStatus.BAD_REQUEST);
      }

      await this.model.Banners.create({
        title: createBannerDto.title,
        description: createBannerDto.description,
        image: createBannerDto.image
      });

      return {
        message: 'Banner created successfully',
        success: true
      }

    } catch (error) {
      throw error;

    }

  }

  async findAll(query: PaginationDto): Promise<{
    banners: any[];
    meta: { page: number; limit: number; totalPages: number };
  }> {

    try {

      let { page = 1, limit = 10, search = "" } = query;

      page = parseInt(String(page)) || 1;
      limit = parseInt(String(limit)) || 10;

      const skip = (page - 1) * limit;

      const searchQuery = {
        $or: [
          { title: { $regex: search, $options: 'i' } }
        ]
      };

      const [banners, total] = await Promise.all([
        this.model.Banners.find(searchQuery).skip(skip).limit(limit).sort({ createdAt: -1 }).lean(),
        this.model.Banners.countDocuments(searchQuery)
      ]);

      const meta = {
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        total
      };

      return { banners, meta };

    } catch (error) {
      throw error;

    }

  }

  async findOne(id: string): Promise<any> {

    try {

      const result = await this.model.Banners.findById(new Types.ObjectId(id)).lean();

      if (!result) {
        throw new HttpException({
          code: "NOT_FOUND",
          description: "Banner not found"
        }, HttpStatus.NOT_FOUND)
      }

      return result;

    } catch (error) {

      throw error;

    }

  }

  async update(id: string, updateBannerDto: UpdateBannerDto) {

    try {

      if (!updateBannerDto?.image) {
        throw new HttpException('Banner image is required.', HttpStatus.BAD_REQUEST);
      }

      const updatedLocation = await this.model.Banners.findByIdAndUpdate(
        new Types.ObjectId(id),
        {
          $set: updateBannerDto
        },
        { new: true }
      );

      if (!updatedLocation) {
        throw new HttpException({
          code: "NOT_FOUND",
          description: "Banner not found"
        }, HttpStatus.NOT_FOUND)
      }

      return {
        message: "Banner updated successfully"
      }

    } catch (error) {
      throw error;

    }

  }

  async remove(id: string) {

    try {

      const deletedLocation = await this.model.Banners.findByIdAndDelete(new Types.ObjectId(id));

      if (!deletedLocation) {
        throw new HttpException({
          code: "NOT_FOUND",
          description: "Banner not found"
        }, HttpStatus.NOT_FOUND)
      }

      return { message: "Service area deleted successfully" };

    } catch (error) {
      throw error;

    }

  }

  async getBanners(): Promise<any> {

    try {

      const activeBanners = await this.model.Banners.find()
        .select("_id title description image")
        .lean();

      return {
        data: activeBanners,
        success: true
      };

    } catch (error) {
      throw error;

    }

  }

}
