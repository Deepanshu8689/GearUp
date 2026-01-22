import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

import { DbService } from 'src/db/db.service';
import { AddBundleDto, AddVehicleDto, addVehicleDto, UpdateBundleDto, UpdateVehicleSequenceDto } from './dto/vehicle.dto';
import { VehicleAggreagation } from './vehicle.aggregation';
import { CommonService } from 'src/common/common.service';
import mongoose, { Types } from 'mongoose';
import { HttpStatusCode } from 'axios';
import * as moment from 'moment';
import { AcAvailability } from './schema/vehicle-type.schema';

enum VehicleUpdateStatus {
  Approve = 'approve',
  Reject = 'reject'
}

@Injectable()
export class VehicleService {
  constructor(
    private readonly model: DbService,
    private readonly vehicleAggregation: VehicleAggreagation,
    private readonly commonService: CommonService,
  ) { }

  async getNames(query) {
    try {
      return await this.commonService.getLocationData(query?.lat, query?.lng);
    } catch (error) {
      throw error;
    }
  }

  async findVehicleType(payload) {
    try {

      let user;

      const localizedVehicleTypes = [];

      if (payload.scope === 'customer') {
        user = await this.model.customers.findOne({ _id: payload.user_id });
      }

      if (payload.scope === 'driver') {
        user = await this.model.drivers.findOne({ _id: payload.user_id });
      }

      if (payload.scope === 'agent') {
        user = await this.model.agents.findOne({ _id: payload.user_id });
      }

      const data = await this.model.vehicleType.find({
        is_bundle: {
          $ne: true
        }
      });

      for (const vehicle of data) {

        const activePrice = await this.model.vehicle.findOne({
          vehicle_id: vehicle._id,
          is_active: true,
        });

        if (!activePrice) continue; // Skip if no active price
        const vehicle_name = await this.commonService.localization(
          user?.preferred_language,
          vehicle?.vehicle_type,
        );

        const vehicle_type = {
          _id: vehicle?._id,
          vehicle_type: vehicle_name?.[user?.preferred_language] || vehicle?.vehicle_type,
          image: vehicle?.image,
          comfort_options: activePrice?.comfort_options,
          is_bundle: vehicle?.is_bundle,
          __v: 0
        };

        localizedVehicleTypes.push(vehicle_type);

      }

      return { data: localizedVehicleTypes };

    } catch (error) {
      throw error;
    }
  }

  async getFleetVehiclesByStatus(status: string, query) {

    try {
      let options = await this.commonService.set_options(query.page, query.limit);
      let data_to_aggregate: any;

      const matchQuery = {}; // Add any additional filters from query if needed

      if (status === 'request') {
        data_to_aggregate = [
          await this.vehicleAggregation.requestedVehicleMatch(matchQuery),
          await this.vehicleAggregation.lookupVehicle(),
          await this.vehicleAggregation.lookupFleet(),
          await this.vehicleAggregation.unwind_data(),
          await this.vehicleAggregation.unwind_fleet(),
          await this.vehicleAggregation.face_set(options),
        ];
      } else if (status === 'active') {
        data_to_aggregate = [
          await this.vehicleAggregation.activeVehicleMatch(matchQuery),
          await this.vehicleAggregation.lookupVehicle(),
          await this.vehicleAggregation.lookupFleet(),
          await this.vehicleAggregation.unwind_data(),
          await this.vehicleAggregation.unwind_fleet(),
          await this.vehicleAggregation.face_set(options),
        ];
      } else if (status === 'inactive') {
        data_to_aggregate = [
          await this.vehicleAggregation.inactiveVehicleMatch(matchQuery),
          await this.vehicleAggregation.lookupVehicle(),
          await this.vehicleAggregation.lookupFleet(),
          await this.vehicleAggregation.unwind_data(),
          await this.vehicleAggregation.unwind_fleet(),
          await this.vehicleAggregation.face_set(options),
        ];
      } else if (status === 'rejected') {
        data_to_aggregate = [
          await this.vehicleAggregation.rejectedVehicleMatch(matchQuery),
          await this.vehicleAggregation.lookupVehicle(),
          await this.vehicleAggregation.lookupFleet(),
          await this.vehicleAggregation.unwind_data(),
          await this.vehicleAggregation.unwind_fleet(),
          await this.vehicleAggregation.face_set(options),
        ];
      }

      const request_fleet = await this.model.vehicle_detail.countDocuments({
        status: 'requested',
        fleet_id: {
          $ne: null
        },
        driver_id: null
      });

      const active_fleet = await this.model.vehicle_detail.countDocuments({
        status: 'active',
        fleet_id: {
          $ne: null
        },
        driver_id: null
      });
      const in_active_fleet = await this.model.vehicle_detail.countDocuments({
        status: 'deactive',
        fleet_id: {
          $ne: null
        },
        driver_id: null
      });
      const rejected_fleet = await this.model.vehicle_detail.countDocuments({
        status: 'rejected',
        fleet_id: {
          $ne: null
        },
        driver_id: null
      });

      const data: any = await this.model.vehicle_detail.aggregate(data_to_aggregate);

      const total = data[0]?.count[0]?.count || 0;
      const page = parseInt(String(query.page)) || 1;
      const limit = parseInt(String(query.limit)) || 10;

      const meta = {
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        total
      };

      return {
        message: "Fleet vehicles fetched successfully.",
        data: data[0]?.data,
        meta,
        rejected_fleet,
        request_fleet,
        active_fleet,
        in_active_fleet
      }

    } catch (error) {
      throw error;
    }
  }

