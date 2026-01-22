import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AddSurchargeDateDto, PaginationDto } from './dto/surcharge.dto';
import { DbService } from 'src/db/db.service';
import * as moment from 'moment';
import { CommonService } from 'src/common/common.service';
import { surchargeType, WEEKDAYS } from "./schema/surcharge-dates.schema";
import * as momentTz from 'moment-timezone';
import { Types } from 'mongoose';

@Injectable()
export class SurchargeService {
  constructor(private readonly model: DbService, private readonly commonService: CommonService) { }
  async create(body: AddSurchargeDateDto) {
    try {
      if (body.type === surchargeType.DateTime) {

        const { date, start_time, end_time } = body;

        const already_exist = await this.model.surchargeDates.findOne({
          date: date,
          $or: [
            {
              start_time: { $lt: end_time },
              end_time: { $gt: start_time },
            },
          ],
        });
        if (already_exist) {
          throw new HttpException(
            {
              error_code: 'ALREADY_EXIST',
              error_description: 'Overlapping date and time range',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }
      else if (body.type === surchargeType.Weekday) {
        let { availibility_by_day } = body;
        if (availibility_by_day && Array.isArray(availibility_by_day)) {
          const daysToUpdate = availibility_by_day.map(day => day.day);
          await this.model.surchargeDates.deleteMany({ type: surchargeType.Weekday, weekday: { $in: daysToUpdate } });
          const documents = availibility_by_day.map(dayData => ({
            type: body.type,
            weekday: dayData.day,
            availibility_by_day: {
              day: dayData.day,
              time_slots: dayData.time_slots.map(slot => ({
                start_time: slot.start_time,
                end_time: slot.end_time
              })),
            }
          }));

          await this.model.surchargeDates.insertMany(documents);


        }
        return { message: 'Surcharge date successfully add' };
      }
      else {
        const already_exist = await this.model.surchargeDates.findOne({ vehicle_id: body.vehicle_id });
        if (already_exist) {
          throw new HttpException(
            {
              error_code: 'ALREADY_EXIST',
              error_description: 'This vehicle type has already been added.',
            },
            HttpStatus.BAD_REQUEST,
          );
        }
      }
      const add_date = await this.model.surchargeDates.create(body);
      return { message: 'Surcharge date successfully add' };

    } catch (error) {
      throw error;
    }
  }

  async findAll(status, admin_id, dto: PaginationDto) {
    try {
      let surcharge_data;
      let count = 0;
      let admin = await this.model.admin.findById({ _id: new Types.ObjectId(admin_id) })
      let timezone = admin.timeZone ?? "Asia/Kolkata"
      const options = await this.commonService.set_options(dto.page, dto.limit);

      const dateAndTimeCount = await this.model.surchargeDates.countDocuments({ type: surchargeType.DateTime });
      const weekdayCount = await this.model.surchargeDates.countDocuments({ type: surchargeType.Weekday });
      const driverAvailabiltyCount = await this.model.surchargeDates.countDocuments({ type: surchargeType.DriverAvailabilty });
      if (status === surchargeType.DateTime) {
        // Start of the day with time zone offset
        // const start_of_day = moment().startOf('day').subtract(5, "hour").subtract(30, "minute").valueOf();
        const start_of_day = momentTz.tz(timezone).startOf('day').valueOf()
        // Current time
        const current_time = momentTz.tz(timezone).valueOf();

        const data = await this.model.surchargeDates.find({ type: status }).sort({ date: 1 });

        // Iterate over each item and delete past entries
        for (const item of data) {
          const itemDateMilliseconds = new Date(item.date).getTime();
          const itemEndTime = itemDateMilliseconds + moment.duration(item.end_time).asMilliseconds();

          // Check if the date is in the past or if the date is today and the end_time has passed
          if (
            itemDateMilliseconds < start_of_day ||
            (itemDateMilliseconds >= start_of_day && itemEndTime < current_time)
          ) {
            await this.model.surchargeDates.deleteOne({ _id: item._id });
          }
        }

        surcharge_data = await this.model.surchargeDates.find({ type: status }).sort({ date: 1 }).skip(options.skip).limit(options.limit).lean();
        count = await this.model.surchargeDates.countDocuments({ type: status });
      }
      else if (status === surchargeType.Weekday) {
        let data = await this.model.surchargeDates.find({ type: status });
        const weekdayOrder = {
          MONDAY: 1,
          TUESDAY: 2,
          WEDNESDAY: 3,
          THURSDAY: 4,
          FRIDAY: 5,
          SATURDAY: 6,
          SUNDAY: 7,
        };
        data.sort((a, b) => {
          return weekdayOrder[a.weekday] - weekdayOrder[b.weekday];
        });
        const availibility_by_day = data
          .sort((a, b) => weekdayOrder[a.weekday] - weekdayOrder[b.weekday])
          .map(({ availibility_by_day }) => ({
            day: availibility_by_day.day,
            time_slots: availibility_by_day.time_slots
          }));
        return {
          availibility_by_day: availibility_by_day,
          dateAndTimeCount: dateAndTimeCount,
          weekdayCount: weekdayCount,
          driverAvailabiltyCount: driverAvailabiltyCount
         };
      }
      else {
        surcharge_data = await this.model.surchargeDates.find({ type: status }).sort({ date: 1 }).populate([{ path: 'vehicle_id' }]).skip(options.skip).limit(options.limit).lean();
        count = await this.model.surchargeDates.countDocuments({ type: status });
      }


      // Fetch the remaining dates after deletion
      return {
        data: surcharge_data,
        count: count,
        dateAndTimeCount: dateAndTimeCount,
        weekdayCount: weekdayCount,
        driverAvailabiltyCount: driverAvailabiltyCount
      };
    } catch (error) {
      throw error;
    }
  }

  async findOne(id: string) {
    try {
      const data = await this.model.surchargeDates.findOne({ _id: id });
      return { data: data };
    } catch (error) {
      throw error;
    }
  }

  // not for weekday for weedkday update we are using post api
  async update(id: string, body: AddSurchargeDateDto) {
    try {
      await this.model.surchargeDates.updateOne({ _id: id }, body);
      return { message: 'Surcharge date update successfully' };
    } catch (error) {
      throw error;
    }
  }

  async remove(id: string) {
    try {
      await this.model.surchargeDates.deleteOne({ _id: id });
      return { message: 'Surcharge date delete successfully' };
    } catch (error) {
      throw error;
    }
  }


  async ActiveSurchargeHistory(page, limit) {
    try {
      let data = await this.model.surchargeHistory.find().sort({ created_at: -1 })
        .skip((page - 1) * limit)
        .limit(limit).populate([{ path: "vehicle_id" }])

      return { data: data }
    } catch (error) {
      throw error

    }
  }

}
