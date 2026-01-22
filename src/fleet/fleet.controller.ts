import { Body, Controller, Get, Post, UseGuards, Request, Patch, Query, Param, Put } from '@nestjs/common';
import { FleetService } from './fleet.service';
import { AcceptOrRejectBookingDto, AddDriverDto, EditEmailPhoneDto, EditvehicleDetailDto, ForgotPasswordDto, ForgotPasswordSendOtpDto, ForgotPasswordVerifyOtpDto, SignInDto, SignUpDto, UpdateFleetStatusDto, UpdateServiceAreasDto, VerifyOtpDto } from './dto/fleet.dto';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { Roles } from 'src/auth/decorators/role.decorators';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';
import { vehicleDetailDto } from 'src/driver/dto/driver.dto';
import { DriverListOnDispatcherForAssignDto } from 'src/booking/dto/booking.dto';
import { PaginationDto } from 'src/fleet-pass/dto/create-payout-subscription.dto';
import { AdminPasswordDto } from 'src/admin/dto/admin.dto';

@Controller('fleet')
export class FleetController {

  constructor(private readonly fleetService: FleetService) { }

  @Get('active-service-area')
  getActiveServiceAreas() {
    return this.fleetService.getActiveServiceAreas();
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  // @RequirePermissions(StaffRoles.PASS)
  @ApiOperation({ summary: 'All pass listing for fleet' })
  @Get('purchased-passes')
  FleetPurchasedPasses(@Request() req) {
    return this.fleetService.getFleetActivePasses(req.fleet_id);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'sent notification' })
  @ApiBearerAuth('authorization')
  @Put("change/password")
  async FleetChangePasword(@Request() req, @Body() body: AdminPasswordDto) {
    return await this.fleetService.FleetChangePassword(body, req.payload.user_id);
  }

  @Get("get-fleet-options")
  getFleetOptions() {
    return this.fleetService.getAllFleetsForDrivers();
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.FLEET)
  @ApiOperation({ summary: 'All fleet listing for dispatcher' })
  @Get('booking/list/:fleet_id')
  getAllFleetBookings(@Param('fleet_id') fleet_id: string, @Query() query: any) {
    return this.fleetService.getAllFleetBookings(fleet_id, query);
  }

  @Roles(UsersType.admin, UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.FLEET, StaffRoles.SERVICELOCATIONS)
  @ApiOperation({ summary: 'All fleet listing for dispatcher' })
  @Get('service-area/:fleet_id')
  getServiceAreasOfFleet(@Param('fleet_id') fleet_id: string, @Request() req) {
    return this.fleetService.getServiceAreasOfFleet(req?.fleet_id || fleet_id);
  }

  @Roles(UsersType.admin, UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.FLEET, StaffRoles.SERVICELOCATIONS, StaffRoles.SERVICEAREA)
  @ApiOperation({ summary: 'All fleet listing for dispatcher' })
  @Get('service-area-fleet/:status')
  getServiceAreasForFleet(@Query() dto: PaginationDto, @Request() req, @Param('status') status: string) {
    return this.fleetService.getServiceAreasForFleet(req?.fleet_id, status, dto);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS, StaffRoles.SERVICEAREA)
  @ApiOperation({ summary: 'All fleet listing for dispatcher' })
  @Patch('service-area')
  updateServiceAreas(@Request() req, @Body() body: UpdateServiceAreasDto) {
    return this.fleetService.updateServiceArea(req?.fleet_id, body.service_area);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS, StaffRoles.SERVICEAREA)
  @ApiOperation({ summary: 'All fleet listing for dispatcher' })
  @Patch('service-area/:id/:status')
  updateServiceAreaStatus(@Request() req, @Param('id') id: string, @Param('status') status: string) {
    return this.fleetService.updateServiceAreaStatus(req?.fleet_id, id, status);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS, StaffRoles.SERVICEAREA)
  @ApiOperation({ summary: 'All fleet listing for dispatcher' })
  @Get('remaing-active-service-area')
  getRemainingActiveServiceAreasForFleet(@Request() req) {
    return this.fleetService.getRemainingActiveServiceAreasForFleet(req?.fleet_id);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.BOOKINGS)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Get('booking/listing')
  FleetBookingListing(@Query() body: any, @Request() req) {
    return this.fleetService.FleetBookingListing(body, req.fleet_id);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.PAYOUT)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Get('payout-model')
  getPayoutModel(@Request() req) {
    return this.fleetService.getPayoutModel(req?.fleet_id);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.PAYOUT)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Put('payout-model/:model')
  changePayoutModelForFleet(@Param('model') model: string, @Request() req) {
    return this.fleetService.changePayoutModel(req.fleet_id, model);
  }

