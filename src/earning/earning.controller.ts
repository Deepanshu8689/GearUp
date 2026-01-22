import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Request, Query, Put, Response } from '@nestjs/common';
import { EarningService } from './earning.service';

import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { EarningDto, EarningStatusDto, ExportEarningDto, driverMakePaymentDto } from './dto/earning.dto';
import { Roles } from 'src/auth/decorators/role.decorators';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';

@Controller('earning')
@ApiTags('earning')
export class EarningController {
  constructor(private readonly earningService: EarningService) { }

  @Roles(UsersType.Fleet, UsersType.FleetStaff, UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'fleet or driver earnings ' })
  @Get()
  findAllFleetEarnings(@Query() status: EarningStatusDto, @Request() req) {
    return this.earningService.newEarningListing(req.payload.user_id, status, req.fleet_id);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver earnings ' })
  @Get("export")
  generatePayoutPdf(@Query() status: EarningStatusDto, @Request() req, @Response() res: any) {
    return this.earningService.generatePayoutPdf(res, req.payload.user_id, status);
  }

  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.EARNINGS)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Admin earnings ' })
  @Get("admin/listing")
  AdminfindAll(@Query() body: EarningDto, @Request() req) {
    return this.earningService.AdminEarningListing(body, req.fleet_id);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  // @RequirePermissions(StaffRoles.EARNINGS)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Fleet earnings ' })
  @Get("fleet/listing")
  FleetfindAll(@Query() body: EarningDto, @Request() req) {
    return this.earningService.AdminEarningListing(body, req.fleet_id);
  }

  @Roles(UsersType.admin, UsersType.Fleet, UsersType.FleetStaff)
  @RequirePermissions(StaffRoles.EARNINGS)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Admin earnings export ' })
  @Get("export/earning")
  export_earning(@Query() body: ExportEarningDto, @Request() req) {
    return this.earningService.export_earning(body, req.fleet_id);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'driver make pending payment ' })
  @Put("make/payment")
  driver_make_pending_payment(@Query() body: driverMakePaymentDto, @Request() req) {
    return this.earningService.driver_make_payment(body, req.payload.user_id);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'fleet make pending payment ' })
  @Put("fleet/make/payment")
  fleet_make_pending_payment(@Query() body: driverMakePaymentDto, @Request() req) {
    return this.earningService.fleet_make_payment(body, req.fleet_id);
  }


  // @Roles(UsersType.Driver)
  //   @ApiBearerAuth('authorization')
  //   @UseGuards(AuthGuard,RolesGuard)
  //   @ApiOperation({ summary: 'Driver confirmed receiving cash or not' })
  //   @Post('recieved-the-cash/:id')
  //   create(@Param('id') id:string) {
  //     return this.earningService.create(id);
  // }

}

