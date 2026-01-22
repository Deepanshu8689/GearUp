import {
    HttpException,
    HttpStatus,
    Injectable,
    Logger,
} from '@nestjs/common';
import axios from 'axios';
import { CommonService } from 'src/common/common.service';
import { BookingService } from './booking.service';
import { DbService } from 'src/db/db.service';
import { CalculateVehiclePriceDto } from './dto/booking.dto';
import { CreateBookingService } from './create.booking.service';
import { ServiceType } from 'src/vehicle/schema/vehicle.schema';
import { Types } from 'mongoose';

@Injectable()
export class AvailableRideService {
    private readonly logger = new Logger(AvailableRideService.name);

    constructor(
        private readonly model: DbService,
        private readonly commonService: CommonService,
        private readonly bookingService: BookingService,
        private readonly createBookingService: CreateBookingService,
    ) { }

    /* ───────────────────────────────────────────── */
    /* Resolve Customer OR Company */
    /* ───────────────────────────────────────────── */
    private async resolveRequester(requesterId: string) {
        console.log(requesterId)
        const [customer, company, agent] = await Promise.all([
            this.model.customers.findOne({ _id: requesterId }),
            this.model.CompanyModel.findOne({ _id: requesterId }),
            this.model.agents.findOne({ _id: requesterId }),
        ]);

        console.log("agent : ", agent)

        if (customer) {
            return {
                type: 'customer',
                timeZone: customer.timeZone,
                preferred_currency: customer.preferred_currency || 'USD',
                preferred_language: customer.preferred_language || 'english',
                pending_amount: customer.pending_amount
            };
        }

        if (company) {
            return {
                type: 'company',
                timeZone: company.timezone || 'UTC',
                preferred_currency: company.preferred_currency || 'USD',
                preferred_language: company.preferred_language || 'english',
                pending_amount: 0
            };
        }
        if (agent) {
            return {
                type: 'agent',
                timeZone: agent.timezone || 'UTC',
                preferred_currency: agent.preferred_currency || 'USD',
                preferred_language: agent.preferred_language || 'english',
            };
        }

        throw new HttpException('Requester not found', HttpStatus.NOT_FOUND);
    }

    /* ───────────────────────────────────────────── */
    /* Currency Conversion */
    /* ───────────────────────────────────────────── */
    private async convertCurrency(targetCurrency: string, data: any) {
        try {
            const config = await this.model.appConfiguration.findOne();
            const baseCurrency = config?.currency || 'USD';

            const { data: rateData } = await axios.get(
                `https://api.exchangerate-api.com/v4/latest/${baseCurrency}`,
            );

            const rate = rateData?.rates?.[targetCurrency];
            if (!rate) throw new Error('Currency not supported');

            const convert = (v: number) => Number((v * rate).toFixed(2));

            return {
                base_fee: convert(data.base_fee),
                surcharge: convert(data.surcharge),
                gst: convert(data.gst),
            };
        } catch (error) {
            this.logger.error(
                `Currency conversion failed: ${error.message}`,
            );
            throw new HttpException(
                'Currency conversion failed',
                HttpStatus.INTERNAL_SERVER_ERROR,
            );
        }
    }

