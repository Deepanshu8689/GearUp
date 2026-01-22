import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { CompanyClientService } from './company-client-service';
import { CreateCompanyClientDto, ListCompanyRiderDto, UpdateClientStatusDto } from '../dto/update-company.dto';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { query } from 'express';
import { AuthGuard } from 'src/auth/guard/auth.guard';
// import { UpdateCompanyClientDto } from './dto/update-company-client.dto';
// import { UpdateClientStatusDto } from './dto/status.dto';

@ApiTags('Company Client')
@ApiBearerAuth('authorization')
@UseGuards(AuthGuard)
@Controller('company/client')
export class CompanyClientController {
    constructor(private readonly service: CompanyClientService) { }

    @Post()
    create(@Body() dto: CreateCompanyClientDto, @Req() req) {
        return this.service.create(dto, req.user._id);
    }

    @Patch(':id')
    update(@Param('id') id: string, @Body() dto: CreateCompanyClientDto, @Req() req) {
        return this.service.update(id, dto, req.user._id);
    }

    @Get()
    list(
        @Req() req,
        @Query() dto: ListCompanyRiderDto,
    ) {
        return this.service.list(req.user._id, dto);
    }

    @Get(':id')
    getClientById(@Param('id') id: string, @Req() req) {
        return this.service.getClientById(id);
    }

    @Patch(':id/status')
    changeStatus(@Param('id') id: string, @Body() dto: UpdateClientStatusDto, @Req() req) {
        return this.service.changeStatus(id, dto.status, req.user._id);
    }

    @Delete(':id')
    delete(@Param('id') id: string, @Req() req) {
        return this.service.delete(id, req.user._id);
    }
}
