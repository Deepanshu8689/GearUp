import { Injectable } from '@nestjs/common';
import { CreateContactusDto } from './dto/create-contactus.dto';
import { UpdateContactusDto } from './dto/update-contactus.dto';
import { CommonService } from 'src/common/common.service';
import { DbModule } from 'src/db/db.module';
import { DbService } from 'src/db/db.service';
import { ContactUsAggregation } from './contactus.aggregation';

@Injectable()
export class ContactusService {
  constructor(
    private readonly commonService: CommonService,
    private readonly model: DbService,
    private readonly contactusAggregation: ContactUsAggregation,
  ) { }
  async create(createContactusDto: CreateContactusDto, payload) {
    try {
      let data = {
        user_id: payload.user_id,
        name: createContactusDto.name,
        email: createContactusDto.email,
        posted_by: payload.scope,
        message: createContactusDto.message,
      };
      await this.model.contactus.create(data);
      return { message: 'successfully added' };
    } catch (error) {
      throw error;
    }
  }
  async findAll(body) {
    try {
      let data_to_aggregate = [];
      let options = await this.commonService.set_options(body.page, body.limit);
      if (body.status === 'pending') {
        data_to_aggregate = [
          await this.contactusAggregation.pendingMatch(),
          await this.contactusAggregation.customerLookup(),
          await this.contactusAggregation.driverLookup(),
          await this.contactusAggregation.unwind_driver(),
          await this.contactusAggregation.unwind_customer(),
          await this.contactusAggregation.project(),
          await this.contactusAggregation.face_set(options),
        ];
      } else if (body.status === 'replied') {
        data_to_aggregate = [
          await this.contactusAggregation.repliedMatch(),
          await this.contactusAggregation.customerLookup(),
          await this.contactusAggregation.driverLookup(),
          await this.contactusAggregation.unwind_driver(),
          await this.contactusAggregation.unwind_customer(),
          await this.contactusAggregation.project(),
          await this.contactusAggregation.face_set(options),
        ];
      }
      const data = await this.model.contactus.aggregate(data_to_aggregate);
      return { count: data[0]?.count[0]?.count, data: data[0]?.data };
    } catch (error) {
      throw error;
    }
  }
  async findOne(id: string) {
    try {
      let data_to_aggregate = [
        await this.contactusAggregation.Match(id),
        await this.contactusAggregation.customerLookup(),
        await this.contactusAggregation.driverLookup(),
        await this.contactusAggregation.unwind_driver(),
        await this.contactusAggregation.unwind_customer(),
        await this.contactusAggregation.ContactDetailproject(),
      ];
      const data = await this.model.contactus.aggregate(data_to_aggregate);
      return { data: data };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }
  async update(id: string, updateContactusDto: UpdateContactusDto) {
    try {
      const data = await this.model.contactus.findOne({ _id: id });
      let email;
      if (data.posted_by === 'driver') {
        email = await this.model.drivers.findOne(
          { _id: data.user_id },
          { email: 1 },
        );
      } else if (data.posted_by === 'customer') {
        email = await this.model.customers.findOne(
          { _id: data.user_id },
          { email: 1 },
        );
      }
      await this.model.contactus.updateOne(
        { _id: id }, { reply: updateContactusDto.reply, reply_at: Date.now() }
      );
      if (email) {
        let mail_data = {
          to: email.email,
          subject: 'Admin reply your query',
          text: updateContactusDto.reply,
        };
        await this.commonService.sendmail(
          mail_data.to,
          mail_data.subject,
          mail_data.text,
        );
        return { message: "Replied successfully" }
      }
    } catch (error) {
      throw error;
    }
  }

  remove(id: number) {
    return `This action removes a #${id} contactus`;
  }
}
