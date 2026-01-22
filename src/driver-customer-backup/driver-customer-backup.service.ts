import { Injectable, HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import * as moment from 'moment';
import { DbService } from 'src/db/db.service';

@Injectable()
export class DriverCustomerBackupService {

	constructor(private readonly db: DbService) { }

	getLastSunday() {
		try {
			return moment().utc().startOf('week').subtract(1, 'week').valueOf();
		} catch (e) {
			throw new HttpException("Error calculating last Sunday", HttpStatus.INTERNAL_SERVER_ERROR);
		}
	}

	getThisSunday() {
		try {
			return moment().utc().endOf('week').valueOf();
		} catch (e) {
			throw new HttpException("Error calculating this Sunday", HttpStatus.INTERNAL_SERVER_ERROR);
		}
	}

	normalizeCustomerData(customer: any) {
		try {
			if (customer.gender) {
				customer.gender = customer.gender.toString().toLowerCase();
			}

			if (!customer.created_at) {
				customer.created_at = moment().utc().valueOf();
			}

			if (!customer.updated_at) {
				customer.updated_at = customer.created_at;
			}

			return customer;
		} catch (e) {
			console.error("Normalization error:", e);
			return customer;
		}
	}

	normalizeDriver(d: any) {
		try {
			if (d.gender) {
				d.gender = d.gender.toString().toLowerCase();
			}

			if (d.driver_service_type) {
				d.driver_service_type = d.driver_service_type.toString().toLowerCase();
			}

			if (d.status) d.status = d.status.toString().toLowerCase();
			if (d.ride_status) d.ride_status = d.ride_status.toString().toLowerCase();


			if (!d.created_at) d.created_at = moment().utc().valueOf();
			if (!d.updated_at) d.updated_at = d.created_at;

			if (!Array.isArray(d.documents)) {
				d.documents = [];
			}

			if (!Array.isArray(d.way_points)) {
				d.way_points = [];
			}

			return d;

		} catch (err) {
			console.error("Driver normalization failed:", err);
			return d;
		}
	}



	async backupAllCustomers() {
		try {
			let customers = await this.db.customers.find({
				$or: [
					// ACTIVE
					{ is_active: true, is_block: false, is_deleted: false, is_email_verify: true },
					{ is_block: true, is_deleted: false },
					{ is_deleted: true }
				]
			}
			).lean();

			if (!customers || customers.length === 0) {
				throw new NotFoundException("No customers exist to backup");
			}

			customers = customers.map(c => this.normalizeCustomerData(c));

			const inserted = await this.db.CustomersBackupModel.insertMany(customers, { ordered: false });

			// const insertedIds = inserted.map(doc => doc._id);
			// await this.db.customers.deleteMany({ _id: { $in: insertedIds } });

			return {
				message: "Full customer backup completed",
				inserted: inserted.length,
				// deleted: insertedIds.length
			};

		} catch (err) {
			console.error("Full backup error:", err);
			throw new HttpException("Customer full backup failed", HttpStatus.INTERNAL_SERVER_ERROR);
		}
	}



	async backupWeeklyCustomers() {
		try {
			const start = this.getLastSunday();
			const end = this.getThisSunday();

			let customers = await this.db.customers.find({
				updated_at: { $gte: start, $lte: end },
				$or: [
					{ is_active: true, is_block: false, is_deleted: false, is_email_verify: true },
					{ is_block: true, is_deleted: false },
					{ is_deleted: true }
				]
			}).lean();

			if (!customers || customers.length === 0) {
				return { message: "No updated customers found this week", count: 0 };
			}

			customers = customers.map(c => this.normalizeCustomerData(c));

			const inserted = await this.db.CustomersBackupModel.insertMany(customers, { ordered: false });

			// const insertedIds = inserted.map(doc => doc._id);
			// await this.db.customers.deleteMany({ _id: { $in: insertedIds } });

			return {
				message: "Weekly customer backup completed",
				inserted: inserted.length,
				// deleted: insertedIds.length,
				range: { start, end }
			};

		} catch (err) {
			console.error("Weekly backup error:", err);
			throw new HttpException("Weekly customer backup failed", HttpStatus.INTERNAL_SERVER_ERROR);
		}
	}



	async runBackup() {
		try {
			const count = await this.db.CustomersBackupModel.countDocuments();

			// first time → full backup
			if (count === 0) {
				return this.backupAllCustomers();
			}

			// subsequent → weekly
			return this.backupWeeklyCustomers();

		} catch (e) {
			console.error("runBackup error:", e);
			throw new HttpException("Backup process failed", HttpStatus.INTERNAL_SERVER_ERROR);
		}
	}






	async backupAllDrivers() {
		try {

			// Only fetch inactive / blocked / deleted drivers
			let drivers = await this.db.drivers.find({
				$or: [
					
					{ is_active: true, is_approved: true, is_deleted: false, is_block: false },
					{ is_active: false, is_approved: false, is_deleted: false, is_block: false },
					{ is_block: true },
					{ is_deleted: true }
				]
			}).lean();

			if (!drivers.length) {
				return { message: "No non-active/blocked/deleted drivers found", count: 0 };
			}

			drivers = drivers.map(d => this.normalizeDriver(d));

			// Insert into backup
			const inserted = await this.db.DriversBackupModel.insertMany(drivers, { ordered: false });


			// const insertedIds = inserted.map(doc => doc._id.toString());
			// await this.db.drivers.deleteMany({ _id: { $in: insertedIds } });

			return {
				message: "Driver full backup completed",
				inserted: inserted.length,
				// deleted: insertedIds.length
			};

		} catch (err) {
			console.error("Full driver backup error:", err);
			throw new HttpException("Driver full backup failed", HttpStatus.INTERNAL_SERVER_ERROR);
		}
	}




	async backupWeeklyDrivers() {
		try {
			const start = this.getLastSunday();
			const end = this.getThisSunday();

			let drivers = await this.db.drivers.find({
				updated_at: { $gte: start, $lte: end },
				$or: [
					{ is_active: true, is_approved: true, is_deleted: false, is_block: false },
					{ is_active: false, is_approved: false, is_deleted: false, is_block: false },
					{ is_block: true },
					{ is_deleted: true }
				]
			}).lean();

			if (!drivers.length) {
				return { message: "No inactive/blocked/deleted drivers updated this week", count: 0 };
			}

			drivers = drivers.map(d => this.normalizeDriver(d));

			const inserted = await this.db.DriversBackupModel.insertMany(drivers, { ordered: false });

			// const insertedIds = inserted.map(doc => doc._id.toString());

			// await this.db.drivers.deleteMany({ _id: { $in: insertedIds } });

			return {
				message: "Driver weekly backup completed",
				inserted: inserted.length,
				// deleted: insertedIds.length,
				range: { start, end }
			};

		} catch (err) {
			console.error("Driver weekly backup error:", err);
			throw new HttpException("Driver weekly backup failed", HttpStatus.INTERNAL_SERVER_ERROR);
		}
	}



	async runDriverBackup() {
		try {
			const count = await this.db.DriversBackupModel.countDocuments();

			if (count === 0) {
				return this.backupAllDrivers();
			}

			return this.backupWeeklyDrivers();

		} catch (err) {
			console.error("Driver backup run failed:", err);
			throw new HttpException("Driver backup process failed", HttpStatus.INTERNAL_SERVER_ERROR);
		}
	}
}