    /* ───────────────────────────────────────────── */
    /* Available Rides */
    /* ───────────────────────────────────────────── */
    async availableRides(body: CalculateVehiclePriceDto, requesterId: string) {
        try {
            if (!body?.request_type) {
                throw new HttpException(
                    'request_type is required',
                    HttpStatus.BAD_REQUEST,
                );
            }

            const requester = await this.resolveRequester(requesterId);
            const appConfig = await this.model.appConfiguration.findOne();

            /* ───── Distance ───── */
            let distance = 0;
            // if (body.request_type !== 'hourly') {
            //     distance = await this.commonService.calculateDistanceWithStops(
            //         body.pick_up_lat,
            //         body.pick_up_long,
            //         body.drop_lat,
            //         body.drop_long,
            //         body.stops,
            //     );
            // }
            const skipTypes = ['hourly', 'daily'];

            if (!skipTypes.includes(body.request_type)) {
                distance = await this.commonService.calculateDistanceWithStops(
                    body.pick_up_lat,
                    body.pick_up_long,
                    body.drop_lat,
                    body.drop_long,
                    body.stops,
                );
            }

            /* ───── Nearby Vehicles ───── */
            const nearbyVehicles =
                await this.bookingService.check_rides_under_5km_radius(
                    body.pick_up_lat,
                    body.pick_up_long,
                    body.filter,
                    body.gender_prefrence,
                );

            const nearbyMap = new Map(
                nearbyVehicles.map(v => [String(v.vehicle_id), v]),
            );

            /* ───── Vehicle Pricing ───── */
            const vehicles = await this.model.vehicle
                .find({ is_active: true }).sort({ sequence: 1 })
                .populate({
                    path: 'vehicle_id',
                    populate: {
                        path: 'bundle_vehicle_ids',
                        model: 'Vehicle_types',
                    },
                });

            // console.log("vehicles:::::::", vehicles?.map(v => {
            //     const vehicleId = v.vehicle_id as any;
            //     return {
            //         vehicle_type: vehicleId?.vehicle_type,
            //         is_bundle: vehicleId?.is_bundle,
            //         bundle_vehicle_ids: vehicleId?.bundle_vehicle_ids,
            //         bundle_names: vehicleId?.bundle_vehicle_ids?.map((b: any) => b?.vehicle_type)
            //     };
            // }))

            // const vehicles = await this.model.vehicle
            //     .find({ is_active: true, vehicle_id: new Types.ObjectId("66ab5bafb8b972af262bf483") })
            //     .populate('vehicle_id');

            const pricings = await Promise.all(
                vehicles.map(async (v) => {
                    const pricing = await this.createBookingService.getPricingToConsider(
                        body.pick_up_lat,
                        body.pick_up_long,
                        v.vehicle_id,
                        body.request_type,
                    );
                    return {
                        ...pricing,
                        originalVehicle: v.vehicle_id // Preserve the populated vehicle data
                    };
                }),
            );

            const result: any[] = [];

            for (const vehicle of pricings) {
                /* ───── Service Type Switch ───── */
                let allowed = false;

                switch (body.request_type) {
                    case 'parcel':
                        allowed = vehicle.service_type?.includes(ServiceType.Parcel);
                        break;
                    case 'ride':
                        allowed = vehicle.service_type?.includes(ServiceType.Ride);
                        break;
                    case 'intercity':
                        allowed = vehicle.service_type?.includes(ServiceType.Intercity);
                        break;
                    case 'daily':
                        allowed = vehicle.service_type?.includes(ServiceType.Daily);
                    case 'hourly':
                        allowed = vehicle.service_type?.includes(ServiceType.Hourly);
                        break;
                }

                if (!allowed) continue;

                /* ───── Range Check ───── */
                // if (distance > 0 && vehicle.vehicle_range && distance > vehicle.vehicle_range && vehicle.vehicle_range < 30) {
                //     console.log(`Skipping vehicle ${vehicle.vehicle_id._id} because distance ${distance} exceeds range ${vehicle.vehicle_range}`);
                //     continue;
                // }

                /* ───── Base Fee ───── */
                const {
                    base_fee,
                    return_trip_charges = 0,
                    insurance_fees = 0,
                    airport_pickup_charges = 0,
                    airport_drop_charges = 0,
                } = await this.createBookingService.calculateBaseFee(
                    body,
                    distance,
                    vehicle,
                );


                /* ───── Surcharge ───── */
                const surchargeMultiplier =
                    (await this.createBookingService.checkSurchargeDate(
                        vehicle.vehicle_id,
                        Number(body.pick_up_lat),
                        Number(body.pick_up_long),
                        requester.timeZone,
                    )) || 1;
                console.log('surchargeMultiplier', surchargeMultiplier)

                let surcharge = 0;
                let commissionBase = base_fee;

                if (surchargeMultiplier > 1) {
                    surcharge = (base_fee * Number(vehicle.surcharge_price || 0)) - base_fee;
                    commissionBase = surcharge;
                }

                /* ───── Commission Switch ───── */
                let commissionPercent = 10;
                switch (body.request_type) {
                    case 'intercity':
                        commissionPercent =
                            Number(vehicle.intercity_commision_percentage) || 10;
                        break;
                    default:
                        commissionPercent =
                            Number(vehicle.commission_percentage) || 10;
                }

                const appCommission =
                    this.commonService.calculatePlatformCommission(
                        commissionBase,
                        vehicle,
                    );

                const driverBaseAmount = base_fee * surchargeMultiplier;
                console.log('driverBaseAmount', driverBaseAmount)
                const platformCommission =
                    this.commonService.calculatePlatformCommission(driverBaseAmount, {
                        app_commission_value: vehicle?.app_commission_value || 0,
                        app_commission_unit: vehicle?.app_commission_unit || 'percentage',
                    });

                /* ───── GST ───── */

                const driverGstPct = Number(appConfig?.tax?.payout_tax_percentage) || 0;
                const appGstPct = Number(appConfig?.tax?.commission_tax_percentage) || 0;

                console.log('appGstPct,,,,,,,,', appGstPct)

                const infrastructureFees = Number(vehicle.infrastructure_fees || 0);

                const commission_fee_percent = commissionPercent || 0;
                const commission = driverBaseAmount * commission_fee_percent / 100
                // App earnings before GST
                const appEarningBeforeGst = platformCommission + infrastructureFees + commission;
                console.log('appEarningBeforeGst', appEarningBeforeGst)

                // Driver payout before GST
                const driverPayout = driverBaseAmount - commission;

                // GST calculations
                const gstForDriver = driverPayout * (driverGstPct / 100);
                const gstForApp = appEarningBeforeGst * (appGstPct / 100);
                console.log('gstForApp,,,,,,,,', gstForApp)


                let finalBase = base_fee;
                let finalSurcharge = surcharge;
                let finalTax = gstForDriver + gstForApp;

                /* ───── Currency Conversion ───── */
                if (requester.preferred_currency !== 'USD') {
                    const converted = await this.convertCurrency(
                        requester.preferred_currency,
                        {
                            base_fee,
                            surcharge,
                            tax: finalTax,
                        },
                    );
                    finalBase = converted.base_fee;
                    finalSurcharge = converted.surcharge;
                    finalTax = converted.gst;
                }

                /* ───── Availability ───── */
                const nearby = nearbyMap.get(String(vehicle.vehicle_id._id));

                /* ───── Localization ───── */
                const localized =
                    await this.commonService.localization(
                        requester.preferred_language,
                        vehicle.vehicle_id.vehicle_type,
                    );

                const nightCharges = body.night_stay
                    ? Number(vehicle.night_charges || 0)
                    : 0;

                const baseFare =
                    finalBase -
                    return_trip_charges -
                    nightCharges -
                    airport_pickup_charges -
                    airport_drop_charges;

                const hourlyRate =
                    body.request_type === 'hourly'
                        ? Number(vehicle.hourly_rate || 0)
                        : 0;

                const totalKms =
                    body.request_type === 'hourly'
                        ? Number(vehicle.hourly_km_rate || 0) *
                        Number(body.total_hours || 0)
                        : 0;

                const cityFees =
                    this.commonService.calculateCityFeeCommission(driverBaseAmount, {
                        app_commission_value: vehicle?.city_fees || 0,
                        app_commission_unit: vehicle?.city_fees_unit || 'fixed',
                    });

                const basicTripAmount =
                    base_fee + finalSurcharge + infrastructureFees + appCommission;

                const totalTripPrice =
                    basicTripAmount +
                    insurance_fees +
                    cityFees +
                    airport_pickup_charges +
                    airport_drop_charges +
                    gstForDriver +
                    gstForApp;

                console.log("totalTripPrice....AVALIABLE :: ", vehicle.vehicle_id, {
                    basicTripAmount,
                    insurance_fees,
                    cityFees,
                    airport_pickup_charges,
                    airport_drop_charges,
                    gstForDriver,
                    gstForApp,
                    total_trip_price_to_be_paid_by_customer: totalTripPrice,
                    appCommission: appCommission
                })

                const isPassAvailable =
                    await this.commonService.checkHaveActivePassForBooking(
                        requesterId,
                        { vehicle_id: vehicle.vehicle_id._id },
                    );
                const amount_without_tax = totalTripPrice - (gstForDriver + gstForApp)

                // Extract bundle vehicle type names
                const vehicleIdData = vehicle.originalVehicle as any;
                const bundle_vehicle_list = vehicleIdData?.is_bundle &&
                    Array.isArray(vehicleIdData?.bundle_vehicle_ids)
                    ? vehicleIdData.bundle_vehicle_ids.map((bundleVehicle: any) =>
                        bundleVehicle?.vehicle_type || ''
                    ).filter(Boolean)
                    : [];

                result.push({
                    vehicle_id: {
                        _id: vehicle.vehicle_id._id,
                        vehicle_type: vehicle.vehicle_id.vehicle_type,
                        image: vehicle.vehicle_id.image,
                        is_bundle: vehicle.vehicle_id.is_bundle,
                        __v: 0,
                    },
                    vehicle_name:
                        localized?.[requester.preferred_language] ||
                        vehicle.vehicle_id.vehicle_type,
                    bundle_vehicle_list,
                    base_fee: Number(baseFare.toFixed(2)),
                    available: Boolean(nearby),
                    duration_time: nearby?.duration_time || null,
                    surcharge_amount: Number(finalSurcharge.toFixed(2)),
                    tax: Number(finalTax),
                    return_trip_charges,
                    night_stay_charges: nightCharges,
                    isPassAvailable: isPassAvailable?.isAvailable ? true : false,
                    app_commission: appCommission,
                    app_commission_unit: vehicle.app_commission_unit,
                    app_commission_value: vehicle.app_commission_value,
                    hourly_rate: hourlyRate,
                    total_kms: totalKms,
                    infrastructure_fees: infrastructureFees,
                    insurance_fees,
                    city_fees: cityFees,
                    airport_drop_charges,
                    airport_pickup_charges,
                    comfort_options: vehicle.comfort_options,
                    basic_trip_amount: basicTripAmount,
                    gst_for_driver: gstForDriver,
                    gst_for_app: gstForApp,
                    amount_without_tax,
                    total_trip_price_to_be_paid_by_customer: totalTripPrice,
                    pending_pay_amount: Number(requester?.pending_amount)
                });
            }

            return { data: result };
        } catch (error) {
            this.logger.error(error);
            throw error;
        }
    }
}
