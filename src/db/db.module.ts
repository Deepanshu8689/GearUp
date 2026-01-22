import { Global, Module } from '@nestjs/common';
import { DbService } from './db.service';

import { MongooseModule, Schema } from '@nestjs/mongoose';
import { config } from 'dotenv';
import { Customers, CustomersModel } from 'src/customer/schema/customer.schema';
import { Sessions, SessionsModel } from 'src/customer/schema/session.schema';
import { Drivers, DriversModel } from 'src/driver/schema/driver.schema';
import {
  VehiclesPricesModel,
  VehiclesPrices,
} from 'src/vehicle/schema/vehicle.schema';

import { Coupons, CouponsModel } from 'src/coupon/schema/coupon.schema';
import { Admin, AdminModel } from 'src/admin/schema/admin.schema';
import {
  Vehicle_details,
  Vehicle_detailsModel,
} from 'src/driver/schema/vehicle-detail.schema';
import {
  DocumentsDetails,
  DocumentsDetailsModel,
} from 'src/driver/schema/documents-details.schema';
import {
  Customer_Address,
  Customer_AddressModel,
} from 'src/customer/schema/customer.address.schema';
import { Booking, BookingModel } from 'src/booking/schema/booking.schema';
import {
  Booking_notifications,
  Booking_notificationsModel,
} from 'src/booking/schema/booking-notification.schema';
import {
  Declined_bookings,
  Declined_bookingsModel,
} from 'src/booking/schema/declined-bookings.schema';
import { Reviews, ReviewsModel } from 'src/review/schema/reviews.schema';
import {
  DriverEarnings,
  DriverEarningsModel,
} from 'src/earning/schema/driver-earnings.schema';
import { ChatModule } from 'src/chat/chat.module';
import { Chats, ChatsModel } from 'src/chat/schema/chat.schema';
import {
  Connections,
  ConnectionsModel,
} from 'src/chat/schema/connection.schema';
import { Payments, PaymentsModel } from 'src/payment/schema/payment.schema';
import { Cards, CardsModel } from 'src/card/schema/cards.schema';
import { Wallets, WalletsModel } from 'src/wallet/schema/wallet.schema';
import { Banks, BanksModel } from 'src/bank/schema/bank.schema';
import { Languages, LanguagesModel } from 'src/admin/schema/language.schema';
import {
  SurchargeDates,
  SurchargeDatesModel,
} from 'src/surcharge/schema/surcharge-dates.schema';
import {
  Vehicle_types,
  Vehicle_typesModel,
} from 'src/vehicle/schema/vehicle-type.schema';
import {
  Complaints,
  ComplaintsModel,
} from 'src/complaint/schema/complaint.schema';
import {
  Contactus,
  ContactusModel,
} from 'src/contactus/schema/contactus.schema';
import { Faqs, FaqsModel } from 'src/faq/schema/faq.schema';
import { Pages, PagesModel } from 'src/content-page/schema/page.schema';
import {
  AppConfiguration,
  AppConfigurationModel,
} from 'src/configuration/schema/app-configuration.schema';
import {
  DocsUpdateHistory,
  DocsUpdateHistoryModel,
} from 'src/driver/schema/docs-update-history';
import { Tax, TaxModel } from 'src/payment/schema/tax.schema';
import {
  SurchargeHistory,
  SurchargeHistoryModel,
} from 'src/surcharge/schema/surcharge-history.schema';
import {
  DriverPayoutHistory,
  DriverPayoutHistoryModel,
} from 'src/driver/schema/driver-payout-history.schema';
import {
  DocumentTypeModel,
  DocumentTypes,
} from 'src/documents-type/schema/document-type.schema';
import { Refrals, RefralsModel } from 'src/refrals/schema/refral.schema';
import { Activity, ActivityModel } from 'src/activity/activity-Schema';
import { ServiceArea, ServiceAreaSchema } from 'src/service-area/schema/services-area.schema';
import { Banners, BannersSchema } from 'src/banners/schema/banners.schema';
import { DriverLocationLogs, DriverLocationLogsModel } from 'src/driver/schema/location-logs.schema';
import { PassType, PassTypeModel } from 'src/pass/schema/PassType.schema';
import { UserPass, UserPassModel } from 'src/pass/schema/UserPass.schema';
import { ServiceLocations, ServiceLocationSchema } from 'src/service-location/schema/services-area.schema';
import { DriverSubscription, DriverSubscriptionModel } from 'src/payout-subscription/schema/DriverSubscription.schema';
import { Subscription, SubscriptionModel } from 'src/payout-subscription/schema/Subscription.schema';
import { ServiceAreaPricing, ServiceAreaPricingModel } from 'src/vehicle/schema/service-area-pricing.schema';
import { backup, backupSchema } from 'src/common/schema/backup-schema';
import { Fleet, FleetModel } from 'src/fleet/schema/fleet.schema';
import { VehicleAssignment, VehicleAssignmentModel } from 'src/vehicle/schema/vehicle-assignment.schema';
import { Company, CompanySchema } from 'src/company/schema/company.schema';
import { CompanyRider, CompanyRiderSchema } from 'src/company/schema/rider.detail.schema';
import { CompanyClient, CompanyClientSchema } from 'src/company/schema/company.client.schema';
import { CustomersBackup, CustomersBackupModel } from 'src/driver-customer-backup/schema/customerBackup.schema';
import { DriversBackup, DriversBackupModel } from 'src/driver-customer-backup/schema/driverBackup.schema';
import { EmailTemplates, EmailTemplatesModel } from 'src/email-template/schema/emailtemplate.schema';
import { FleetSubscription, FleetSubscriptionModel } from 'src/fleet-pass/schema/FleetSubscription.schema';
import { FleetPass, FleetPassModel } from 'src/fleet-pass/schema/FleetPass.schema';
import { NotificationTemplate, NotificationTemplateSchema } from 'src/notification-template/schema/notification-template.schema';
import { Invoice, InvoiceSchema } from 'src/company/schema/invoice.schema';
import { Agent, AgentModel } from 'src/agent/schema/agent.schema';
import { AgentCustomer, AgentCustomerModel } from 'src/agent/schema/agent-customer.schema';
import { ManageManufacture, ManageManufactureSchema } from 'src/manage-manufacture/schema/manage-manufacture.schema';
import { Scanner, ScannersModel } from 'src/bank/schema/scanner.schema';

