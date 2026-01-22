import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BookingService } from 'src/booking/booking.service';
import { CommonService } from 'src/common/common.service';
import { BillingDuration } from 'src/company/schema/company.schema';
import { DbService } from 'src/db/db.service';
import { DriverCustomerBackupService } from 'src/driver-customer-backup/driver-customer-backup.service';
import { DriverService } from 'src/driver/driver.service';
import { fleetPassService } from 'src/fleet-pass/fleet-pass.service';
import { PassService } from 'src/pass/pass.service';
import { PaymentService } from 'src/payment/payment.service';
import { PayoutSubscriptionService } from 'src/payout-subscription/payout-subscription.service';

@Injectable()
export class CronjobService {
	constructor(
		private readonly bookingService: BookingService,
		private readonly paymentService: PaymentService,
		private readonly driverService: DriverService,
		private readonly model: DbService,
		private readonly passService: PassService,
		private readonly commonservice: CommonService,
		private readonly subscriptionService: PayoutSubscriptionService,
		private readonly DriverCustomerBackupservice: DriverCustomerBackupService,
		private readonly fleetPassService: fleetPassService,
	) { }

	// // @Cron('0 0 12 * * *') // for every day at 12:00 AM for test only

	@Cron('0 12 * * 0') // Runs every Sunday at 12:00 noon
	async runWeeklyBackup() {
		try {
			console.log(' Weekly backup cron started...');

			// Run Customer Backup
			const customerBackup = await this.DriverCustomerBackupservice.runBackup();
			console.log('customer Backup Completed:', customerBackup);

			// Run Driver Backup
			const driverBackup =
				await this.DriverCustomerBackupservice.runDriverBackup();
			console.log('Driver Backup Completed:', driverBackup);

			console.log('Weekly backup cron finished.');
		} catch (error) {
			console.error('Weekly backup cron failed:', error.message);
		}
	}

	@Cron(CronExpression.EVERY_10_SECONDS)
	async handleCron() {
		try {
			const response = await this.bookingService.scheduled_Booking_noti();
			console.log('Cron job running...');
		} catch (error) {
			console.error('Error occurred:', error.message);
		}
	}

	@Cron('*/30 * * * * *')
	async notifyAboutTimeLimitExceeded() {
		try {
			const response = await this.driverService.notifyAboutTimeLimitExceeded();

			console.log('Cron job running for hourly rental current bookings...');
		} catch (error) {
			console.error('Error occurred:', error.message);
		}
	}

	// @Cron('*/10 * * * * *')
	@Cron('0 11 * * 0')
	// @Cron(CronExpression?.EVERY_10_SECONDS)
	async handleCron2() {
		try {
			const response = await this.paymentService.transferMoney();

			console.log('Cron job running... for payouts');
		} catch (error) {
			console.error('Error occurred:', error.message);
		}
	}

	// fleet payout cron

	// @Cron('*/10 * * * * *')
	@Cron('0 11 * * 0')
	// @Cron(CronExpression?.EVERY_10_SECONDS)
	async handleFleetCron2() {
		try {
			const response = await this.paymentService.transferMoneyToFleet();

			console.log('Cron job running... for payouts fleet');
		} catch (error) {
			console.error('Error occurred:', error.message);
		}
	}

	@Cron('0 0 * * *')
	// @Cron('*/5 * * * *')
	// @Cron('*/10 * * * * *')
	async handleCron3() {
		try {
			const response = await this.driverService.check_Expiry_date(); // Added parentheses to call the method
			console.log('Cron job running...');
		} catch (error) {
			console.error('Error occurred:', error.message);
		}
	}

	@Cron('* * * * *')
	async handleCron4() {
		try {
			const response = await this.bookingService.WaitingChargeCron(); // Added parentheses to call the method
			console.log('Cron job running waiting charge...');
		} catch (error) {
			console.error('Error occurred:', error.message);
		}
	}

	@Cron('0 0 * * *')
	async handleBreakDistanceLogs() {
		try {
			const onlineDrivers = await this.model.drivers.find({ status: 'online' });
			for (const driver of onlineDrivers) {
				this.commonservice.updateDriverLocationLogs(driver?._id?.toString());
			}
		} catch (error) {
			console.error('Error occurred:', error.message);
		}
	}

