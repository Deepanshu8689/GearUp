import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Patch,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import {
    BlockUnblockRiderDto,
    CreateCompanyRiderDto,
    ListCompanyRiderDto,
    UpdateCompanyRiderDto,
} from '../dto/update-company.dto';
import { CompanyRiderService } from './company-rider-service';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

@ApiTags('Company Rider')
@ApiBearerAuth('authorization')
@UseGuards(AuthGuard)
@Controller('company/rider')
export class CompanyRiderController {
    constructor(private readonly riderService: CompanyRiderService) { }

    @Post()
    async createCompanyRider(@Req() req, @Body() body: CreateCompanyRiderDto) {
        return this.riderService.createCompanyRider(req, body);
    }

    @Patch(':id')
    async updateCompanyRider(
        @Param('id') id: string,
        @Body() body: UpdateCompanyRiderDto,
    ) {
        return this.riderService.updateCompanyRider(id, body);
    }

    @Get()
    async getCompanyRiderList(@Req() req, @Query() query: ListCompanyRiderDto) {
        return this.riderService.getCompanyRiderList(req, query);
    }

    @Get(':id')
    getRiderById(@Param('id') id: string, @Req() req) {
        return this.riderService.getRiderById(id);
    }

    @Patch('block-unblock/:id')
    async blockUnblock(
        @Param('id') id: string,
        @Body() body: BlockUnblockRiderDto,
    ) {
        return this.riderService.blockUnblockCompanyRider(id, body);
    }

    @Delete(':id')
    async deleteRider(@Param('id') id: string, @Req() req) {
        return this.riderService.deleteCompanyRider(id, req);
    }
}
