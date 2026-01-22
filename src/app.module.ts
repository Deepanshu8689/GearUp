import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DbModule } from './db/db.module';
import { ConfigModule } from '@nestjs/config';
import { CustomerModule } from './customer/customer.module';
import { AuthModule } from './auth/auth.module';
import { CommonModule } from './common/common.module';
import { DriverModule } from './driver/driver.module';
import { VehicleModule } from './vehicle/vehicle.module';
import { CouponModule } from './coupon/coupon.module';
import { AdminModule } from './admin/admin.module';
import { BookingModule } from './booking/booking.module';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { RolesGuard } from './auth/guard/role.guard';
import { ScheduleModule } from '@nestjs/schedule';
import { CronjobService } from './cronjob/cronjob.service';
import { ReviewModule } from './review/review.module';
import { EarningModule } from './earning/earning.module';
import { ChatModule } from './chat/chat.module';
import { PaymentModule } from './payment/payment.module';
import { CardModule } from './card/card.module';
import { WalletModule } from './wallet/wallet.module';
import { BankModule } from './bank/bank.module';
import { SurchargeModule } from './surcharge/surcharge.module';
import { StaffModule } from './staff/staff.module';
import { ComplaintModule } from './complaint/complaint.module';
import { ContactusModule } from './contactus/contactus.module';
import { FaqModule } from './faq/faq.module';
import { ContentPageModule } from './content-page/content-page.module';
import { ConfigurationModule } from './configuration/configuration.module';
import { DocumentsTypeService } from './documents-type/documents-type.service';
import { DocumentsTypeController } from './documents-type/documents-type.controller';
import { DocumentsTypeModule } from './documents-type/documents-type.module';
import { SeedModule } from './seed/seed.module';
import { RefralsModule } from './refrals/refrals.module';
import { ActivityModule } from './activity/activity.module';
import { ServiceAreaModule } from './service-area/service-area.module';
import { BannersModule } from './banners/banners.module';
import { PassModule } from './pass/pass.module';
import { ServiceLocationModule } from './service-location/service-location.module';
import { PayoutSubscriptionModule } from './payout-subscription/payout-subscription.module';
import { FleetModule } from './fleet/fleet.module';
import { CompanyModule } from './company/company.module';
import { DriverCustomerBackupModule } from './driver-customer-backup/driver-customer-backup.module';
import { FleetPassModule } from './fleet-pass/fleet-pass.module';
import { EmailTemplateModule } from './email-template/email-template.module';
import { NotificationTemplateModule } from './notification-template/notification-template.module';
import { AgentModule } from './agent/agent.module';
import { ManageManufactureModule } from './manage-manufacture/manage-manufacture.module';
import { EmailTemplateService } from './email-template/email-template.service';
import { NotificationTemplateService } from './notification-template/notification-template.service';

@Module({
  imports: [
    DbModule,
    SeedModule,
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ScheduleModule.forRoot(),
    AuthModule,
    AdminModule,
    CustomerModule,
    CommonModule,
    DriverModule,
    VehicleModule,
    CouponModule,
    BookingModule,
    ReviewModule,
    EarningModule,
    ChatModule,
    PaymentModule,
    CardModule,
    WalletModule,
    BankModule,
    SurchargeModule,
    StaffModule,
    ComplaintModule,
    ContactusModule,
    FaqModule,
    ContentPageModule,
    ConfigurationModule,
    DocumentsTypeModule,
    RefralsModule,
    ActivityModule,
    ServiceAreaModule,
    BannersModule,
    PassModule,
    ServiceLocationModule,
    PayoutSubscriptionModule,
    FleetModule,
    CompanyModule,
    DriverCustomerBackupModule,
    FleetPassModule,
    EmailTemplateModule,
    NotificationTemplateModule,
    AgentModule,
    ManageManufactureModule,
  ],
  controllers: [AppController, DocumentsTypeController],
  providers: [
    AppService,
    CronjobService,
    Reflector,
    EmailTemplateService,
    NotificationTemplateService,
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    DocumentsTypeService,
  ],
  exports: [AppService],
})
export class AppModule {}
