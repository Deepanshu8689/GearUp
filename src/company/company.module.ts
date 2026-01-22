import { Module } from '@nestjs/common';
import { CompanyService } from './company.service';
import { CompanyController } from './company.controller';
import { CompanyClientService } from './client/company-client-service';
import { CompanyClientController } from './client/company-client.controller';
import { CompanyRiderController } from './rider/company-rider.controller';
import { CompanyRiderService } from './rider/company-rider-service';
import { CommonModule } from 'src/common/common.module';

@Module({
  imports: [CommonModule],
  controllers: [CompanyController, CompanyClientController, CompanyRiderController],
  providers: [CompanyService, CompanyClientService, CompanyRiderService],
})
export class CompanyModule { }
