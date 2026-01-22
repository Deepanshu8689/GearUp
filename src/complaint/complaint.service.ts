import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateComplaintDto } from './dto/create-complaint.dto';
import { UpdateComplaintDto } from './dto/update-complaint.dto';
import { CommonService } from 'src/common/common.service';
import { DbService } from 'src/db/db.service';
import { Booking } from 'src/booking/schema/booking.schema';
import { ComplaintAggregation } from './complaint.aggregation';
import * as path from 'path';

import * as fs from 'fs';
import * as Handlebars from 'handlebars';
import * as moment from 'moment';

@Injectable()
export class ComplaintService {
  constructor(
    private readonly model: DbService,
    private readonly complaintAggregation: ComplaintAggregation,
    private readonly commonService: CommonService,
  ) { }
  async create(createComplaintDto: CreateComplaintDto, payload) {
    try {
      const already_exist = await this.model.complaints.findOne({
        booking_id: createComplaintDto.booking_id,
      });
      if (already_exist) {
        throw new HttpException(
          {
            error_code: 'COMPLAINT_ALREADY_EXISTS',
            error_description:
              'A complaint for this booking already exists. Please check the status or submit a new complaint for another booking.',
          },
          HttpStatus.BAD_REQUEST,
        );
      } else {
        let data = {
          user_id: payload.user_id,
          image: createComplaintDto.image,
          posted_by: payload.scope,
          booking_id: createComplaintDto.booking_id,
          title: createComplaintDto.title,
          message: createComplaintDto.message,
          created_at: moment().valueOf(),
        };
        await this.model.complaints.create(data);
        return { message: 'Complaint submitted successfully' };
      }
    } catch (error) {
      throw error;
    }
  }

  async findAll(body) {
    try {
      let data_to_aggregate = [];
      let options = await this.commonService.set_options(body.page, body.limit);

      data_to_aggregate = [
        await this.complaintAggregation.pendingMatch(),
        await this.complaintAggregation.bookingLookup(),
        await this.complaintAggregation.unwind_bookingLookup(),
        await this.complaintAggregation.project(),
        await this.complaintAggregation.face_set(options),
      ];

      let data = await this.model.complaints.aggregate(data_to_aggregate);
      return { count: data[0]?.count[0]?.count, data: data[0]?.data };
    } catch (error) {
      throw error;
    }
  }

  async findOne(id: string) {
    try {
      let data_to_aggregate = [
        await this.complaintAggregation.Match(id),
        await this.complaintAggregation.bookingLookup(),
        await this.complaintAggregation.unwind_bookingLookup(),
        await this.complaintAggregation.customerLookup(),
        await this.complaintAggregation.driverLookup(),
        await this.complaintAggregation.ComplaintDetailproject(),
      ];
      const data = await this.model.complaints.aggregate(data_to_aggregate);
      return { data: data };
    } catch (error) {
      throw error;
    }
  }

  // async update(id: string, updateComplaintDto: UpdateComplaintDto) {
  //   try {
  //     const complainData = await this.model.complaints.findOne({ _id: id })
  //     const booking = await this.model.booking.findOne({ _id: complainData.booking_id })
  //     let customer = await this.model.customers.findOne(
  //       { _id: complainData.user_id },
  //     );
  //     await this.model.complaints.updateOne(
  //       { _id: id }, { reply: updateComplaintDto.reply, reply_at: Date.now() }
  //     );
  //     if (customer) {
  //       const currentDir = __dirname;
  //       const cabAppDir = path.resolve(currentDir, "../../");
  //       let file_path = path.join(
  //         __dirname,
  //         '../../dist/email-template/complaint-reply.hbs'
  //       );
  //       let html = fs.readFileSync(file_path, { encoding: "utf-8" });
  //       // Compile the template
  //       const submit_date = moment(complainData.created_at).format("DD/MM/YYYY")
  //       const template = Handlebars.compile(html);
  //       const data = {
  //         customerName: customer.name,
  //         BookingId: booking.booking_id,
  //         submissionDate: submit_date,
  //         issueDescription: complainData.message,
  //         description: updateComplaintDto.reply,
  //       };
  //       const htmlToSend = template(data);
  //       let mailData = {
  //         to: customer.email,
  //         subject: `Response to Your Complaint: ${complainData.title}`,
  //         html: htmlToSend,
  //       };
  //       await this.commonService.sendmail(
  //         mailData.to,
  //         mailData.subject,
  //         null,
  //         mailData.html
  //       );
  //       return { message: "Replied successfully" }
  //     }
  //   } catch (error) {
  //     throw error;
  //   }
  // }

