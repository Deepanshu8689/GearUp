import * as mongoose from 'mongoose';
export class VehicleAggreagation {
  async match() {
    try {
      return {
        $match: {},
      };
    } catch (error) { }
  }

  async VehicleTypeLookup() {
    try {
      return {
        $lookup: {
          from: 'vehicle_types', // Replace with your actual vehicle details collection
          let: { vehicle_id: '$vehicle_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [{ $eq: ['$$vehicle_id', '$_id'] }],
                },
              },
            },
            {
              $lookup: {
                from: 'vehicle_types',
                let: { bundleIds: '$bundle_vehicle_ids' },
                pipeline: [
                  {
                    $match: {
                      $expr: {
                        $in: ['$_id', {
                          $map: {
                            input: { $ifNull: ['$$bundleIds', []] },
                            as: 'bid',
                            in: { $toObjectId: '$$bid' }
                          }
                        }]
                      }
                    }
                  }
                ],
                as: 'bundle_vehicle_ids',
              },
            },
          ],
          as: 'vehicle_id',
        },
      };
    } catch (error) { }
  }

  async unwind_data() {
    try {
      return {
        $unwind: {
          path: '$vehicle_id',
          preserveNullAndEmptyArrays: true
        }
      }
    } catch (error) {
      throw error
    }
  }
  async fillter_data(search: any) {
    try {
      console.log(search);

      return {
        $redact: {
          $cond: {
            if: {
              $and: [
                {
                  $or: [
                    { $eq: [search, undefined] },
                    {
                      $regexMatch: {
                        input: '$vehicle_id.vehicle_type',
                        regex: search,
                        options: 'i',
                      },
                    },
                  ],
                },
              ],
            },
            then: '$$KEEP',
            else: '$$PRUNE',
          },
        },
      };
    } catch (error) { }
  }

  async face_set(option) {
    try {
      return {
        $facet: {
          count: [
            {
              $count: "count"
            },
          ],
          data: [
            {
              $sort: {
                sequence: 1,
                _id: -1 as 1 | -1
              }
            },
            {
              $skip: option.skip
            },
            {
              $limit: option.limit
            }
          ]
        }
      }
    } catch (error) {

    }
  }

  async requestedVehicleMatch(match: any = {}) {
    try {
      return {
        $match: {
          status: 'requested',
          fleet_id: { $ne: null },
          driver_id: null,
          ...match
        },
      };
    } catch (error) {
      console.log("error", error);
    }
  }

  async activeVehicleMatch(match: any = {}) {
    try {
      return {
        $match: {
          status: 'active',
          fleet_id: { $ne: null },
          driver_id: null,
          ...match
        },
      };
    } catch (error) {
      console.log("error", error);
    }
  }

  async fleetVehicleMatch(match: any = {}) {
    try {
      return {
        $match: {
          ...match
        },
      };
    } catch (error) {
      console.log("error", error);
    }
  }

  async inactiveVehicleMatch(match: any = {}) {
    try {
      return {
        $match: {
          status: 'deactive',
          fleet_id: { $ne: null },
          driver_id: null,
          ...match
        },
      };
    } catch (error) {
      console.log("error", error);
    }
  }

  async rejectedVehicleMatch(match: any = {}) {
    try {
      return {
        $match: {
          status: 'rejected',
          fleet_id: { $ne: null },
          driver_id: null,
          ...match
        },
      };
    } catch (error) {
      console.log("error", error);
    }
  }

  async lookupVehicle() {
    return {
      $lookup: {
        from: 'vehicle_types',
        localField: 'vehicle_id',
        foreignField: '_id',
        as: 'vehicle_id',
      },
    };
  }

  async lookupFleet() {
    return {
      $lookup: {
        from: 'fleets',
        localField: 'fleet_id',
        foreignField: '_id',
        as: 'fleet_id',
      },
    };
  }

  async unwind_fleet() {
    try {
      return {
        $unwind: {
          path: '$fleet_id',
          preserveNullAndEmptyArrays: true
        }
      }
    } catch (error) {
      throw error
    }
  }
}