  @ApiOperation({ summary: 'Get available drivers list - available for booking ' })
  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.BOOKINGS)
  @Get('/dispatcher/driver/list')
  listOfDriverForAssinByDispatcher(@Query() dto: DriverListOnDispatcherForAssignDto, @Request() req) {
    return this.fleetService.listOfDriverForAssinByDispatcher(req, dto);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'Fleet assign vehicle to driver.' })
  @Post('assign/vehicle')
  assignVehicleToDriver(@Body() body: any, @Request() req) {
    return this.fleetService.assignVehicleToDriver(body, req.fleet_id);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'Fleet assign vehicle to driver.' })
  @Patch('assign/vehicle/:id')
  updateVehicleAssignment(@Body() body: any, @Request() req, @Param("id") id: string) {
    return this.fleetService.updateVehicleAssignment(body, id, req.fleet_id);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'Fleet unassign vehicle to driver.' })
  @Put('unassign/vehicle/:id')
  unAssignVehicleFromDriver(@Param("id") id: string) {
    return this.fleetService.unAssignVehicleFromDriver(id);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'Fleet assigned vehicle to driver.' })
  @Get('assigned/vehicle/:id')
  getAssignedDriversForVehicle(@Param("id") id: string, @Request() req) {
    return this.fleetService.getAssignedDriversForVehicle(id, req.fleet_id);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'Fleet add vehicle.' })
  @Post('add-vehicle')
  AddVehicle(@Body() body: vehicleDetailDto, @Request() req) {
    return this.fleetService.addVehicle(body, req.fleet_id);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Get('get-vehicles')
  getAllVehicles(@Request() req) {
    return this.fleetService.getAllVehicles(req.fleet_id);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Get('get-vehicle-details/:id')
  getVehicleDetails(@Param('id') id: string) {
    return this.fleetService.getVehicleDetail(id);
  }


  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Patch('edit-vehicle')
  EditVehicle(@Body() body: EditvehicleDetailDto, @Request() req) {
    return this.fleetService.editVehicle(body, req.fleet_id);
  }


  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.BOOKINGS)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Patch('booking/accept-or-reject')
  acceptOrRejectBookingRequest(@Body() body: AcceptOrRejectBookingDto, @Request() req) {
    return this.fleetService.acceptOrRejectBookingRequest(body, req.fleet_id);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.BOOKINGS)
  @ApiOperation({ summary: 'All fleet listing for dispatcher' })
  @Get('dispatcher/fleet/list')
  listOfFleetForAssinByDispatcher(@Query() body: any, @Request() req) {
    return this.fleetService.listOfFleetForAssinByDispatcher(req, body);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.BOOKINGS)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Get('booking/listing/export')
  FleetBookingListingExport(@Query() body: any, @Request() req) {
    return this.fleetService.FleetBookingListingExport(body, req.fleet_id);
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get profile' })
  @ApiBearerAuth('authorization')
  @Get("dashboard")
  async dashboard(@Request() req) {
    return await this.fleetService.dashboard_count(req.fleet_id);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.FLEET)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Put('status')
  updateFleetStatus(@Body() body: UpdateFleetStatusDto) {
    return this.fleetService.updateFleetStatus(body);
  }

  @Post('signup')
  async signup(@Body() signUpDto: SignUpDto) {
    return this.fleetService.signup(signUpDto);
  }

  @Patch('edit-email-phone')
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  async editEmailPhone(@Body() editEmailPhoneDto: EditEmailPhoneDto, @Request() req) {
    return this.fleetService.editEmailOrPhoneInSignup(editEmailPhoneDto, req.fleet_id);
  }

  @Post('login')
  async login(@Body() signInDto: SignInDto) {
    return this.fleetService.login(signInDto);
  }


  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get profile' })
  @ApiBearerAuth('authorization')
  @Get("profile")
  async getProfile(@Request() req) {
    return await this.fleetService.get_fleet_profile(req.payload);
  }

  @UseGuards(AuthGuard)
  @ApiBearerAuth('authorization')
  @Patch("verify-otp")
  async verifyOtp(@Request() req, @Body() verifyOtpDto: VerifyOtpDto) {
    return await this.fleetService.verifyOtp(verifyOtpDto, req?.payload?.user_id);
  }

  @UseGuards(AuthGuard)
  @ApiBearerAuth('authorization')
  @Patch("resend-otp")
  async resendOtp(@Request() req, @Body() verifyOtpDto: VerifyOtpDto) {
    return await this.fleetService.resendOtp(verifyOtpDto, req?.payload?.user_id);
  }

  @Post("forgot-password/send-otp")
  async forgotPasswordSendOtp(@Body() forgotPasswordDto: ForgotPasswordSendOtpDto) {
    return await this.fleetService.forgotPasswordSendOtp(forgotPasswordDto);
  }

  @Post("forgot-password/verify-otp")
  async forgotPasswordVerifyOtp(@Body() verifyOtpDto: ForgotPasswordVerifyOtpDto) {
    return await this.fleetService.forgotPasswordVerifyOtp(verifyOtpDto);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.FLEET)
  @ApiOperation({ summary: 'Fleet detail for admin' })
  @Get('detail/:id')
  fleetDeatils(@Param("id") id: string) {
    return this.fleetService.get_fleet_details(id);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'update fleet commission' })
  @Patch('commission/:id/:commission')
  updateFleetCommission(@Param('id') id: string, @Param('commission') commission: number) {
    return this.fleetService.updateFleetCommission(id, commission);
  }


  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.FLEET)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Get(':status')
  findAll(@Query() body: any) {
    return this.fleetService.FindAllwithStatus(body);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.FLEET)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Get(':status/export')
  export(@Query() body: any) {
    return this.fleetService.FindAllwithStatusAndExport(body);
  }


  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'Fleet add driver.' })
  @Post('add-driver')
  AddDriver(@Body() body: AddDriverDto, @Request() req) {
    return this.fleetService.addDriver(body, req.fleet_id);
  }

}
