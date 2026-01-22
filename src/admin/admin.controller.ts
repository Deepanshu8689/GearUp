import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Request, Put, Query } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminPasswordDto, AdminPayoutExportDto, ForgotPasswordDto, NotificationDto, SignInDto, UpdateTaxAmount } from './dto/admin.dto';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { Roles } from 'src/auth/decorators/role.decorators';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';
import { EditvehicleDetailDto, vehicleDetailDto } from 'src/fleet/dto/fleet.dto';
import { PaginationDto } from 'src/fleet-pass/dto/create-payout-subscription.dto';


@Controller('admin')
@ApiTags('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) { }

  @ApiOperation({ summary: 'signin by admin' })
  @Post()
  create(@Body() signInDto: SignInDto) {
    return this.adminService.login(signInDto);
  }


  @Roles(UsersType.AdminStaff, UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'Fleet assign vehicle to driver.' })
  @Post('assign/vehicle')
  assignVehicleToDriver(@Body() body: any) {
    return this.adminService.assignVehicleToDriver(body);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'Fleet assign vehicle to driver.' })
  @Patch('assign/vehicle/:id')
  updateVehicleAssignment(@Body() body: any, @Param("id") id: string) {
    return this.adminService.updateVehicleAssignment(body, id);
  }

  @Roles(UsersType.AdminStaff, UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'Fleet unassign vehicle to driver.' })
  @Put('unassign/vehicle/:id')
  unAssignVehicleFromDriver(@Param("id") id: string) {
    return this.adminService.unAssignVehicleFromDriver(id);
  }

  @Roles(UsersType.AdminStaff, UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'Fleet assigned vehicle to driver.' })
  @Get('assigned/vehicle/:id')
  getAssignedDriversForVehicle(@Param("id") id: string) {
    return this.adminService.getAssignedDriversForVehicle(id);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'Fleet add vehicle.' })
  @Post('add-vehicle')
  AddVehicle(@Body() body: vehicleDetailDto) {
    return this.adminService.addVehicle(body);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Get('get-vehicles')
  getAllVehicles(@Query() dto: PaginationDto) {
    return this.adminService.getAllVehicles(dto);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Get('get-vehicle-details/:id')
  getVehicleDetails(@Param('id') id: string) {
    return this.adminService.getVehicleDetail(id);
  }


  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Patch('edit-vehicle')
  EditVehicle(@Body() body: EditvehicleDetailDto) {
    return this.adminService.editVehicle(body);
  }


  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get profile' })
  @ApiBearerAuth('authorization')
  @Get("profile")
  async getProfile(@Request() req) {
    return await this.adminService.get_admin_profile(req.payload);
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get profile' })
  @ApiBearerAuth('authorization')
  @Get("dashboard")
  async dashboard() {
    return await this.adminService.dashboard_count();
  }


  @Roles(UsersType.admin)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'sent notification' })
  @ApiBearerAuth('authorization')
  @Post("notifiation")
  async sent_notification(@Body() body: NotificationDto) {
    return await this.adminService.sent_notification(body);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'sent notification' })
  @ApiBearerAuth('authorization')
  @Put("change/password")
  async AdminChangePasword(@Request() req, @Body() body: AdminPasswordDto) {
    return await this.adminService.AdminChangePassword(body, req.payload.user_id);
  }



  @Roles(UsersType.admin)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'admin payout' })
  @ApiBearerAuth('authorization')
  @Get("payout")
  async AdminPayout(@Request() req, @Query('page') page: number, @Query('limit') limit: number) {
    return await this.adminService.AdminPayout(page, limit);
  }

  @Roles(UsersType.admin)
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.TAX)
  @ApiBearerAuth('authorization')
  @Put("update-tax")
  async UpdateTax(@Request() req: any, @Body() body: UpdateTaxAmount) {
    return await this.adminService.UpdateTax(body, req.payload.user_id, req?.headers?.timezone);
  }
  @Roles(UsersType.admin)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiBearerAuth('authorization')
  @Get("tax-transaction-history")
  async TaxTransactionHistory(@Query('page') page: number, @Query('limit') limit: number) {
    return await this.adminService.TaxTransactionHistory(page, limit);
  }

  @Roles(UsersType.admin)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiBearerAuth('authorization')
  @Get("export-tax-transaction")
  async ExportTaxTransactionHistory(@Query() query: AdminPayoutExportDto) {
    return await this.adminService.ExportTaxTransactionHistory(query);
  }


  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.TAX)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiBearerAuth('authorization')
  @Get("total-tax-detail")
  async taxDetail(@Request() req) {
    return await this.adminService.total_tax_amount(req.payload.user_id);
  }


  @Roles(UsersType.admin)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiBearerAuth('authorization')
  @Get("pay-to-App-list")
  async pay_to_driver_list(@Request() req, @Query('page') page: number, @Query('limit') limit: number) {
    return await this.adminService.PayToAppList(page, limit);
  }


  @Roles(UsersType.admin, UsersType.Staff)
  // @RequirePermissions(StaffRoles.all)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'admin payout' })
  @ApiBearerAuth('authorization')
  @Get("payout/export")
  async AdminPayoutExport(@Request() req, @Query() body: AdminPayoutExportDto) {
    return await this.adminService.AdminPayoutExport(body);
  }

  @Patch("forgot-password")
  async forgotPassword(@Body() body: ForgotPasswordDto) {
    return await this.adminService.forgotPassword(body);
  }

}

