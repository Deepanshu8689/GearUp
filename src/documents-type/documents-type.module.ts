import { Module } from '@nestjs/common';
import { DocumentsTypeController } from './documents-type.controller';
import { DocumentsTypeService } from './documents-type.service';
import { DbModule } from 'src/db/db.module';
import { CommonModule } from 'src/common/common.module';

@Module({
    imports:[DbModule,CommonModule],
    providers: [DocumentsTypeService],
    controllers: [DocumentsTypeController],
})
export class DocumentsTypeModule {}
