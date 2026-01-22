import { HttpException, Injectable } from '@nestjs/common';
import { CommonService } from 'src/common/common.service';
import { DbService } from 'src/db/db.service';
import * as dto from './dto';
import * as path from 'path';
import * as fs from 'fs';
import * as Handlebars from 'handlebars';
import { isValidObjectId } from 'mongoose';
import { DocumentSidesRequired } from './schema/document-type.schema';
@Injectable()
export class DocumentsTypeService {
  constructor(
    private readonly model: DbService,
    private readonly commonService: CommonService,
  ) { }

  async getAllDocuments(req: any, dto: dto.document.GetPaginationDto) {
    try {
      const { pagination, limit } = dto;
      const language = req.headers['language'] || 'english';

      const conditions = {
        is_deleted: false,
      };

      const options = await this.commonService.set_options(pagination, limit);
      const data = await this.model.documentType.find(conditions, {}, options);
      const count = await this.model.documentType.countDocuments(conditions);

      return {
        message: 'Data Found',
        data: {
          data,
          count,
        },
      };
    } catch (error) {
      throw error;
    }
  }

  async updateDocument(
    req: any,
    dto: dto.update_document.AddUpdateDocumentDto,
  ) {
    try {
      const { _id: user_id, role } = req['payload'];
      const language = req.headers['language'] || 'english';
      const { type_array } = dto;

      const result = [];

      for (const element of type_array) {
        if (element?._id) {
          // Update existing document
          const updated = await this.model.documentType.findOneAndUpdate(
            { _id: element._id, created_by: user_id },
            { ...element },
            { new: true },
          );

          if (updated) {
            result.push(updated);
          } else {
            // Handle unauthorized/missing case if needed
            console.warn(
              `Document with _id ${element._id} not found or not owned by user.`,
            );
          }
        } else {
          // Create new document

          const insertData = {
            ...element,
            created_by: user_id,
            added_by: role,
          };

          if (!insertData?.sides_required) {
            insertData.sides_required = DocumentSidesRequired.BOTHSIDE;
          }

          const created = await this.model.documentType.create(insertData);
          result.push(created);
        }
      }

      this.notifyDrivers();

      return {
        success: true,
        message: 'Documents processed successfully',
        data: result,
      };
    } catch (error) {
      console.error('Error updating/creating documents:', error);
      throw error;
    }
  }

  async notifyDrivers() {
    try {
      const activeDocTypes = await this.model.documentType
        .find({ status: 'ACTIVE', is_deleted: false })
        .select('_id name');

      if (!activeDocTypes || activeDocTypes.length === 0) {
        console.log('No active document types found.');
        return;
      }

      const requiredDocIds = activeDocTypes.map((doc) => doc._id.toString());

      const docIdNameMap = new Map(
        activeDocTypes.map((doc) => [doc._id.toString(), doc.name]),
      );

      const driversWithMissingDocs = await this.model.drivers.aggregate([
        {
          $match: {
            is_active: true,
            is_block: false,
            is_deleted: false,
            is_email_verify: true,
          },
        },
        {
          $addFields: {
            existingDocTypeIds: {
              $map: {
                input: { $ifNull: ['$documents', []] },
                as: 'doc',
                in: { $toString: '$$doc.type_id' },
              },
            },
          },
        },
        {
          $addFields: {
            missingDocTypes: {
              $setDifference: [requiredDocIds, '$existingDocTypeIds'],
            },
          },
        },
        {
          $match: {
            $expr: {
              $gt: [{ $size: { $ifNull: ['$missingDocTypes', []] } }, 0],
            }, // ensure array
          },
        },
        {
          $project: {
            email: 1,
            name: 1,
            missingDocTypes: 1,
          },
        },
      ]);

      if (!driversWithMissingDocs || driversWithMissingDocs.length === 0) {
        console.log('No drivers with missing documents.');
        return;
      }

      const enrichedDrivers = driversWithMissingDocs.map((driver) => ({
        ...driver,
        missingDocTypes: (driver.missingDocTypes || []).map(
          (id: string) => docIdNameMap.get(id) || id,
        ),
      }));

      await this.sendEmailsInBatches(enrichedDrivers, 10);

      console.log('✅ All notifications processed.');
    } catch (error) {
      console.error(
        '❌ Error while notifying drivers about docs update policy:',
        error,
      );
    }
  }

  // private async sendEmailsInBatches(
  //   drivers: { email: string; missingDocTypes: string[], name: string }[],
  //   batchSize: number,
  // ) {

  //   let file_path = path.join(
  //     __dirname,
  //     '../../dist/email-template/missing-docs.hbs',
  //   );
  //   let html = fs.readFileSync(file_path, { encoding: 'utf-8' });
  //   const template = Handlebars.compile(html);

  //   for (let i = 0; i < drivers.length; i += batchSize) {

  //     const batch = drivers.slice(i, i + batchSize);

  //     const emailPromises = batch.map(driver => {
  //       const data = {
  //         name: driver?.name,
  //         missingDocs: driver?.missingDocTypes
  //       };
  //       const htmlToSend = template(data);
  //       let mailData = {
  //         to: driver?.email,
  //         subject: `Attention : Documents policy changed !! Upload the required documents within 24 hours.`,
  //         html: htmlToSend,
  //       };

  //       return await this.commonService.sendmail(
  //         mailData.to,
  //         mailData.subject,
  //         null,
  //         mailData.html,
  //       );

  //     });

  //     await Promise.all(emailPromises);

  //     console.log(`📩 Sent batch ${i / batchSize + 1}`);

  //   }

  // }

  private async sendEmailsInBatches(
    drivers: { email: string; missingDocTypes: string[]; name: string }[],
    batchSize: number,
  ) {
    const template = await this.model.EmailTemplateModel.findOne({
      name: 'missing-docs',
    });

    for (let i = 0; i < drivers.length; i += batchSize) {
      const batch = drivers.slice(i, i + batchSize);

      const emailPromises = batch.map((driver) => {
        const language = this.commonService.getUserLanguage(null, driver);
        const content = template[language] || template.english;

        const compiledTemplate = Handlebars.compile(content.body);
        const htmlToSend = compiledTemplate({
          name: driver.name,
          missingDocs: driver.missingDocTypes,
        });

        return this.commonService.sendmail(
          driver.email,
          content.subject ||
          'Attention : Documents policy changed !! Upload the required documents within 24 hours.',
          null,
          htmlToSend,
        );
      });

      await Promise.all(emailPromises);
    }
  }
}