  async getAllFleetVehicles(fleetId: string, query) {

    try {
      let options = await this.commonService.set_options(query.page, query.limit);
      let data_to_aggregate: any;

      const matchQuery = { fleet_id: new Types.ObjectId(fleetId) };

      data_to_aggregate = [
        await this.vehicleAggregation.fleetVehicleMatch(matchQuery),
        await this.vehicleAggregation.lookupVehicle(),
        await this.vehicleAggregation.unwind_data(),
        await this.vehicleAggregation.face_set(options),
      ];

      const data: any = await this.model.vehicle_detail.aggregate(data_to_aggregate);

      const total = data[0]?.count[0]?.count || 0;
      const page = parseInt(String(query.page)) || 1;
      const limit = parseInt(String(query.limit)) || 10;

      const meta = {
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        total
      };

      return {
        message: "Fleet vehicles fetched successfully.",
        data: data[0]?.data,
        meta,
      }

    } catch (error) {
      throw error;
    }
  }

  priceCalculateAccordingtoBaseFee(body: any) {
    try {

      const baseFee = body.base_fare;

      const base_fee_two_km = baseFee * 0.8;
      const base_fee_three_km = baseFee * 0.7;
      const base_fee_five_km = baseFee * 0.6;
      const base_fee_eight_km = baseFee * 0.5;
      const base_fee_twelve_km = baseFee * 0.44;
      const base_fee_upto_twelve_km = baseFee * 0.34;

      return {
        base_fee_two_km,
        base_fee_three_km,
        base_fee_five_km,
        base_fee_eight_km,
        base_fee_twelve_km,
        base_fee_upto_twelve_km
      }


    } catch (error) {
      throw error;
    }
  }

  async getFleetVehicleDetail(id: string) {
    try {

      const data = await this.model.vehicle_detail.findOne({
        _id: id
      }).populate([
        {
          path: 'vehicle_id'
        },
        {
          path: 'fleet_id'
        }
      ]).lean();

      return {
        message: "Fleet vehicle details fetched successfully.",
        data: data
      }

    } catch (error) {
      throw error;
    }
  }

  async getFleetVehicles(id: string) {

    try {

      const data = await this.model.vehicle_detail.find({
        fleet_id: id
      }).populate([
        {
          path: 'vehicle_id'
        },
        {
          path: 'fleet_id'
        }
      ]).lean();

      return {
        message: "Fleet vehicles fetched successfully.",
        data: data
      }

    } catch (error) {
      throw error;
    }

  }

  async getParcelDetails(id: string) {
    try {
      const data = await this.model.vehicle.findOne({ vehicle_id: new Types.ObjectId(id) });
      return { data: data?.parcel_details || [], success: true };
    } catch (error) {
      throw error;
    }
  }

  async findVehicleTypeAdmin() {
    try {
      const data = await this.model.vehicleType.find();
      return { data: data };
    } catch (error) {
      throw error;
    }
  }

