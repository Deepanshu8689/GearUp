import { Injectable } from '@nestjs/common';
import { seedDocumentData } from './seeds/document.seed';
import { DbService } from 'src/db/db.service';
import { createAdmin } from './seeds/admin.seed';

@Injectable()
export class SeedService {
    constructor(
        private readonly Model: DbService,
    ) { }

    async onModuleInit() {
        await this.seed();
    }

    async seed() {
        // await createAdmin(this.Model)
        // const admin = await this.Model.admin.findOne(
        //   { superAdmin: true, is_deleted: false },
        // );
        // await seedDocumentData(this.Model.documentType, null as any as string);
    }
}
