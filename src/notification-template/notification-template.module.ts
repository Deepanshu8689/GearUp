import { Module } from '@nestjs/common';
import { NotificationTemplateController } from './notification-template.controller';
import { NotificationTemplateService } from './notification-template.service';
import { DbModule } from 'src/db/db.module';

@Module({
  imports: [DbModule],
  controllers: [NotificationTemplateController],
  providers: [NotificationTemplateService]
})
export class NotificationTemplateModule { }