  // async update_to_pending(id, body) {
  //   try {
  //     const find: any = await this.model.complaints.findOne({ _id: id })
  //     await this.model.complaints.updateOne({ _id: id }, { reply: null, reply_at: null })
  //     const customer = await this.model.customers.findOne({ _id: find.user_id })
  //     if (body.admin_remark) {
  //       const currentDir = __dirname;
  //       const cabAppDir = path.resolve(currentDir, "../../");
  //        let file_path = path.join(
  //       __dirname,
  //       '../../dist/email-template/admin-remark.hbs'
  //       );
  //       let html = fs.readFileSync(file_path, { encoding: "utf-8" });
  //       const template = Handlebars.compile(html);
  //       const data = {
  //         customer_name: customer.name,
  //         admin_message:body.admin_remark
  //       };
  //       const htmlToSend = template(data);
  //       let mailData = {
  //         to: customer.email,
  //         subject: `Apology for Incorrect Complaint Response`,
  //         html: htmlToSend,
  //       };
  //       await this.commonService.sendmail(
  //         mailData.to,
  //         mailData.subject,
  //         null,
  //         mailData.html
  //       );
  //     }
  //     return { message: "successfully update to pending" }
  //   } catch (error) {
  //     throw error
  //   }
  // }
  async update(id: string, updateComplaintDto: UpdateComplaintDto) {
    try {
      const complainData = await this.model.complaints.findOne({ _id: id });

      const booking = await this.model.booking.findOne({
        _id: complainData.booking_id,
      });

      const customer = await this.model.customers.findOne({
        _id: complainData.user_id,
      });

      await this.model.complaints.updateOne(
        { _id: id },
        { reply: updateComplaintDto.reply, reply_at: Date.now() },
      );

      if (customer) {
        const template = await this.model.EmailTemplateModel.findOne({
          name: 'complaint-reply',
        });

        const language = this.commonService.getUserLanguage(null, customer);
        const content = template[language] || template.english;

        const submit_date = moment(complainData.created_at).format(
          'DD/MM/YYYY',
        );

        const compiledTemplate = Handlebars.compile(content.body);

        const htmlToSend = compiledTemplate({
          customerName: customer.name,
          BookingId: booking.booking_id,
          submissionDate: submit_date,
          issueDescription: complainData.message,
          description: updateComplaintDto.reply,
        });

        await this.commonService.sendmail(
          customer.email,
          content.subject.replace('${complainData.title}', complainData.title),
          null,
          htmlToSend,
        );

        return { message: 'Replied successfully' };
      }
    } catch (error) {
      throw error;
    }
  }

  async update_to_pending(id, body) {
    try {
      const find: any = await this.model.complaints.findOne({ _id: id });

      await this.model.complaints.updateOne(
        { _id: id },
        { reply: null, reply_at: null },
      );

      const customer = await this.model.customers.findOne({
        _id: find.user_id,
      });

      if (body.admin_remark) {
        const templateResponse = await this.model.EmailTemplateModel.findOne({
          name: 'admin-remark',
        });

        const language = this.commonService.getUserLanguage(null, customer);
        const content = templateResponse[language] || templateResponse.english;

        const compiledTemplate = Handlebars.compile(content.body);

        const compiledHtml = compiledTemplate({
          customer_name: customer.name,
          admin_message: body.admin_remark,
        });

        const subject = await this.commonService.addProductName(content.subject);

        await this.commonService.sendmail(
          customer.email,
          subject,
          null,
          compiledHtml,
        );
      }

      return { message: 'successfully update to pending' };
    } catch (error) {
      throw error;
    }
  }
}
