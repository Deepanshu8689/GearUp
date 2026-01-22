import {
  Injectable,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { DbService } from 'src/db/db.service';
import * as Handlebars from 'handlebars';
import {
  CreateEmailTemplateDto,
  TestEmailDto,
  UpdateEmailTemplateDto,
} from './dto/emailtemplate.dto';
import { CommonService } from 'src/common/common.service';

@Injectable()
export class EmailTemplateService {
  constructor(
    private readonly db: DbService,
    private readonly commonService: CommonService,
  ) { }

  // ---------------- CREATE EMAIL TEMPLATE ----------------
  async create(dto: CreateEmailTemplateDto) {
    try {
      if (!dto?.name || !dto?.english?.subject || !dto?.english?.body) {
        throw new BadRequestException(
          'Name, english subject and body are required',
        );
      }

      const existingTemplate = await this.db.EmailTemplateModel.findOne({
        name: dto.name,
      });

      if (existingTemplate) {
        throw new BadRequestException(
          'Email template with this name already exists',
        );
      }

      return await this.db.EmailTemplateModel.create(dto);
    } catch (error) {
      throw error instanceof BadRequestException
        ? error
        : new InternalServerErrorException('Failed to create email template');
    }
  }

  async seedEmailTemaplates() {
    try {
      const json = require('../../utrav.emailtemplates.json');
      const newTemplates = json.map(async (template) => {
        const existing = await this.db.EmailTemplateModel.findOne({ name: template.name });
        if (!existing) {
          return template;
        } else {
          return null;
        }
      });
      const templatesToInsert = (await Promise.all(newTemplates)).filter(t => t !== null);
      if (templatesToInsert.length > 0) {
        await this.db.EmailTemplateModel.insertMany(templatesToInsert);
        console.log(`Inserted ${templatesToInsert.length} new email templates.`);
      } else {
        console.log('No new email templates to insert.');
      }
    }
    catch (error) {
      console.error('Seed email templates error:', error);
    }
  }

  // ---------------- GET ALL EMAIL TEMPLATES ----------------
  async findAll(page = 1, limit = 10) {
    try {
      page = Number(page) || 1;
      limit = Number(limit) || 10;

      // 👉 get pagination options from common service
      const options = await this.commonService.set_options(page, limit);

      const [data, count] = await Promise.all([
        this.db.EmailTemplateModel.find({}, null, options),
        this.db.EmailTemplateModel.countDocuments(),
      ]);

      return {
        count,
        page,
        limit,
        totalPages: Math.ceil(count / limit),
        data,
      };
    } catch (error) {
      console.error('findAll email templates error:', error);
      throw new InternalServerErrorException(
        'Failed to fetch email templates',
      );
    }
  }


  // ---------------- GET SINGLE EMAIL TEMPLATE ----------------
  async findOne(name: string) {
    try {
      if (!name) {
        throw new BadRequestException('Template name is required');
      }

      const template = await this.db.EmailTemplateModel.findOne({
        name,
      }).lean();

      if (!template) {
        throw new NotFoundException('Email template not found');
      }

      return template;
    } catch (error) {
      throw error;
    }
  }

  // ---------------- UPDATE EMAIL TEMPLATE ----------------
  async update(name: string, dto: UpdateEmailTemplateDto) {
    try {
      if (!name) {
        throw new BadRequestException('Template name is required');
      }

      const updated = await this.db.EmailTemplateModel.findOneAndUpdate(
        { name },
        { $set: dto },
        { new: true },
      );

      if (!updated) {
        throw new NotFoundException('Email template not found');
      }

      return updated;
    } catch (error) {
      throw error;
    }
  }

  // ---------------- SEND TEST EMAIL ----------------
  async testEmail(dto: TestEmailDto, req: any) {
    try {
      const { name } = dto;

      const to = 'nknk1@yopmail.com';
      const customer_name = 'John Doe';
      const admin_message = 'This is a test email';

      if (!name || !to) {
        throw new BadRequestException(
          'Template name and recipient email are required',
        );
      }

      const template = await this.findOne(name);

      console.log('template', template);

      const language = this.commonService.getUserLanguage(req);
      const content = template[language] || template.english;

      if (!content?.body) {
        throw new BadRequestException(`Email template body is empty for language: ${language}`);
      }

      let compiledHtml: string;

      try {
        const compiledTemplate = Handlebars.compile(content.body);

        compiledHtml = compiledTemplate({
          customer_name,
          admin_message,
        });
      } catch (err) {
        throw new BadRequestException('Error compiling email template');
      }

      const subject = await this.commonService.addProductName(content.subject);

      await this.commonService.sendmail(
        to,
        subject,
        null,
        compiledHtml,
      );

      return { message: 'Test email sent successfully' };
    } catch (error) {
      console.error('Test email error:', error);
      throw error;
    }
  }
}
