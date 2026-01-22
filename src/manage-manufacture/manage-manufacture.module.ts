import { Module } from '@nestjs/common';
import { ManageManufactureService } from './manage-manufacture.service';
import { ManageManufactureController } from './manage-manufacture.controller';

@Module({
  controllers: [ManageManufactureController],
  providers: [ManageManufactureService],
})
export class ManageManufactureModule {}
