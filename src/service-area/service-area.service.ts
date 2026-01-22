import { HttpException, HttpStatus, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { CreateServiceAreaDto, PaginationDto } from './dto/create-service-area.dto';
import { UpdateServiceAreaDto } from './dto/update-service-area.dto';
import { DbService } from 'src/db/db.service';
import { CentralPointStatus } from './schema/services-area.schema';
import { Types } from 'mongoose';
import * as turf from '@turf/turf';
import { Feature, Polygon, MultiPolygon } from 'geojson';
import axios from 'axios';
@Injectable()
export class ServiceAreaService {
  constructor(private readonly model: DbService) {}

  async getPolygonCoordinates(city: string) {
    console.log("⚡ START: getPolygonCoordinates()");
    console.log("➡️ Input city (raw):", city);

    try {
      const decodedCity = decodeURIComponent(city);
      console.log("🔓 Decoded city:", decodedCity);

      const cleanedCity = decodedCity.replace(/\s*,\s*/g, ',').trim();
      console.log("🧹 Cleaned city:", cleanedCity);

      const encodedCity = encodeURIComponent(cleanedCity);
      const url = `https://nominatim.openstreetmap.org/search?format=json&polygon_geojson=1&q=${encodedCity}`;

      console.log("🌐 API URL:", url);

      const response = await axios.get(url, {
        headers: {
          'User-Agent': 'ReadyCabApp/1.0 (contact: readycab@gmail.com)',
          'Accept-Language': 'en',
        },
      });

      console.log(`📦 Response contains ${response.data?.length || 0} results`);

      if (!response.data || response.data.length === 0) {
        throw new NotFoundException(`City '${decodedCity}' not found`);
      }

      // Search through ALL results to find one with Polygon or MultiPolygon
      let geojson = null;
      let resultIndex = -1;

      for (let i = 0; i < response.data.length; i++) {
        const result = response.data[i];
        console.log(`🔍 Checking result ${i}: type=${result.geojson?.type}, display_name=${result.display_name}`);

        if (result.geojson &&
          (result.geojson.type === 'Polygon' || result.geojson.type === 'MultiPolygon')) {
          geojson = result.geojson;
          resultIndex = i;
          console.log(`✅ Found valid geometry at index ${i}`);
          break;
        }
      }

      if (!geojson) {
        // Log all result types for debugging
        const types = response.data.map((r, i) => `[${i}]: ${r.geojson?.type || 'no geojson'}`).join(', ');
        console.log(`❌ No Polygon/MultiPolygon found. Available types: ${types}`);

        throw new NotFoundException(
          `Could not find polygon boundary for '${decodedCity}'. ` +
          `Nominatim returned ${response.data.length} result(s) but none had polygon data.`
        );
      }

      console.log("📍 Geometry type:", geojson.type);

      let polygon;

      if (geojson.type === 'Polygon') {
        polygon = turf.polygon(geojson.coordinates);
      } else if (geojson.type === 'MultiPolygon') {
        polygon = turf.polygon(geojson.coordinates[0]);
      }

      const simplified = turf.simplify(polygon, {
        tolerance: 0.01,
        highQuality: true
      });

      console.log("✅ Returning simplified coordinates");
      return simplified.geometry.coordinates[0];

    } catch (error) {
      console.error("❌ ERROR in getPolygonCoordinates:", error.message);

      if (error instanceof NotFoundException) {
        throw error;
      }

      throw new InternalServerErrorException(
        `Failed to fetch polygon coordinates: ${error.message}`
      );
    }
  }

  async create(createServiceAreaDto: CreateServiceAreaDto) {
    try {
      if (
        !createServiceAreaDto.name ||
        !createServiceAreaDto.location ||
        !createServiceAreaDto.serviceRadius ||
        !createServiceAreaDto?.surcharge ||
        !createServiceAreaDto?.pointAddress
      ) {
        throw new HttpException(
          {
            code: 'INVALID_DATA',
            description: 'All flields are required',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      if (createServiceAreaDto?.location?.coordinates?.length !== 2) {
        throw new HttpException(
          {
            code: 'INVALID_DATA',
            description: 'Please provide valid centeral point location.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const location = createServiceAreaDto?.location?.coordinates;

      const existingServiceArea = await this.model.ServiceArea.findOne({
        location: {
          type: 'Point',
          coordinates: location,
        },
      });

      if (existingServiceArea) {
        throw new HttpException(
          {
            code: 'SERVICE_AREA_ALREADY_EXISTS',
            description: 'Service area with same central point already exists.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      await this.model.ServiceArea.create({
        name: createServiceAreaDto?.name,
        location: {
          type: 'Point',
          coordinates: createServiceAreaDto?.location?.coordinates,
        },
        pointAddress: createServiceAreaDto?.pointAddress,
        serviceRadius: createServiceAreaDto?.serviceRadius,
        status: CentralPointStatus.ACTIVE,
        surcharge: createServiceAreaDto?.surcharge,
      });

      return {
        message: 'Service area created successfully',
      };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async findAll(query: PaginationDto): Promise<{
    serviceAreas: any[];
    meta: { page: number; limit: number; totalPages: number };
  }> {
    try {
      let { page = 1, limit = 10, search = '' } = query;

      page = parseInt(String(page)) || 1;
      limit = parseInt(String(limit)) || 10;

      const skip = (page - 1) * limit;

      const searchQuery = {
        $or: [
          { name: { $regex: search, $options: 'i' } },
          { 'location.name': { $regex: search, $options: 'i' } },
        ],
      };

      const [serviceAreas, total] = await Promise.all([
        this.model.ServiceArea.find(searchQuery)
          .skip(skip)
          .limit(limit)
          .sort({ createdAt: -1 })
          .lean(),
        this.model.ServiceArea.countDocuments(searchQuery),
      ]);

      const meta = {
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };

      return { serviceAreas, meta };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async toggleUseServiceArea() {
    try {
      const appConfig = await this.model.appConfiguration.findOne().lean();

      if (appConfig?.use_service_area) {
        await this.model.appConfiguration.findOneAndUpdate(
          {},
          { $set: { use_service_area: false } },
        );

        return {
          message:
            'Location has been unrestricted by service areas successfully.',
        };
      } else {
        await this.model.appConfiguration.findOneAndUpdate(
          {},
          { $set: { use_service_area: true } },
        );

        return {
          message:
            'Location has been restricted by service areas successfully.',
        };
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async getUseServiceArea() {
    try {
      const appConfig = await this.model.appConfiguration.findOne().lean();

      return { use_service_area: appConfig?.use_service_area };
    } catch (error) {
      console.log('error', error);

      throw error;
    }
  }

  async findOne(id: string): Promise<any> {
    try {
      const result = await this.model.ServiceArea.findById(
        new Types.ObjectId(id),
      ).lean();

      if (!result) {
        throw new HttpException(
          {
            code: 'NOT_FOUND',
            description: 'Service area not found',
          },
          HttpStatus.NOT_FOUND,
        );
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async update(id: string, updateServiceAreaDto: UpdateServiceAreaDto) {
    try {
      if (updateServiceAreaDto?.location) {
        if (
          !updateServiceAreaDto?.location?.type ||
          updateServiceAreaDto?.location?.coordinates?.length !== 2
        ) {
          throw new HttpException(
            {
              code: 'INVALID_DATA',
              description: 'Please provide valid centeral point location.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      const location = updateServiceAreaDto?.location?.coordinates;

      const existingServiceArea = await this.model.ServiceArea.findOne({
        _id: { $ne: new Types.ObjectId(id) },
        location: {
          type: 'Point',
          coordinates: location,
        },
      });

      if (existingServiceArea) {
        throw new HttpException(
          {
            code: 'SERVICE_AREA_ALREADY_EXISTS',
            description: 'Service area with same central point already exists.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const updatedLocation = await this.model.ServiceArea.findByIdAndUpdate(
        new Types.ObjectId(id),
        {
          $set: updateServiceAreaDto,
        },
        { new: true },
      );

      if (!updatedLocation) {
        throw new HttpException(
          {
            code: 'NOT_FOUND',
            description: 'Service area not found',
          },
          HttpStatus.NOT_FOUND,
        );
      }

      return {
        message: 'Service area updated successfully',
      };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async changeStatus(id: string, status: string) {
    try {
      let update_data;

      if (status?.toUpperCase() === CentralPointStatus.ACTIVE) {
        update_data = await this.model.ServiceArea.findByIdAndUpdate(
          new Types.ObjectId(id),
          { $set: { status: CentralPointStatus.ACTIVE } },
          { new: true },
        );
      } else {
        update_data = await this.model.ServiceArea.findByIdAndUpdate(
          new Types.ObjectId(id),
          { $set: { status: CentralPointStatus.INACTIVE } },
          { new: true },
        );
      }

      if (!update_data) {
        throw new HttpException(
          {
            code: 'NOT_FOUND',
            description: 'Service area not found',
          },
          HttpStatus.NOT_FOUND,
        );
      }

      return {
        message: 'Service area status updated successfully',
      };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async remove(id: string) {
    try {
      const deletedLocation = await this.model.ServiceArea.findByIdAndDelete(
        new Types.ObjectId(id),
      );

      if (!deletedLocation) {
        throw new HttpException(
          {
            code: 'NOT_FOUND',
            description: 'Service area not found',
          },
          HttpStatus.NOT_FOUND,
        );
      }

      return { message: 'Service area deleted successfully' };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async getServiceAreas(): Promise<any> {
    try {
      const activeServiceAreas = await this.model.ServiceArea.find({
        status: CentralPointStatus.ACTIVE,
      })
        .select('_id name location serviceRadius pointAddress')
        .lean();

      return {
        data: activeServiceAreas,
        success: true,
      };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }
}
