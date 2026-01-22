import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateServiceAreaDto, PaginationDto } from './dto/create-service-area.dto';
import { UpdateServiceAreaDto } from './dto/update-service-area.dto';
import { DbService } from 'src/db/db.service';
import { CentralPointStatus, LocationType } from './schema/services-area.schema';
import { Types } from 'mongoose';
import { CommonService } from 'src/common/common.service';

@Injectable()
export class ServiceLocationService {

  constructor(
    private readonly model: DbService,
    private readonly commonService: CommonService
  ) { }

  async create(createServiceAreaDto: CreateServiceAreaDto) {

    try {

      if (!createServiceAreaDto.name || !createServiceAreaDto.location) {
        throw new HttpException({
          code: "INVALID_DATA",
          description: "All flields are required"
        }, HttpStatus.BAD_REQUEST)
      }

      const coordinates = createServiceAreaDto.location;
      const startCoordinates = coordinates?.[0];
      const endCoordinates = coordinates?.[coordinates?.length - 1];
      if (startCoordinates?.[0] !== endCoordinates?.[0] || startCoordinates?.[1] !== endCoordinates?.[1]) {
        coordinates.push([startCoordinates[0], startCoordinates[1]]);
      }

      const serviceArea = await this.model.ServiceLocation.create({
        name: createServiceAreaDto.name,
        type: createServiceAreaDto.type,
        parent: null,
        location: {
          type: 'Polygon',
          coordinates: [
            ...coordinates,
            [coordinates?.[0]?.[0], coordinates?.[0]?.[1]]
          ]
        },
        status: CentralPointStatus.ACTIVE
      });

      return {
        message: "Service area created successfully",
        serviceArea
      }
    } catch (error) {
      throw error;
    }
  }


  async findAll(query: PaginationDto): Promise<any> {

    try {

      let options = await this.commonService.set_options(query.page, query.limit);
      const page = parseInt(String(query.page)) || 1;
      const limit = parseInt(String(query.limit)) || 10;
      const skip = (page - 1) * limit;

      const searchQuery: any = {
        type: LocationType.POLYGON
      };

      if (query.status === 'active') {
        searchQuery.status = CentralPointStatus.ACTIVE;
      } else if (query.status === 'inactive') {
        searchQuery.status = CentralPointStatus.INACTIVE;
      }

      if (query.search) {
        searchQuery.name = { $regex: query?.search, $options: 'i' }
      }

      const [serviceAreas, total] = await Promise.all([
        this.model.ServiceLocation.find(searchQuery).skip(skip).limit(limit).sort({ createdAt: -1 }).lean(),
        this.model.ServiceLocation.countDocuments(searchQuery)
      ]);

      const active_count = await this.model.ServiceLocation.countDocuments({
        type: LocationType.POLYGON,
        status: CentralPointStatus.ACTIVE
      });

      const inactive_count = await this.model.ServiceLocation.countDocuments({
        type: LocationType.POLYGON,
        status: CentralPointStatus.INACTIVE
      });

      const meta = {
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        total
      };

      return {
        serviceAreas,
        meta,
        active_count,
        inactive_count
      };
    } catch (error) {
      throw error;
    }
  }

  async toggleUseServiceArea() {
    try {

      const appConfig = await this.model.appConfiguration.findOne().lean();

      if (appConfig?.use_service_area) {

        await this.model.appConfiguration.findOneAndUpdate({}, { $set: { use_service_area: false } });

        return {
          message: "Location has been unrestricted by service areas successfully."
        };

      } else {

        await this.model.appConfiguration.findOneAndUpdate({}, { $set: { use_service_area: true } });

        return {
          message: "Location has been restricted by service areas successfully."
        };
      }
    } catch (error) {
      throw error;
    }

  }

  async getUseServiceArea() {
    try {
      const appConfig = await this.model.appConfiguration.findOne().lean();
      return { use_service_area: appConfig?.use_service_area };
    } catch (error) {
      throw error;
    }
  }

