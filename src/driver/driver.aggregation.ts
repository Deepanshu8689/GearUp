import * as mongoose from 'mongoose';
export class DriverAggregation {
  async match(id: string) {
    try {
      return {
        $match: { _id: new mongoose.Types.ObjectId(id) }

      };
    } catch (error) {
      throw error;
    }
  }

  async DriverVehicleDetailLookup() {
    try {
      return {
        $lookup: {
          from: 'vehicle_details', // Replace with your actual vehicle details collection
          let: { driver_id: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$$driver_id', '$driver_id'] }
                    // { $eq: ['$status', 'active'] }, 
                  ],
                },
              },
            },


            {
              $project: {
                vehicle_id: 1,
                name: 1,
                model: 1,
                status: 1,
                number: 1,
                color: 1,
                child_seat_availabilty: 1,
                wheel_chair_availabilty: 1,

              }
            }
          ],
          as: 'vehicleDetails',
        },
      };
    } catch (error) {
      console.error(error);
    }
  }



  async DriverBankLookup() {
    try {
      return {
        $lookup: {
          from: 'banks', // Replace with your actual vehicle details collection
          let: { driver_id: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$$driver_id', '$driver_id'] }
                    // { $eq: ['$status', 'active'] }, 
                  ],
                },
              },
            }
          ],
          as: 'bankAccount',
        },
      };
    } catch (error) { }
  }




  async DriverDocumentDetailLookup() {
    try {
      return {
        $lookup: {
          from: 'documentsdetails', // Replace with your actual vehicle details collection
          let: { driver_id: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$$driver_id', '$driver_id'] },
                    { $eq: ['$status', 'active'] },
                  ],
                },
              },
            },
            {
              $project: {
                licence_front_image: 1,
                licence_back_image: 1,
                licence_expiry_date: 1
              }
            }
          ],
          as: 'documentsDetails',
        },
      };
    } catch (error) {
      // Handle error
    }
  }


  async unwind_vehicle_detail() {
    try {
      return {
        $unwind: '$vehicleDetails',
        // preserveNullAndEmptyArrays: true

      };
    } catch (error) {
      throw error;
    }
  }

  async unwind_document_detail() {
    try {
      return {
        $unwind: '$documentsDetails',
        // preserveNullAndEmptyArrays: true
      };
    } catch (error) {
      throw error;
    }
  }



  async _drivermatch(match: any = {}) {
    try {
      return {
        $match: { is_active: true, is_approved: true, is_deleted: false, is_block: false, ...match },
      };
    } catch (error) {
      console.log("error", error);

    }
  }

  async InActiveDriverMatch(match: any = {}) {
    try {
      return {
        $match: { is_active: false, is_approved: { $in: [false, null] }, is_deleted: false, is_block: false, ...match },
      };
    } catch (error) {
      console.log("error", error);

    }
  }

  async Blockdrivermatch(match: any = {}) {
    try {
      return {
        $match: { is_block: true, ...match },
      };
    } catch (error) {
      console.log("error", error);

    }
  }

  async Deleteddrivermatch(match: any = {}) {
    try {
      return {
        $match: { is_deleted: true, ...match },
      };
    } catch (error) {
      console.log("error", error);

    }
  }

  async booking_count_lookup() {
    return {
      $lookup: {
        from: 'bookings',
        let: { driverId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$driver_id', '$$driverId'] },
                  { $eq: ['$booking_status', 'completed'] }
                ]
              }
            }
          }
        ],
        as: 'bookings'
      }
    };
  }

  async vehicle_details_lookup() {
    return {
      $lookup: {
        from: 'vehicle_details',
        let: { driverId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$driver_id', '$$driverId'] },
                  { $eq: ['$status', 'active'] }
                ]
              }
            }
          }
        ],
        as: 'vehicleDetails'
      }
    };
  }

  async AddField() {
    return {
      $addFields: {
        bookingCount: { $size: '$bookings' }
      }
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
                        input: '$name',
                        regex: search,
                        options: 'i',
                      },
                    },
                    {
                      $regexMatch: {
                        input: '$phone',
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
                _id: -1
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


  async face_set_for_update(option) {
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
                updated_at: -1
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

  FleetLookup() {
    return {
      $lookup: {
        from: 'fleets',
        localField: 'fleet_id',
        foreignField: '_id',
        as: 'fleet'
      }
    };
  }

  unwindFleet() {
    return {
      $unwind: {
        path: '$fleet',
        preserveNullAndEmptyArrays: true
      }
    };
  }



  async projectFields() {
    return {
      $project: {
        _id: 1,
        name: 1,
        email: 1,
        image: 1,
        country_code: 1,
        phone: 1,
        is_active: 1,
        is_block: 1,
        is_deleted: 1,
        is_approved: 1,
        bookingCount: 1,
        created_at: 1,
        license_number: 1,
        aadhaar_number: 1,
        pan_number: 1,
        vehicle_type_id: 1,
        vehicle_number: 1,
        fleet: {
          _id: 1,
          name: 1
        }
      }
    }
  }

  async driverRequestprojectFields() {
    return {
      $project: {
        _id: 1,
        name: 1,
        email: 1,
        image: 1,
        country_code: 1,
        phone: 1,
        created_at: 1,
        documents: 1
      }
    };
  }

  async UpdateDocsRequestprojectFields() {
    return {
      $project: {
        _id: 1,
        name: 1,
        email: 1,
        image: 1,
        country_code: 1,
        phone: 1,
        updated_at: 1,
        created_at: 1

      }
    };
  }


  async driverprojectFields() {
    return [
      // Stage 1: Unwind the documents array
      {
        $unwind: {
          path: "$documents",
          preserveNullAndEmptyArrays: true
        }
      },

      // Stage 2: Lookup the document type name
      {
        $lookup: {
          from: "documenttypes", // Name of the DocumentTypes collection
          localField: "documents.type_id",
          foreignField: "_id",
          as: "documentTypeInfo"
        }
      },

      // Stage 3: Replace document info with enriched document
      {
        $addFields: {
          "documents.name": {
            $arrayElemAt: ["$documentTypeInfo.name", 0]
          }
        }
      },

      // Stage 2: Lookup the document type name
      {
        $lookup: {
          from: "fleets", // Name of the DocumentTypes collection
          localField: "fleet_id",
          foreignField: "_id",
          as: "fleet"
        }
      },

      // Stage 3: Replace document info with enriched document
      {
        $unwind: {
          path: "$fleet",
          preserveNullAndEmptyArrays: true
        }
      },

      // Stage 4: Group back by driver _id
      {
        $group: {
          _id: "$_id",
          name: { $first: "$name" },
          email: { $first: "$email" },
          image: { $first: "$image" },
          phone: { $first: "$phone" },
          country_code: { $first: "$country_code" },
          is_active: { $first: "$is_active" },
          is_block: { $first: "$is_block" },
          is_deleted: { $first: "$is_deleted" },
          is_approved: { $first: "$is_approved" },
          approved_on: { $first: "$approved_on" },
          created_at: { $first: "$created_at" },
          licence_front_image: { $first: "$licence_front_image" },
          licence_back_image: { $first: "$licence_back_image" },
          licence_expiry_date: { $first: "$licence_expiry_date" },
          aadhaar_front_image: { $first: "$aadhaar_front_image" },
          aadhaar_back_image: { $first: "$aadhaar_back_image" },
          pan_front_image: { $first: "$pan_front_image" },
          pan_back_image: { $first: "$pan_back_image" },
          total_payout: { $first: "$total_payout" },
          upcoming_payout: { $first: "$upcoming_payout" },
          bookingCount: { $first: "$bookingCount" },
          walletbalance: { $first: "$walletbalance" },
          vehicleDetails: { $first: "$vehicleDetails" },
          bankAccount: { $first: "$bankAccount" },
          block_reason: { $first: "$block_reason" },
          reject_reason: { $first: "$reject_reason" },
          license_number: { $first: "$license_number" },
          aadhaar_number: { $first: "$aadhaar_number" },
          pan_number: { $first: "$pan_number" },
          driver_service_type: { $first: "$driver_service_type" },
          fleet: { $first: "$fleet" },
          documents: {
            $push: {
              type_id: "$documents.type_id",
              front_image_id: "$documents.front_image_id",
              back_image_id: "$documents.back_image_id",
              expire_date: "$documents.expire_date",
              is_expired: "$documents.is_expired",
              name: "$documents.name",
              _id: "$documents._id"
            }
          },
          gender: { $first: "$gender" },
          service_prefrence: { $first: "$service_prefrence" },
        }
      }
    ];

  }


  async total_payout_lookup() {
    return {
      $lookup: {
        from: 'payments',
        let: { driverId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$driver_id', '$$driverId'] },
                  { $eq: ['$payout_to_driver', 'completed'] },
                  { $eq: ['$status', 'completed'] } // Condition for payout key is completed
                ]
              }
            }
          },
        ],
        as: 'payments'
      }
    };
  }


  async total_payout_AddField() {
    return {
      $addFields: {
        total_payout: { $sum: '$payments.amount' }
      }
    }
  }

  async upcoming_payout_lookup() {
    return {
      $lookup: {
        from: 'payments',
        let: { driverId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$driver_id', '$$driverId'] },
                  { $eq: ['$payout_to_driver', 'pending'] },
                  { $eq: ['$status', 'completed'] }
                ]
              }
            }
          }
        ],
        as: 'Upcoming_payments'
      }
    };
  }


  async upcoming_payout_AddField() {
    return {
      $addFields: {
        upcoming_payout: { $sum: '$Upcoming_payments.amount' }
      }
    }
  }


  async driver_vehicle_detail_match(id) {
    try {
      return {
        $match: { _id: new mongoose.Types.ObjectId(id) }
      }
    } catch (error) {

    }
  }

  //  async vehicle_document_lookup()
  //  {
  //   try {
  //     return{
  //       $lookup: {
  //         from: 'documentsdetails',
  //         localField: '_id',
  //         foreignField: 'vehicle_detail_id',
  //         as: 'DocumentsDetails'
  //       },

  //       }
  //     }
  //    catch (error) {

  //   }
  //  }

  async vehicle_document_lookup() {
    try {
      return {
        $lookup: {
          from: 'documentsdetails', // Replace with your actual vehicle details collection
          let: { vehicle_detail_id: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$$vehicle_detail_id', '$vehicle_detail_id'] }
                    // { $eq: ['$status', 'active'] }, 
                  ],
                },
              },
            },
            {
              $project: {
                vehicle_insurance_image: 1,
                vehicle_registration_image: 1,
                insurance_expiry_date: 1,
                registration_expiry_date: 1,
              }
            }
          ],
          as: 'vehicleDetails',
        },
      };
    } catch (error) { }
  }

  async getDriverVehicleDetailAggregation(id) {
    return [
      {
        $match: { _id: new mongoose.Types.ObjectId(id) }
      },
      {
        $lookup: {
          from: 'documentsdetails', // Replace with your actual document detail collection name
          localField: '_id',       // Field from vehicle_detail
          foreignField: 'vehicle_detail_id', // Field from document_detail
          as: 'documentDetails'
        }
      }
    ];
  }

  async _driverRequestmatch() {
    try {
      return {
        $match: {
          is_approved: null, approved_on: null, set_up_profile: true, set_up_vehicle: true, set_up_documents: true, is_doc_update: false
        },
      };
    } catch (error) {
      console.log("error", error);

    }
  }

  async _driverRequestRejectmatch() {
    try {
      return {
        $match: { is_active: true, is_approved: false, set_up_profile: true, set_up_vehicle: true, set_up_documents: true },
      };
    } catch (error) {
      console.log("error", error);

    }
  }

  async _UpdatedDocsRequestmatch() {
    try {
      return {
        // $match: { is_approved: null, approved_on: { $ne: null }},
        $match: { is_approved: null, is_doc_update: true },
      };
    } catch (error) {
      console.log("error", error);

    }
  }


  // timeAndKMs() {
  //   return {

  //     $match: {
  //       driver_id: new mongoose.Types.ObjectId(driverId),
  //       created_at: { $gte: weekStart, $lte: weekEnd }
  //     },
  //     $project: {
  //       ride_id: 1,
  //       phase: 1,
  //       distance: 1,
  //       start_time: 1,
  //       end_time: 1,
  //       duration_ms: {
  //         $cond: [
  //           { $and: ["$start_time", "$end_time"] },
  //           { $subtract: ["$end_time", "$start_time"] },
  //           0
  //         ]
  //       },
  //       day: { $dayOfWeek: { $toDate: "$created_at" } }
  //       // Sunday = 1, Monday = 2 ... Saturday = 7
  //     },
  //     $group: {
  //       _id: null,

  //       total_kms: {
  //         $sum: {
  //           $cond: [
  //             { $eq: ["$phase", "on_ride"] },
  //             "$distance",
  //             0
  //           ]
  //         }
  //       },

  //       total_online_ms: {
  //         $sum: "$duration_ms"
  //       },

  //       rides: {
  //         $addToSet: {
  //           $cond: [
  //             { $eq: ["$phase", "on_ride"] },
  //             "$ride_id",
  //             null
  //           ]
  //         }
  //       },

  //       daily_kms: {
  //         $push: {
  //           day: "$day",
  //           kms: {
  //             $cond: [
  //               { $eq: ["$phase", "on_ride"] },
  //               "$distance",
  //               0
  //             ]
  //           }
  //         }
  //       }
  //     },
  //     $project: {
  //       _id: 0,
  //       total_kms: 1,
  //       total_online_min: {
  //         $divide: ["$total_online_ms", 60000]
  //       },
  //       rides: {
  //         $size: {
  //           $filter: {
  //             input: "$rides",
  //             as: "r",
  //             cond: { $ne: ["$$r", null] }
  //           }
  //         }
  //       },
  //       daily_kms: 1
  //     }
  //   }
  // }


  async VehicleAssignmentLookup() {
    return {
      $lookup: {
        from: 'vehicleassignments',
        let: { driverId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$driver_id', '$$driverId'] },
                  { $eq: ['$isActive', true] },
                  { $eq: ['$isDeleted', false] }
                ]
              }
            }
          },
          {
            $lookup: {
              from: 'vehicle_details',
              localField: 'vehicle_detail_id',
              foreignField: '_id',
              as: 'vehicleDetail'
            }
          },
          {
            $unwind: {
              path: '$vehicleDetail',
              preserveNullAndEmptyArrays: true
            }
          }
        ],
        as: 'vehicleAssignment'
      }
    };
  }

  async unwindVehicleAssignment() {
    return {
      $unwind: {
        path: '$vehicleAssignment',
        preserveNullAndEmptyArrays: true
      }
    };
  }

  async addVehicleNumberField() {
    return {
      $addFields: {
        vehicle_number: '$vehicleAssignment.vehicleDetail.number'
      }
    };
  }
}