config();
@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: () => ({
        uri: process.env.DB_URL,
      }),
    }),
    MongooseModule.forFeature([
      { name: Customers.name, schema: CustomersModel },
      { name: Sessions.name, schema: SessionsModel },
      { name: Drivers.name, schema: DriversModel },
      { name: VehiclesPrices.name, schema: VehiclesPricesModel },
      { name: ServiceAreaPricing.name, schema: ServiceAreaPricingModel },
      { name: Vehicle_types.name, schema: Vehicle_typesModel },
      { name: Coupons.name, schema: CouponsModel },
      { name: Admin.name, schema: AdminModel },
      { name: Fleet.name, schema: FleetModel },
      { name: Vehicle_details.name, schema: Vehicle_detailsModel },
      { name: VehicleAssignment.name, schema: VehicleAssignmentModel },
      { name: DocumentsDetails.name, schema: DocumentsDetailsModel },
      { name: Customer_Address.name, schema: Customer_AddressModel },
      { name: Booking.name, schema: BookingModel },
      { name: Booking_notifications.name, schema: Booking_notificationsModel },
      { name: Declined_bookings.name, schema: Declined_bookingsModel },
      { name: Reviews.name, schema: ReviewsModel },
      { name: DriverEarnings.name, schema: DriverEarningsModel },
      { name: Chats.name, schema: ChatsModel },
      { name: Connections.name, schema: ConnectionsModel },
      { name: Payments.name, schema: PaymentsModel },
      { name: Cards.name, schema: CardsModel },
      { name: Wallets.name, schema: WalletsModel },
      { name: Banks.name, schema: BanksModel },
      { name: Languages.name, schema: LanguagesModel },
      { name: SurchargeDates.name, schema: SurchargeDatesModel },
      { name: Complaints.name, schema: ComplaintsModel },
      { name: Contactus.name, schema: ContactusModel },
      { name: Faqs.name, schema: FaqsModel },
      { name: Pages.name, schema: PagesModel },
      { name: AppConfiguration.name, schema: AppConfigurationModel },
      { name: DocsUpdateHistory.name, schema: DocsUpdateHistoryModel },
      { name: Tax.name, schema: TaxModel },
      { name: SurchargeHistory.name, schema: SurchargeHistoryModel },
      { name: DriverPayoutHistory.name, schema: DriverPayoutHistoryModel },
      { name: DocumentTypes.name, schema: DocumentTypeModel },
      { name: Activity.name, schema: ActivityModel },
      { name: ServiceArea.name, schema: ServiceAreaSchema },
      { name: 'refrals', schema: RefralsModel },
      { name: Banners.name, schema: BannersSchema },
      { name: DriverLocationLogs.name, schema: DriverLocationLogsModel },
      { name: PassType.name, schema: PassTypeModel },
      { name: UserPass.name, schema: UserPassModel },
      { name: ServiceLocations.name, schema: ServiceLocationSchema },
      { name: DriverSubscription.name, schema: DriverSubscriptionModel },
      { name: Subscription.name, schema: SubscriptionModel },
      { name: FleetSubscription.name, schema: FleetSubscriptionModel },
      { name: FleetPass.name, schema: FleetPassModel },
      { name: backup.name, schema: backupSchema },
      { name: Company.name, schema: CompanySchema },
      { name: CompanyRider.name, schema: CompanyRiderSchema },
      { name: CompanyClient.name, schema: CompanyClientSchema },
      { name: CustomersBackup.name, schema: CustomersBackupModel },
      { name: DriversBackup.name, schema: DriversBackupModel },
      { name: EmailTemplates.name, schema: EmailTemplatesModel },
      { name: NotificationTemplate.name, schema: NotificationTemplateSchema },
      { name: Invoice.name, schema: InvoiceSchema },
      { name: Agent.name, schema: AgentModel },
      { name: AgentCustomer.name, schema: AgentCustomerModel },
      { name: ManageManufacture.name, schema: ManageManufactureSchema },
      { name: Scanner.name, schema: ScannersModel },
    ]),
  ],
  providers: [DbService],
  exports: [DbService],
})
export class DbModule { }
