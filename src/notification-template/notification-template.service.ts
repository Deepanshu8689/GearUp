import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import * as moment from 'moment';
import { DbService } from 'src/db/db.service';
import {
  CreateNotificationTemplateDto,
  UpdateNotificationTemplateDto,
} from './dto/notification-template.dto';

export const NOTIFICATION_LANGUAGES = [
  'english',
  'hindi',
  'french',
  'spanish',
] as const;

export type NotificationLanguage = (typeof NOTIFICATION_LANGUAGES)[number];

@Injectable()
export class NotificationTemplateService {
  constructor(private readonly model: DbService) { }

  // ================= CREATE =================
  async create(dto: CreateNotificationTemplateDto) {
    if (!dto.key) {
      throw new BadRequestException('Key is required');
    }

    if (!dto.english) {
      throw new BadRequestException('English translation is required');
    }

    const exists = await this.model.NotificationTemplateModel.findOne({
      key: dto.key,
    });

    if (exists) {
      throw new ConflictException(
        'Notification template already exists for this key',
      );
    }

    const payload: any = {
      key: dto.key,
      variables: dto.variables || [],
      created_at: moment.utc().valueOf(),
    };

    // Ensure all languages exist
    for (const lang of NOTIFICATION_LANGUAGES) {
      payload[lang] = dto[lang] ?? dto.english;
    }

    return this.model.NotificationTemplateModel.create(payload);
  }

  // ================= FIND ALL =================
  async findAll(key?: string, page?: number, limit?: number) {
    const query: any = {};
    if (key) query.key = key;

    const skip = page && limit ? (page - 1) * limit : 0;
    const take = limit ? Number(limit) : 10;

    const [data, total] = await Promise.all([
      this.model.NotificationTemplateModel.find(query)
        .skip(skip)
        .limit(take)
        .lean(),
      this.model.NotificationTemplateModel.countDocuments(query),
    ]);

    return {
      data,
      meta: {
        total,
        page: Number(page) || 1,
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  // ================= FIND ONE =================
  async findOne(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid template ID');
    }

    const template =
      await this.model.NotificationTemplateModel.findById(id).lean();

    if (!template) {
      throw new NotFoundException('Notification template not found');
    }

    return template;
  }

  async seedNotificationTemaplates() {
    try {
      const json = require('../../utrav.notificationtemplates.json');
      const newTemplates = json.map(async (template) => {
        const existing = await this.model.NotificationTemplateModel.findOne({ key: template.key });
        if (!existing) {
          return template;
        } else {
          return null;
        }
      });
      const templatesToInsert = (await Promise.all(newTemplates)).filter(t => t !== null);
      if (templatesToInsert.length > 0) {
        await this.model.NotificationTemplateModel.insertMany(templatesToInsert);
        console.log(`Inserted ${templatesToInsert.length} new notification templates.`);
      } else {
        console.log('No new notification templates to insert.');
      }
    }
    catch (error) {
      console.error('Seed notification templates error:', error);
    }
  }

  // ================= UPDATE =================
  async update(id: string, dto: UpdateNotificationTemplateDto) {
    console.log('XXX', id, 'YYY', dto);

    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid template ID');
    }

    if (!Object.keys(dto).length) {
      throw new BadRequestException('At least one field is required to update');
    }

    const updatePayload: any = {
      updated_at: moment.utc().valueOf(),
    };

    // 🔥 Safe nested updates
    if (dto.english) {
      if (dto.english.title) updatePayload['english.title'] = dto.english.title;
      if (dto.english.body) updatePayload['english.body'] = dto.english.body;
    }

    if (dto.hindi) {
      if (dto.hindi.title) updatePayload['hindi.title'] = dto.hindi.title;
      if (dto.hindi.body) updatePayload['hindi.body'] = dto.hindi.body;
    }

    if (dto.kannada) {
      if (dto.kannada.title) updatePayload['kannada.title'] = dto.kannada.title;
      if (dto.kannada.body) updatePayload['kannada.body'] = dto.kannada.body;
    }

    if (dto.tamil) {
      if (dto.tamil.title) updatePayload['tamil.title'] = dto.tamil.title;
      if (dto.tamil.body) updatePayload['tamil.body'] = dto.tamil.body;
    }

    if (dto.telugu) {
      if (dto.telugu.title) updatePayload['telugu.title'] = dto.telugu.title;
      if (dto.telugu.body) updatePayload['telugu.body'] = dto.telugu.body;
    }

    if (dto.marathi) {
      if (dto.marathi.title) updatePayload['marathi.title'] = dto.marathi.title;
      if (dto.marathi.body) updatePayload['marathi.body'] = dto.marathi.body;
    }

    if (dto.odia) {
      if (dto.odia.title) updatePayload['odia.title'] = dto.odia.title;
      if (dto.odia.body) updatePayload['odia.body'] = dto.odia.body;
    }

    if (dto.bengali) {
      if (dto.bengali.title) updatePayload['bengali.title'] = dto.bengali.title;
      if (dto.bengali.body) updatePayload['bengali.body'] = dto.bengali.body;
    }

    if (dto.malayalam) {
      if (dto.malayalam.title) updatePayload['malayalam.title'] = dto.malayalam.title;
      if (dto.malayalam.body) updatePayload['malayalam.body'] = dto.malayalam.body;
    }

    if (dto.gujarati) {
      if (dto.gujarati.title) updatePayload['gujarati.title'] = dto.gujarati.title;
      if (dto.gujarati.body) updatePayload['gujarati.body'] = dto.gujarati.body;
    }

    if (dto.french) {
      if (dto.french.title) updatePayload['french.title'] = dto.french.title;
      if (dto.french.body) updatePayload['french.body'] = dto.french.body;
    }

    if (dto.spanish) {
      if (dto.spanish.title) updatePayload['spanish.title'] = dto.spanish.title;
      if (dto.spanish.body) updatePayload['spanish.body'] = dto.spanish.body;
    }

    if (dto.variables) {
      updatePayload.variables = dto.variables;
    }

    const updated =
      await this.model.NotificationTemplateModel.findByIdAndUpdate(
        id,
        { $set: updatePayload },
        { new: true },
      );

    if (!updated) {
      throw new NotFoundException('Notification template not found');
    }

    return updated;
  }

  // ================= FETCH BY KEY + LANGUAGE =================
  async getByKeyAndLanguage(key: string, language: NotificationLanguage) {
    const template = await this.model.NotificationTemplateModel.findOne({
      key,
    }).lean();

    if (!template) {
      throw new NotFoundException(
        `Notification template not found for key=${key}`,
      );
    }

    const translation = template[language] || template.english;

    return {
      key: template.key,
      title: translation.title,
      body: translation.body,
      variables: template.variables || [],
    };
  }
}