  async findOne(id: string): Promise<any> {

    try {

      const country = await this.model.ServiceLocation
        .findOne({ _id: new Types.ObjectId(id) })
        .lean();

      if (!country) {
        throw new HttpException({
          code: "NOT_FOUND",
          description: "Service area not found"
        }, HttpStatus.NOT_FOUND)
      }

      const allStates = await this.model.ServiceLocation
        .find({ type: LocationType.STATE, parent: country._id })
        .lean();

      const allCities = await this.model.ServiceLocation
        .find({ type: LocationType.CITY })
        .lean();

      const stateMap = {};
      allStates.forEach((s: any) => {
        stateMap[s._id] = { ...s, cities: [] };
      });

      allCities.forEach((city: any) => {
        const parentStateId = city.parent?.toString();
        if (stateMap[parentStateId]) {
          stateMap[parentStateId].cities.push(city);
        }
      });

      const states = allStates
        .filter((state: any) => state.parent?.toString() === country._id.toString())
        .map((state: any) => {
          return {
            ...state,
            stateName: state.name,
            stateCode: state.code,
            cities: stateMap[state._id].cities?.map((city: any) => {
              return {
                ...city,
                cityName: city.name,
                cityCode: city.code,
              };
            }),
          };
        });

      const finalHierarchy = {
        ...country,
        country_name: country.name,
        // country_code: country.code,
        states,
      };
      return finalHierarchy;
    } catch (error) {
      throw error;
    }
  }

  async update(id: string, updateServiceAreaDto: UpdateServiceAreaDto) {
    try {

      const update_data = await this.model.ServiceLocation.findByIdAndUpdate(
        new Types.ObjectId(id),
        {
          $set: {
            name: updateServiceAreaDto.name,
            location: {
              type: "Polygon",
              coordinates: [
                ...updateServiceAreaDto.location,
                [updateServiceAreaDto.location?.[0]?.[0], updateServiceAreaDto.location?.[0]?.[1]]
              ]
            }
          }
        },
        { new: true }
      );

      return {
        message: "Service area updated successfully",
      };
    } catch (error) {
      throw error;
    }
  }

  async changeStatus(id: string, status: string) {

    try {

      let update_data;

      if (status?.toUpperCase() === CentralPointStatus.ACTIVE) {

        update_data = await this.model.ServiceLocation.findByIdAndUpdate(
          new Types.ObjectId(id),
          { $set: { status: CentralPointStatus.ACTIVE } },
          { new: true }
        );

      } else {

        update_data = await this.model.ServiceLocation.findByIdAndUpdate(
          new Types.ObjectId(id),
          { $set: { status: CentralPointStatus.INACTIVE } },
          { new: true }
        );

      }

      if (!update_data) {
        throw new HttpException({
          code: "NOT_FOUND",
          description: "Service area not found"
        }, HttpStatus.NOT_FOUND)
      }

      return {
        message: "Service area status updated successfully"
      }
    } catch (error) {
      throw error;
    }

  }

  async remove(id: string) {

    try {

      await this.model.ServiceLocation.deleteMany({ $or: [{ _id: new Types.ObjectId(id) }, { parent: new Types.ObjectId(id) }] });

      return { message: "Service area deleted successfully" };
    } catch (error) {
      throw error;
    }

  }

  async getServiceAreas(): Promise<any> {

    try {

      const countries = await this.model.ServiceLocation
        .find({
          status: CentralPointStatus.ACTIVE,
          type: LocationType.COUNTRY
        }).lean();

      if (!countries.length) {
        return {
          data: [],
          success: true
        };
      }

      const allStates = await this.model.ServiceLocation
        .find({ type: LocationType.STATE })
        .lean();

      const allCities = await this.model.ServiceLocation
        .find({ type: LocationType.CITY })
        .lean();

      const stateMap = {};
      allStates.forEach((s: any) => {
        stateMap[s._id] = { ...s, cities: [] };
      });

      allCities.forEach((city: any) => {
        const parentStateId = city.parent?.toString();
        if (stateMap[parentStateId]) {
          stateMap[parentStateId].cities.push(city);
        }
      });

      const finalHierarchy = countries.map((country: any) => {
        const states = allStates
          .filter((state: any) => state.parent?.toString() === country._id.toString())
          .map((state: any) => {
            return {
              _id: state._id,
              stateName: state.name,
              stateCode: state.code,
              lat: state.lat,
              lng: state.lng,
              cities: stateMap[state._id].cities?.map((city: any) => {
                return {
                  _id: city._id,
                  cityName: city.name,
                  cityCode: city.code,
                  lat: city.lat,
                  lng: city.lng,
                };
              }),
            };
          });

        return {
          _id: country._id,
          country_name: country.name,
          country_code: country.code,
          lat: country.lat,
          lng: country.lng,
          states,
        };
      });

      return {
        data: finalHierarchy,
        success: true
      };
    } catch (error) {
      throw error;
    }

  }

}
