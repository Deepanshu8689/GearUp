import { Module } from '@nestjs/common';
import { DriverCustomerBackupService } from './driver-customer-backup.service';
import { DriverCustomerBackupController } from './driver-customer-backup.controller';
import { DbModule } from 'src/db/db.module';

@Module({
	imports: [DbModule],
	providers: [DriverCustomerBackupService],
	controllers: [DriverCustomerBackupController],
	exports: [DriverCustomerBackupService]	
})
export class DriverCustomerBackupModule { }
