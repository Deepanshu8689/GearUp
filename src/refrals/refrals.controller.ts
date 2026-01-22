import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UseGuards, Req } from '@nestjs/common';
import { RefralsService } from './refrals.service';
import { AdminRefHistory, CreateReferralConfigDto, PaginationAdminListDto, PaginationDto } from './dto/create-refral.dto';
import { Roles } from 'src/auth/decorators/role.decorators';
import { UsersType } from 'src/auth/role/user.role';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('referrals')
@Controller('referrals')
export class RefralsController {
    
    constructor(private readonly refralsService: RefralsService) { }

    @Roles(UsersType.admin, UsersType.Staff)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiOperation({ summary: 'admin create refrals' })
    @ApiBearerAuth('authorization')
    @Post()
    create(@Body() createRefralDto: CreateReferralConfigDto) {
        return this.refralsService.create(createRefralDto);
    }

    @Roles(UsersType.admin, UsersType.Staff)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiOperation({ summary: 'admin find refrals' })
    @ApiBearerAuth('authorization')
    @Get()
    findAll(@Query() query: PaginationAdminListDto) {
        return this.refralsService.findAll(query);
    }

    @ApiBearerAuth('authorization')
    @UseGuards(AuthGuard, RolesGuard)
    @ApiOperation({ summary: 'user and drivers referal history.' })
    @Get("history")
    fetchRefralHistory(@Query() body: PaginationDto, @Req() req) {
        return this.refralsService.fetchReferrals(req.payload.user_id, req.payload.scope, body);
    }

    @Roles(UsersType.admin, UsersType.Staff)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiOperation({ summary: 'admin drivers and customers refrals history' })
    @ApiBearerAuth('authorization')
    @Get("admin/history")
    fetchRefralHistoryForAdmin(@Query() body: AdminRefHistory) {
        return this.refralsService.fetchReferrals(body._id, body.scope, body);
    }

    @Roles(UsersType.admin, UsersType.Staff)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiOperation({ summary: 'admin find one refrals' })
    @ApiBearerAuth('authorization')
    @Get(':_id')
    findOne(@Param('_id') _id: string) {
        return this.refralsService.findOne(_id);
    }

    @Roles(UsersType.admin, UsersType.Staff)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiOperation({ summary: 'admin update refrals' })
    @ApiBearerAuth('authorization')
    @Patch(':id')
    update(@Param('id') id: string) {
        return this.refralsService.setActive(id);
    }

}
