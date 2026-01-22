import { UsersType } from "src/auth/role/user.role";
import { FleetStatus } from "./schema/fleet.schema";

export class FleetAggregation {

    async _fleetmatch(match: any = {}) {
        try {
            return {
                $match: { status: FleetStatus.APPROVED, ...match },
            };
        } catch (error) {
            console.log("error", error);

        }
    }

    async requestedFleetMatch(match: any = {}) {
        try {
            return {
                $match: { status: FleetStatus.REQUESTED, is_email_verify: true, is_phone_verify: true, ...match },
            };
        } catch (error) {
            console.log("error", error);

        }
    }

    async InActivefleetMatch(match: any = {}) {
        try {
            return {
                $match: { status: FleetStatus.REJECTED, ...match },
            };
        } catch (error) {
            console.log("error", error);

        }
    }

    async Blockfleetmatch(match: any = {}) {
        try {
            return {
                $match: { status: FleetStatus.BLOCK, ...match },
            };
        } catch (error) {
            console.log("error", error);

        }
    }

    async Deletedfleetmatch(match: any = {}) {
        try {
            return {
                $match: { status: FleetStatus.DELETED, ...match },
            };
        } catch (error) {
            console.log("error", error);

        }
    }

    async booking_count_lookup() {
        return {
            $lookup: {
                from: 'bookings',
                let: { fleetId: '$_id' },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ['$fleet_id', '$$fleetId'] },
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

    async face_set_booking() {
        try {
            return {
                $facet: {

                    total_earning: [

                        {
                            $group: {
                                _id: null,
                                total_earning: { $sum: "$commision_amount" }
                            }
                        }
                    ],

                }
            }
        } catch (error) {

        }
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
                is_approve: 1,
                bookingCount: 1,
                created_at: 1,
                drivers_limit: 1
            }
        };
    }


    async bookingoverallmatchQuery() {
        try {
            return {
                booking_status: { $ne: null }
            }
        } catch (error) {
            throw error
        }

    }
    async bookingTodaymatchQuery() {
        try {
            const today = new Date();
            const startOfToday = new Date(today.setHours(0, 0, 0, 0))
            const startOfTodayMiliSecond = startOfToday.getTime();
            return {
                booking_status: { $ne: null },
                created_at: { $gte: startOfTodayMiliSecond }
            }
        } catch (error) {
            throw error
        }

    }


    async bookingWeekmatchQuery() {
        try {
            const today = new Date();
            const startOfWeek = new Date(today.setDate(today.getDate() - today.getDay()));
            startOfWeek.setHours(0, 0, 0, 0);
            const startOfWeekMillis = startOfWeek.getTime();

            return {
                booking_status: { $ne: null },
                created_at: { $gte: startOfWeekMillis }
            }
        } catch (error) {
            throw error
        }

    }


    async bookingMonthmatchQuery() {
        try {
            const today = new Date();
            const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
            startOfMonth.setHours(0, 0, 0, 0);
            const startOfMonthMillis = startOfMonth.getTime();
            return {
                booking_status: { $ne: null },
                created_at: { $gte: startOfMonthMillis }
            }
        } catch (error) {
            throw error
        }

    }

    async DriversoverallmatchQuery() {
        try {
            return {

                $nor: [
                    { is_deleted: true },
                    { set_up_profile: false },
                    { set_up_vehicle: false },
                    { set_up_documents: false },
                    { is_approved: null }
                ]


            }
        } catch (error) {
            throw error
        }

    }


    async DriverIdleMatchQuery() {
        try {
            return {
                is_approved: true, status: "online", ride_status: "free"
            }
        } catch (error) {
            throw error
        }

    }

    async DriverOnRideMatchQuery() {
        try {
            return {
                is_approved: true, status: "online", ride_status: "busy"
            }
        } catch (error) {
            throw error
        }

    }
    async DriverOfflineMatchQuery() {
        try {
            return {
                is_approved: true, status: "offline",
            }
        } catch (error) {
            throw error
        }

    }

    async Earningsoverallmatch() {
        try {
            return {
                $match: {}
            }
        } catch (error) {
            throw error
        }

    }

    async todayEarningsoverallmatch() {
        try {
            const today = new Date();
            const startOfToday = new Date(today.setHours(0, 0, 0, 0))
            const startOfTodayMillis = startOfToday.getTime();
            return {
                $match: { created_at: { $gte: startOfTodayMillis } }
            }
        } catch (error) {
            throw error
        }

    }

    async weekEarningsoverallmatch() {
        try {
            const today = new Date();
            const startOfWeek = new Date(today.setDate(today.getDate() - today.getDay()));
            startOfWeek.setHours(0, 0, 0, 0);
            const startOfWeekMillis = startOfWeek.getTime();
            return {
                $match: { created_at: { $gte: startOfWeekMillis } }
            }
        } catch (error) {
            throw error
        }

    }

    async monthlyEarningsoverallmatch() {
        try {
            const today = new Date();
            const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
            startOfMonth.setHours(0, 0, 0, 0);
            const startOfMonthmili = startOfMonth.getTime();
            console.log("month", startOfMonthmili);

            return {
                $match: { created_at: { $gte: startOfMonthmili } }
            }
        } catch (error) {
            throw error
        }

    }

    async TodayEarningMatch() {
        try {
            const today = new Date();
            const startOfToday = new Date(today.setHours(0, 0, 0, 0))

            const startOfMonthmili = startOfToday.getTime();
            console.log(startOfMonthmili);
            return {
                $match: { created_at: { $gte: startOfMonthmili } }
            }
        } catch (error) {
            throw error
        }

    }


    async lookupVehicleTypeStage() {
        return {
            $lookup: {
                from: 'vehicle_types',
                let: { id: '$vehicle_type_id' },
                pipeline: [
                    {
                        $match: {
                            $expr: { $eq: ['$_id', '$$id'] }
                        }
                    },
                    {
                        $project: {
                            _id: 1,
                            vehicle_type: 1,
                            image: 1
                        }
                    }
                ],
                as: 'vehicle_types'
            }
        };
    }

    async lookupVehicleDetails() {
        return {
            $lookup: {
                from: 'vehicle_details',
                let: { id: '$_id' },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ['$driver_id', '$$id'] },
                                    { $eq: ['$status', 'active'] }
                                ]
                            }
                        }
                    },
                    {
                        $project: {
                            _id: 1,
                            name: 1,
                            model: 1,
                            number: 1
                        }
                    }
                ],
                as: 'vehicle_details'
            }
        };
    }


}