	@Cron(CronExpression.EVERY_10_MINUTES)
	async deactivateDriversMissingDocs() {
		try {
			const activeDocTypes = await this.model.documentType.find(
				{ status: 'ACTIVE', is_deleted: false },
				'_id updatedAt',
			);

			if (!activeDocTypes.length) return;

			const allDocTypeIds = activeDocTypes.map((doc) => doc._id.toString());

			const latestUpdatedDoc: any = activeDocTypes.reduce(
				(latest: any, doc: any) =>
					!latest || doc.updatedAt > latest.updatedAt ? doc : latest,
			);
			const latestPolicyUpdate = new Date(latestUpdatedDoc.updatedAt);

			Logger.log(`[CRON] Latest policy update: ${latestPolicyUpdate}`);

			const now = new Date();
			const diffInHours =
				(now.getTime() - latestPolicyUpdate.getTime()) / (1000 * 60 * 60);

			Logger.log(`[CRON] Policy updated ${diffInHours.toFixed(2)} hours ago.`);

			// Check if less than 24 hours
			if (diffInHours < 24) {
				console.log(
					`[CRON] Policy updated ${diffInHours.toFixed(
						2,
					)} hours ago. Not deactivating yet.`,
				);
				return;
			}

			const drivers = await this.model.drivers.find({
				is_deleted: false,
				ride_status: 'free',
				set_up_profile: true,
				is_document_missing: false,
			});

			console.log('Drivers found for documents check:-', drivers);

			for (const driver of drivers) {
				const driverDocTypeIds = (driver.documents || []).map((doc) =>
					doc.type_id?.toString(),
				);

				// Check missing documents
				const isMissing = allDocTypeIds.some(
					(docId) => !driverDocTypeIds.includes(docId),
				);

				if (isMissing && driver.is_active !== false) {
					await this.model.drivers.updateOne(
						{ _id: driver._id },
						{
							$set: {
								is_active: false,
								is_approved: null,
								is_document_missing: true,
								status: 'offline',
							},
						},
					);

					console.log(
						`[CRON] Deactivated driver ${driver._id} — missing required documents after 2 minutes of policy update.`,
					);
				}
			}
		} catch (err) {
			console.error('[CRON] Error in deactivateDriversMissingDocs:', err);
		}
	}

	@Cron(CronExpression.EVERY_MINUTE)
	async updatePassExpiry() {
		try {
			const response = await this.passService.updatePassExpiry();
			console.log('Cron job running update pass expiry...');
		} catch (error) {
			console.error('Error occurred:', error.message);
		}
	}

	@Cron(CronExpression.EVERY_MINUTE)
	async updateSubscriptionExpiry() {
		try {
			const response =
				await this.subscriptionService.updateSubscriptionExpiry();
			console.log('Cron job running update subscription expiry...');
		} catch (error) {
			console.error('Error occurred:', error.message);
		}
	}

	@Cron(CronExpression.EVERY_MINUTE)
	async updateFleetSubscriptionExpiry() {
		try {
			const response = await this.fleetPassService.updateSubscriptionExpiry();
			console.log('Cron job running update subscription expiry...');
		} catch (error) {
			console.error('Error occurred:', error.message);
		}
	}

	@Cron('0 7 */2 * *') // Cron : Run at 7 am after 2 days
	async cron_backup() {
		await this.commonservice.backup_using_cron();
	}

	// Runs every Sun at noon
	@Cron('0 12 * * 0')
	async handleWeeklyPayout() {
		try {
			console.log('Running weekly payout calculation...');
			await this.commonservice.runPayouts(BillingDuration.WEEKLY);
		} catch (error) {
			console.log('error: ', error);
		}
	}

	// Runs on the 1st day of every month at noon
	@Cron(CronExpression.EVERY_1ST_DAY_OF_MONTH_AT_NOON)
	async handleMonthlyPayout() {
		try {
			console.log('Running monthly payout calculation...');
			await this.commonservice.runPayouts(BillingDuration.MONTHLY);
		} catch (error) {
			console.log('error: ', error);
		}
	}
}