  async DocUpdateHistory(id, page, limit) {
    try {
      const driver_vehicle_history = await this.model.docsUpdateHistory
        .find({ vehicle_detail_id: id })
        .sort({ created_at: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate({
          path: 'vehicle_detail_id',
          populate: {
            path: 'vehicle_id',
          },
        });

      const driver_vehicle_history_count = await this.model.docsUpdateHistory
        .countDocuments({ vehicle_detail_id: id })
        .sort({ created_at: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate({
          path: 'vehicle_detail_id',
          populate: {
            path: 'vehicle_id',
          },
        });

      return {
        count: driver_vehicle_history_count,
        data: driver_vehicle_history,
      };
    } catch (error) {
      throw error;
    }
  }

  async updateVehicleStatus(updateFleetStatusDto) {

    try {

      const vehicle_detail = await this.model.vehicle_detail.findById(updateFleetStatusDto.id);

      if (!vehicle_detail) {
        throw new HttpException({
          error_code: "VEHICLE_DETAIL_NOT_FOUND",
          error_description: "Vehicle detail not found."
        }, HttpStatusCode.BadRequest);
      }

      let updatePayload: Record<string, any> = {};

      switch (updateFleetStatusDto.status) {

        case VehicleUpdateStatus.Approve: {

          updatePayload = {
            status: 'active',
            approved_at: moment().valueOf(),
            rejection_reason: null
          }

          await this.model.docsUpdateHistory.findOneAndUpdate(
            { vehicle_detail_id: vehicle_detail._id },
            { status: 'verified' },
            { sort: { _id: -1 } }
          );

          break;

        }

        case VehicleUpdateStatus.Reject: {

          updatePayload = {
            status: 'rejected',
            rejection_reason: updateFleetStatusDto.reason
          }

          await this.model.docsUpdateHistory.findOneAndUpdate(
            { vehicle_detail_id: vehicle_detail._id },
            { status: 'rejected' },
            { sort: { _id: -1 } }
          );

          break;

        }

        default: {

          throw new HttpException({
            error_code: "INVALID_STATUS",
            error_description: "Invalid action."
          }, HttpStatusCode.BadRequest);

        }

      }

      const updatedFleet = await this.model.vehicle_detail.findOneAndUpdate({ _id: vehicle_detail._id }, {
        $set: {
          ...updatePayload
        }
      },
        {
          new: true
        });

      return {
        message: "Fleet vehicle status updated successfully.",
        data: updatedFleet
      }


    } catch (error) {

    }

  }


  async findVehicleTypeRemainingAdmin() {
    try {
      const alreadyAddedVehiclePricings = await this.model.vehicle.find().select("vehicle_id");
      const vehicleIds = alreadyAddedVehiclePricings.map((vehicle) => vehicle.vehicle_id);
      const data = await this.model.vehicleType.find({ _id: { $nin: vehicleIds } });
      return { data: data };
    } catch (error) {
      throw error;
    }
  }
  async add(dto: AddVehicleDto) {
    const created = new this.model.vehicleType(dto);
    return created.save();
  }

  async create(createVehicleDto: addVehicleDto) {
    try {

      const vehicleTypeAlreadyExist = await this.model.vehicleType.findOne({ vehicle_type: createVehicleDto.vehicle_type?.trim() });

      if (vehicleTypeAlreadyExist) {
        const same_vehicle_already_active = await this.model.vehicle.findOne({
          vehicle_id: vehicleTypeAlreadyExist._id
        });
        if (same_vehicle_already_active) {
          throw new HttpException(
            {
              error_code: 'Vehicle already exist.',
              error_description: 'Vehicle already exist.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      const vehicle = await this.model.vehicleType.create({ image: createVehicleDto.vehicle_image, vehicle_type: createVehicleDto.vehicle_type?.trim(), map_icon: createVehicleDto.map_icon, ac_availability: createVehicleDto.ac_availability, alternate_vehicle_types: createVehicleDto.alternate_vehicle_types || [] });
      const vehicleId = String(vehicle._id);

      const createdVehicle = await this.model.vehicle.create({
        ...createVehicleDto,
        ac_extra_per_km: createVehicleDto?.ac_availability === AcAvailability.NonAC ? 0 : createVehicleDto.ac_extra_per_km,
        vehicle_id: vehicleId
      });

      if (createVehicleDto.service_area && Array.isArray(createVehicleDto.service_area)) {
        for (const service_area of createVehicleDto.service_area) {

          await this.model.serviceAreaPricing.findOneAndUpdate({
            vehicle_id: vehicleId,
            service_area_id: service_area.service_area_id
          }, {
            $set: {
              commission_percentage: service_area.commission_percentage,
              app_commission_value: service_area.app_commission_value,
              app_commission_unit: service_area.app_commission_unit,
              distance_price: service_area.distance_price,
              base_fare: service_area.base_fare,
              surcharge_price: service_area.surcharge_price,
              gst_percentage: service_area.gst_percentage,
              stop_charges: service_area.stop_charges,
              city_fees: service_area.city_fees,
              insurance_fees: service_area.insurance_fees,
              airport_drop_charges: service_area.airport_drop_charges,
              airport_pickup_charges: service_area.airport_pickup_charges,
              base_km: service_area.base_km,
              base_fee_two_km: service_area.base_fee_two_km,
              base_fee_three_km: service_area.base_fee_three_km,
              base_fee_five_km: service_area.base_fee_five_km,
              base_fee_eight_km: service_area.base_fee_eight_km,
              base_fee_twelve_km: service_area.base_fee_twelve_km,
              base_fee_upto_twelve_km: service_area.base_fee_upto_twelve_km
            },
            $setOnInsert: {
              vehicle_id: vehicleId,
              service_area_id: service_area.service_area_id
            }
          }, {
            upsert: true
          });

        }
      }

      return {
        message: 'Vehicles added successfully',
        data: createdVehicle
      };
    } catch (error) {
      throw error;
    }
  }

  async findAll(body) {
    try {
      let options = await this.commonService.set_options(body.page, body.limit);
      let data_to_aggregate: any = [
        await this.vehicleAggregation.match(),
        await this.vehicleAggregation.VehicleTypeLookup(),
        await this.vehicleAggregation.unwind_data(),
        await this.vehicleAggregation.fillter_data(body.search),
        await this.vehicleAggregation.face_set(options),
      ];
      const data: any = await this.model.vehicle.aggregate(data_to_aggregate);
      return { count: data[0]?.count[0]?.count, data: data[0]?.data };
    } catch (error) {
      throw error;
    }
  }

  async findOne(id: string) {
    try {
      const data = await this.model.vehicle.aggregate([
        {
          $match: {
            _id: new Types.ObjectId(id)
          }
        },
        {
          $lookup: {
            from: "vehicle_types",
            localField: "vehicle_id",
            foreignField: "_id",
            as: "vehicle_type_data",
            pipeline: [
              {
                $lookup: {
                  from: "vehicle_types",
                  let: { bundleIds: "$bundle_vehicle_ids" },
                  pipeline: [
                    {
                      $match: {
                        $expr: {
                          $in: ["$_id", {
                            $map: {
                              input: { $ifNull: ["$$bundleIds", []] },
                              as: "bid",
                              in: { $toObjectId: "$$bid" }
                            }
                          }]
                        }
                      }
                    }
                  ],
                  as: "bundle_vehicle_ids"
                }
              }
            ]
          }
        },
        {
          $unwind: {
            path: "$vehicle_type_data",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $lookup: {
            from: "serviceareapricings",
            localField: "vehicle_id",
            foreignField: "vehicle_id",
            as: "service_area_pricing",
            pipeline: [
              {
                $lookup: {
                  from: "servicelocations",
                  localField: "service_area_id",
                  foreignField: "_id",
                  as: "serviceArea"
                }
              },
              {
                $unwind: {
                  path: "$serviceArea",
                  preserveNullAndEmptyArrays: true
                }
              }
            ]
          }
        }
      ]);
      if (data?.[0]) {
        return data?.[0];
      } else {
        throw new HttpException(
          { error_code: 'NOT_FOUND', error_description: 'Vehicle not found' },
          HttpStatus.BAD_REQUEST,
        );
      }
    } catch (error) {
      throw error
    }
  }

  async update(id: string, updateVehicleDto: addVehicleDto) {
    try {

      let vehicleId = updateVehicleDto.vehicle_id;

      const vehicleTypeAlreadyExist = await this.model.vehicleType.findOne({
        vehicle_type: updateVehicleDto.vehicle_type?.trim(),
        _id: {
          $ne: vehicleId
        }
      });

      if (vehicleTypeAlreadyExist) {
        const same_vehicle_already_active = await this.model.vehicle.findOne({
          vehicle_id: vehicleTypeAlreadyExist._id
        });
        if (same_vehicle_already_active) {
          throw new HttpException(
            {
              error_code: 'Another vehicle already exist with same name.',
              error_description: 'Another vehicle already exist with same name.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      const updatedVehicleType = await this.model.vehicleType.findOneAndUpdate({ _id: vehicleId }, { $set: { image: updateVehicleDto.vehicle_image, vehicle_type: updateVehicleDto.vehicle_type, map_icon: updateVehicleDto.map_icon, ac_availability: updateVehicleDto.ac_availability, alternate_vehicle_types: updateVehicleDto?.alternate_vehicle_types || [], bundle_vehicle_ids: updateVehicleDto?.bundle_vehicle_ids } });

      if (!updatedVehicleType) {
        throw new HttpException(
          {
            error_code: 'Vehicle type not found',
            error_description: 'Vehicle type not found',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const update_vehicle = await this.model.vehicle.findOneAndUpdate(
        { vehicle_id: id },
        {
          $set: {
            ...updateVehicleDto,
            ac_extra_per_km: updateVehicleDto?.ac_availability === AcAvailability.NonAC ? 0 : updateVehicleDto.ac_extra_per_km,
          }
        },
        { new: true }
      );

      if (!update_vehicle) {
        throw new HttpException(
          {
            code: "vehilcle_pricing_not_exist",
            description: "No active pricing added for vehicle. Please add a pricing first."
          },
          HttpStatus?.BAD_REQUEST
        )
      }

      const updatedServiceAreasIds = new Set();

      if (updateVehicleDto.service_area && Array.isArray(updateVehicleDto.service_area)) {

        for (const service_area of updateVehicleDto.service_area) {

          await this.model.serviceAreaPricing.findOneAndUpdate({
            vehicle_id: vehicleId,
            service_area_id: service_area.service_area_id
          }, {
            $set: {
              commission_percentage: service_area.commission_percentage,
              app_commission_value: service_area.app_commission_value,
              app_commission_unit: service_area.app_commission_unit,
              distance_price: service_area.distance_price,
              base_fare: service_area.base_fare,
              base_km: 1,
              base_fee_two_km: service_area.base_fee_two_km,
              base_fee_three_km: service_area.base_fee_three_km,
              base_fee_five_km: service_area.base_fee_five_km,
              base_fee_eight_km: service_area.base_fee_eight_km,
              base_fee_twelve_km: service_area.base_fee_twelve_km,
              base_fee_upto_twelve_km: service_area.base_fee_upto_twelve_km,
              surcharge_price: service_area.surcharge_price,
              gst_percentage: service_area.gst_percentage,
              stop_charges: service_area.stop_charges,
              city_fees: service_area.city_fees,
              insurance_fees: service_area.insurance_fees,
              airport_drop_charges: service_area.airport_drop_charges,
              airport_pickup_charges: service_area.airport_pickup_charges
            },
            $setOnInsert: {
              vehicle_id: vehicleId,
              service_area_id: service_area.service_area_id
            }
          }, {
            upsert: true
          });

          updatedServiceAreasIds.add(service_area.service_area_id);

        }

      }

      await this.model.serviceAreaPricing.deleteMany({
        vehicle_id: vehicleId,
        service_area_id: {
          $nin: Array.from(updatedServiceAreasIds)
        }
      });

      return {
        message: 'Vehicle update successfully',
        data: update_vehicle
      };
    } catch (error) {
      throw error;
    }
  }

  async findGroups() {
    try {
      return await this.model.vehicleType.distinct('vehicle_type_group', {
        vehicle_type_group: { $ne: null },
      });
    } catch (error) {
      throw error;
    }
  }

  async getAlternateVehicleTypeOptions(vehicleId: string) {
    try {

      const query: any = {};

      if (vehicleId) {
        query._id = { $ne: vehicleId };
      }

      const vehicle = await this.model.vehicleType.find(query);

      return {
        data: Array.isArray(vehicle) ? vehicle?.map((vehicle) => ({
          _id: vehicle?._id,
          vehicle_type: vehicle?.vehicle_type
        })) : []
      };

    } catch (error) {
      throw error;
    }
  }

  async add_bundle(dto: AddBundleDto) {
    try {
      const bundleTypeAlreadyExist = await this.model.vehicleType.findOne({ vehicle_type: dto.vehicle_type?.trim(), is_bundle: true });

      if (bundleTypeAlreadyExist) {
        throw new HttpException(
          {
            error_code: 'Bundle already exist.',
            error_description: 'Bundle already exist.',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const bundle = await this.model.vehicleType.create({
        vehicle_type: dto.vehicle_type,
        map_icon: dto.image,
        is_bundle: true,
        bundle_vehicle_ids: dto.bundle_vehicle_ids
      });

      const vehicleId = String(bundle._id);

      await this.model.vehicle.create({
        vehicle_id: vehicleId,
        commission_percentage: dto.commission_percentage,
        base_fare: dto.base_fare,
        distance_price: dto.distance_price,
        surcharge_price: dto.surcharge_price,
        stop_charges: dto.stop_charges,
        gst_percentage: dto.gst_percentage ? String(dto.gst_percentage) : "12",
        base_km: dto.base_km,
        ac_extra_per_km: dto.ac_extra_per_km || 0,
        is_active: false
      });

      if (dto.service_area && Array.isArray(dto.service_area)) {
        for (const service_area of dto.service_area) {

          await this.model.serviceAreaPricing.findOneAndUpdate({
            vehicle_id: vehicleId,
            service_area_id: service_area.service_area_id
          }, {
            $set: {
              commission_percentage: service_area.commission_percentage,
              app_commission_value: service_area.app_commission_value,
              app_commission_unit: service_area.app_commission_unit,
              distance_price: service_area.distance_price,
              base_fare: service_area.base_fare,
              surcharge_price: service_area.surcharge_price,
              gst_percentage: service_area.gst_percentage,
              stop_charges: service_area.stop_charges,
              city_fees: service_area.city_fees,
              insurance_fees: service_area.insurance_fees,
              airport_drop_charges: service_area.airport_drop_charges,
              airport_pickup_charges: service_area.airport_pickup_charges,
              base_km: service_area.base_km
            },
            $setOnInsert: {
              vehicle_id: vehicleId,
              service_area_id: service_area.service_area_id
            }
          }, {
            upsert: true
          });

        }
      }

      return {
        message: 'Bundle added successfully',
        data: bundle
      };
    } catch (error) {
      throw error;
    }
  }

  async update_bundle(id: string, dto: UpdateBundleDto) {
    try {
      const bundleId = id;

      // Check if bundle exists
      const bundle = await this.model.vehicleType.findOne({
        _id: bundleId,
        is_bundle: true
      });

      if (!bundle) {
        throw new HttpException(
          { error_code: 'BUNDLE_NOT_FOUND', error_description: 'Bundle not found' },
          HttpStatus.BAD_REQUEST,
        );
      }

      // If updating bundle name, check for duplicates
      if (dto.vehicle_type) {
        const bundleTypeAlreadyExist = await this.model.vehicleType.findOne({
          vehicle_type: dto.vehicle_type?.trim(),
          is_bundle: true,
          _id: { $ne: bundleId }
        });

        if (bundleTypeAlreadyExist) {
          const same_bundle_already_active = await this.model.vehicle.findOne({
            vehicle_id: bundleTypeAlreadyExist._id
          });
          if (same_bundle_already_active) {
            throw new HttpException(
              {
                error_code: 'Another bundle already exist with same name.',
                error_description: 'Another bundle already exist with same name.',
              },
              HttpStatus.BAD_REQUEST,
            );
          }
        }
      }

      // Update bundle vehicle type (schema)
      const updateBundle: any = {};
      if (dto.vehicle_type) updateBundle.vehicle_type = dto.vehicle_type;
      if (dto.image) updateBundle.image = dto.image;
      if (dto.bundle_vehicle_ids) {
        updateBundle.bundle_vehicle_ids = dto.bundle_vehicle_ids.map(
          id => new mongoose.Types.ObjectId(id)
        );
      }

      const updated = await this.model.vehicleType.findOneAndUpdate(
        { _id: bundleId, is_bundle: true },
        { $set: updateBundle },
        { new: true }
      );

      if (!updated) {
        throw new HttpException(
          { error_code: 'BUNDLE_NOT_FOUND', error_description: 'Bundle not found' },
          HttpStatus.BAD_REQUEST,
        );
      }

      // Update or create bundle pricing entry
      if (dto.commission_percentage !== undefined ||
        dto.base_fare !== undefined ||
        dto.distance_price !== undefined ||
        dto.surcharge_price !== undefined ||
        dto.stop_charges !== undefined ||
        dto.gst_percentage !== undefined ||
        dto.base_km !== undefined ||
        dto.ac_extra_per_km !== undefined) {

        // Check if pricing entry exists for this bundle
        let bundlePricing = await this.model.vehicle.findOne({
          vehicle_id: bundleId
        });

        const updatePricingData: any = {};
        if (dto.commission_percentage !== undefined) updatePricingData.commission_percentage = dto.commission_percentage;
        if (dto.base_fare !== undefined) updatePricingData.base_fare = dto.base_fare;
        if (dto.distance_price !== undefined) updatePricingData.distance_price = dto.distance_price;
        if (dto.surcharge_price !== undefined) updatePricingData.surcharge_price = dto.surcharge_price;
        if (dto.stop_charges !== undefined) updatePricingData.stop_charges = dto.stop_charges;
        if (dto.gst_percentage !== undefined) updatePricingData.gst_percentage = dto.gst_percentage;
        if (dto.base_km !== undefined) updatePricingData.base_km = dto.base_km;
        if (dto.ac_extra_per_km !== undefined) updatePricingData.ac_extra_per_km = dto.ac_extra_per_km;

        if (bundlePricing) {
          // Update existing pricing
          await this.model.vehicle.findOneAndUpdate(
            { vehicle_id: bundleId },
            { $set: updatePricingData },
            { new: true }
          );
        } else {
          // Create new pricing entry
          const newBundlePricing = new this.model.vehicle({
            vehicle_id: bundleId,
            commission_percentage: dto.commission_percentage,
            base_fare: dto.base_fare,
            distance_price: dto.distance_price,
            surcharge_price: dto.surcharge_price,
            stop_charges: dto.stop_charges,
            gst_percentage: dto.gst_percentage || '12',
            base_km: dto.base_km,
            ac_extra_per_km: dto.ac_extra_per_km,
            is_active: true
          });
          await newBundlePricing.save();
        }
      }

      return {
        message: 'Bundle updated successfully',
        data: updated
      };
    } catch (error) {
      throw error;
    }
  }

  async updateSequence(data: UpdateVehicleSequenceDto[]) {
    try {
      const operations = data.map((item) => ({
        updateOne: {
          filter: { _id: new Types.ObjectId(item.vehicle_id) },
          update: { $set: { sequence: item.sequence } }
        }
      }));

      await this.model.vehicle.bulkWrite(operations);

      return {
        message: 'Vehicle sequence updated successfully'
      };
    } catch (error) {
      throw error;
    }
  }

  async editGroupType(body: any) {
    try {

      console.log("body:::::::", body);
      const updatedType = await this.model.vehicleType.findOneAndUpdate(
        { _id: body.vehicle_id },
        { $set: { vehicle_type_group: body.vehicle_type_group } },
        { new: true }
      );

      if (!updatedType) {
        throw new HttpException(
          {
            error_code: 'Vehicle type not found',
            error_description: 'Vehicle type not found',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      return {
        message: 'Vehicle group updated successfully',
        data: updatedType
      };

    } catch (error) {
      throw error;
    }
  }

  async remove(id: string) {
    try {
      const delete_vehicle = await this.model.vehicle.deleteOne({ _id: id });
      return { message: 'Vehicle delete successfully' };
    } catch (error) {
      throw error;
    }
  }

  async find_by_vehicle_name(name: string) {
    try {
      const data = await this.model.vehicle.findOne({ vehicle_name: name });
      return data;
    } catch (error) {
      throw error;
    }
  }

  async bootstrap_for_created_vehicle_type() {
    let fetch_data: any = await this.model.vehicleType.find();

    if (fetch_data.length <= 0) {
      let saveData = [
        { vehicle_type: 'Bike', image: '' },
        { vehicle_type: 'Hatchback', image: '' },
        { vehicle_type: 'Sedan', image: '' },
      ];

      let data = await this.model.vehicleType.create(saveData);
    }
  }

  async deactivate(id, status) {
    try {
      let query = {};
      if (status === 'active') {
        query = { is_active: true };
      } else if (status === 'deactive') {
        query = { is_active: false };
      }
      const update = await this.model.vehicle.updateOne({ _id: id }, query);
      return { message: 'status update successfully' };
    } catch (error) {
      throw error;
    }
  }
}
