import { Controller, Get } from '@nestjs/common';
import { DriverCustomerBackupService } from './driver-customer-backup.service';

@Controller('driver-customer-backup')
export class DriverCustomerBackupController {

	constructor(
		private readonly backupService: DriverCustomerBackupService
	) { }


	// @Get('/run')
	// async runBackup() {
	// 	console.log('run backup');
	// 	return await this.backupService.runBackup();
	// }
	// @Get('/driver/run')
	// async runDriverBackup() {
	// 	console.log('run driver backup');
	// 	return await this.backupService.runDriverBackup();
	// }

}
