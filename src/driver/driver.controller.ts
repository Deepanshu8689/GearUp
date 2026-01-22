import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Request,
  UseGuards,
  Put,
  Query,
  Headers,
} from '@nestjs/common';
import { DriverService } from './driver.service';
import { CreateDriverDto } from './dto/create-driver.dto';
import { UpdateDriverDto } from './dto/update-driver.dto';
import {
  AvailablilityCheckDto,
  DocUpdateDto,
  DocumentDetailDto,
  DriverStatusDto,
  EditCommission,
  EditvehicleDetailDto,
  GetPaginationDto,
  RefferalsDriverListingDto,
  ReviewDto,
  SetAlternateVehicleOptionsDto,
  SetDocExpiryDateDto,
  SetDriverServicePrefrenceDto,
  SetExpiryDateDto,
  UpdateDriverBlockStatusDto,
  UpdateDriverRequestDto,
  UpdateDriverStatusDto,
  UpdateLicenceDto,
  UpdateLocationDto,
  driverVehicleListingDto,
  findDriverDto,
  findDriverRequestDto,
  licence_update,
  searchDriver,
  vehicleDetailDto,
} from './dto/driver.dto';
import { EnableGoToDto } from './dto/go-to-destination.dto';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { Roles } from 'src/auth/decorators/role.decorators';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { query } from 'express';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';
import { ServiceTypeForDrivers } from 'src/configuration/schema/app-configuration.schema';

@ApiTags('Driver')
@Controller('driver')
export class DriverController {
  constructor(private readonly driverService: DriverService) { }

  @Roles(UsersType.Driver, UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'get go to destination' })
  @Get('go-to-location')
  getGoToDestination(@Request() req: any) {
    return this.driverService.getGoToDestination(req.payload.user_id);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get('refferals')
  @ApiOperation({ summary: 'Get refferals drivers listing' })
  async getAllRefferalAvailDriversListing(@Query() dto: RefferalsDriverListingDto) {
    return this.driverService.getAllRefferalAvailDriversListing(dto);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get('get-vehicle-service-types')
  @ApiOperation({ summary: 'Get driver vehicle service types' })
  async getVehicleServiceTypes(@Request() req: any) {
    return this.driverService.getDriverVehicleServiceTypes(req.payload.user_id);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get('overall-stat-count')
  @ApiOperation({ summary: 'Get driver overall stat count' })
  async getServiceTypeOfAdmin(@Request() req: any, @Query() query: any) {
    return this.driverService.getOverallCounts(query?.driver_id || req.payload.user_id);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get('get-vehicle-alternate-types')
  @ApiOperation({ summary: 'Get driver reviews' })
  async getVehicleAlternateTypes(@Request() req: any) {
    return this.driverService.getDriverVehicleAlternateTypes(req.payload.user_id);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Patch('set-alternate-vehicles')
  @ApiOperation({ summary: 'Get Active documents' })
  async setAlternateVehicleOptions(@Request() req: any, @Body() dto: SetAlternateVehicleOptionsDto) {
    return this.driverService.setAlternateVehicleOptions(req?.payload?.user_id, dto);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get('reviews')
  @ApiOperation({ summary: 'Get driver reviews' })
  async getAllDriverReviews(@Request() req: any, @Query() dto: ReviewDto) {
    return this.driverService.getReviews(req.payload.user_id, dto);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get('cancellation-rate')
  @ApiOperation({ summary: 'Get driver cancellation rate' })
  async getCancellationRate(@Request() req: any) {
    return this.driverService.getCancellationRateData(req.payload.user_id);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get('acceptance-rate')
  @ApiOperation({ summary: 'Get driver cancellation rate' })
  async getAcceptanceRate(@Request() req: any) {
    return this.driverService.getAcceptanceRateData(req.payload.user_id);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get('doc-type')
  @ApiOperation({ summary: 'Get Active documents' })
  async getAllDocuments(@Request() req: any, @Query() dto: GetPaginationDto) {
    return this.driverService.getActiveDocuments(req, dto);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Patch('set-service-prefrence')
  @ApiOperation({ summary: 'Get Active documents' })
  async setDriverServicePrefrence(@Request() req: any, @Body() dto: SetDriverServicePrefrenceDto) {
    return this.driverService.changeDriverServicePrefrence(req?.payload?.user_id, dto);
  }

  @Get('admin/listing')
  @ApiOperation({ summary: 'Get Active documents' })
  async getAllAdminDrivers() {
    return this.driverService.findAllAdminDrivers();
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff, UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get('service-type')
  @ApiOperation({ summary: 'Get Active documents' })
  async getDriversServiceType(@Request() req) {
    return this.driverService.getDriverServiceType(req.fleet_id);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'update docs driver listing for admin' })
  @Put('update/location')
  UpdateDriverLocation(@Query() body: UpdateLocationDto, @Request() req) {
    return this.driverService.UpdateDriverLocation(body, req.payload.user_id);
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff, UsersType.Fleet)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'update docs driver listing for admin' })
  @Patch('change-service-type')
  changeServiceTypeForDrivers(@Body('service_type') service_type: any, @Request() req) {
    return this.driverService.changeServiceTypeForDrivers(req.fleet_id, service_type);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Make vehicle active' })
  @Put('make/vehicle/active/:id')
  make_vehicle_active(@Param('id') id: string, @Request() req) {
    return this.driverService.MakeVehicleActive(id, req.payload.user_id);
  }

  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.DRIVERS)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Make vehicle active' })
  @Put('distance-logs/:id')
  getDriverLocationLogs(@Param('id') id: string, @Headers('timezone') timezone: string) {
    return this.driverService.getDriverDistanceLogs(id, timezone);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver set our vehicle detail' })
  @Post('set-vehicle-detail')
  vehicle_detail(@Body() vehicleDetailDto: vehicleDetailDto, @Request() req) {
    return this.driverService.set_vehicle_details(
      vehicleDetailDto,
      req.payload,
      req,
    );
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver set our vehicle detail' })
  @Put('edit-vehicle-detail')
  edit_vehicle_detail(
    @Body() vehicleDetailDto: EditvehicleDetailDto,
    @Request() req,
  ) {
    return this.driverService.edit_vehicle_details(
      vehicleDetailDto,
      req.payload.user_id,
    );
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver set our vehicle detail' })
  @Put('edit-licence')
  edit_licence(@Body() body: UpdateLicenceDto, @Request() req) {
    return this.driverService.edit_licence(body, req.payload.user_id);
  }

  // @Roles(UsersType.Driver)
  // @ApiBearerAuth('authorization')
  // @UseGuards(AuthGuard,RolesGuard)
  // @ApiOperation({ summary: 'Driver set our document detail' })
  // @Put('set-document-detail')
  // document_detail(
  //   @Body() documentDetaillDto: DocumentDetailDto,
  //   @Request() req,
  // ) {
  //   return this.driverService.set_document_details(
  //     documentDetaillDto,
  //     req.payload,
  //     req
  //   );
  // }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver vehicle listing ' })
  @Get('get-all-vehicle')
  get_vehicles(@Request() req) {
    return this.driverService.get_all_vehicle(req.payload.user_id, req);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver weekly earnings ' })
  @Get('get-weekly-earnings')
  async getWeeklyEarnings(
    @Request() req,
    @Query('week_start') weekStart: string
  ) {
    return this.driverService.getWeeklySummary(req.payload.user_id, weekStart);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver trigger sos alert.' })
  @Get('sos')
  sos(@Request() req) {
    return this.driverService.sos(req.payload.user_id);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @RequirePermissions(StaffRoles.DRIVERS, StaffRoles.DRIVERSREQUESTED, StaffRoles.DOCSUPDATED)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver vehicle listing ' })
  @Get('driver/vehicle/listing/:id')
  get_driver_vehicles(
    @Param('id') id: string,
    @Query() body: driverVehicleListingDto,
  ) {
    return this.driverService.get_driver_vehicles(id, body);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver vehicle listing ' })
  @Get('get-vehicle-detail/:id')
  find_vehicle_detail(@Param('id') id: String, @Request() req) {
    return this.driverService.get_vehicle_detail(id, req);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver get our document detail ' })
  @Get('get-document-detail')
  find_document_detail(@Request() req) {
    return this.driverService.get_document_detail(req.payload.user_id, req);
  }


  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver go online & offline ' })
  @Put('go-online/offline')
  go_online(@Request() req, @Body() body: DriverStatusDto) {
    return this.driverService.go_online(req.payload.user_id, body, req);
  }


  @Roles(UsersType.admin, UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.DRIVERS)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Get(':status')
  findAll(@Query() body: findDriverDto, @Request() req) {
    return this.driverService.FindAllwithStatus(body, req);
  }

  @Roles(UsersType.admin, UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.DRIVERS)
  @ApiOperation({ summary: 'All customer listing for admin - Backup' })
  @Get('driver-backup/:status')
  findAllBackup(@Query() body: findDriverDto, @Request() req) {
    return this.driverService.FindAllBackupWithStatus(body, req);
  }


  @Roles(UsersType.admin, UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.DRIVERS)
  @ApiOperation({ summary: 'All customer listing for admin' })
  @Get(':status/export')
  findAllAndExport(@Query() body: findDriverDto, @Request() req) {
    return this.driverService.FindAllwithStatusAndExport(body, req);
  }


  @Roles(UsersType.Driver, UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'enable go to destination' })
  @Post('go-to')
  enableGoToDestination(@Request() req: any, @Body() body: EnableGoToDto) {
    console.log("bodyyyyyyy", body)
    return this.driverService.enableGoToDestination(req.payload.user_id, body);
  }


  @Roles(UsersType.admin, UsersType.Staff)
  @RequirePermissions(StaffRoles.DRIVERS, StaffRoles.DRIVERSREQUESTED, StaffRoles.DOCSUPDATED)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: ' customer detail for admin' })
  @Get('detail/:id')
  findOne(@Param('id') id: string) {
    return this.driverService.driver_details(id);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Update driver status for admin' })
  @Patch('expiry/:driverId')
  async setDocumentExpiry(
    @Param('driverId') driverId: string,
    @Body() body: SetDocExpiryDateDto,
  ) {
    return this.driverService.setDocumentExpiry(driverId, body);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.DRIVERS, StaffRoles.DRIVERSREQUESTED, StaffRoles.DOCSUPDATED)
  @ApiOperation({ summary: ' driver booking list for admin' })
  @Get('bookings/list/:id')
  driver_bookings(
    @Param('id') id: string,
    @Query('page') page: number,
    @Query('limit') limit: number,
  ) {
    return this.driverService.driver_booking_list(id, page, limit);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES, StaffRoles.DRIVERS, StaffRoles.DRIVERSREQUESTED, StaffRoles.DOCSUPDATED)
  @ApiOperation({ summary: ' driver booking list for admin' })
  @Get('vehicle/detail/:id')
  driver_vehicle_detail(@Param('id') id: string) {
    return this.driverService.driver_vehicle_detail(id);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.DRIVERSREQUESTED)
  @ApiOperation({ summary: 'driver request  listing for admin' })
  @Get('request/listing')
  DriverRequests(@Query() body: findDriverRequestDto) {
    return this.driverService.FindDriverRequests(body);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.DOCSUPDATED)
  @ApiOperation({ summary: 'update docs driver listing for admin' })
  @Get('update/docs/request')
  UpdateDocsRequests(@Query() body: DocUpdateDto) {
    return this.driverService.UpdatedDocsRequests(body);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @RequirePermissions(StaffRoles.DRIVERSREQUESTED, StaffRoles.DOCSUPDATED, StaffRoles.DOCSUPDATED)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Update driver request for admin' })
  @Put('request')
  DriverRequestUpdate(@Body() body: UpdateDriverRequestDto) {
    return this.driverService.UpdateDriverRequests(body);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Update driver status for admin' })
  @Put('active/deactive')
  DriverStatusUpdate(@Body() body: UpdateDriverStatusDto) {
    return this.driverService.update_driver_active_deactive(body);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.DRIVERS)
  @ApiOperation({ summary: 'Update driver status for admin' })
  @Put('block/unblock')
  DriverStatusUpdateBlock(@Body() body: UpdateDriverBlockStatusDto) {
    return this.driverService.update_driver_block_unblock(body);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @RequirePermissions(StaffRoles.DRIVERS, StaffRoles.DRIVERSREQUESTED, StaffRoles.DOCSUPDATED)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Update driver status for admin' })
  @Post('set/expiry/date/:id')
  SetExpiryDate(@Param('id') id: string, @Body() body: SetExpiryDateDto) {
    return this.driverService.SetExpiryDate(body, id);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'update docs driver listing for admin' })
  @Get('earnings/:id')
  driver_earnings(@Param('id') id: string) {
    return this.driverService.drivers_earnings(id);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver Active vehicle ' })
  @Get('active/vehicle')
  driver_active_vehicle(@Request() req) {
    return this.driverService.DriverActiveVehicle(req.payload.user_id);
  }

  @Put('check/expiry/date')
  check_expiry_date() {
    return this.driverService.check_Expiry_date();
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @RequirePermissions(StaffRoles.DRIVERS, StaffRoles.DRIVERSREQUESTED, StaffRoles.DOCSUPDATED)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get('vehicle/history/:id')
  vehicle_history(
    @Param('id') id: string,
    @Query('page') page: number,
    @Query('limit') limit: number,
  ) {
    return this.driverService.DocUpdateHistory(id, page, limit);
  }

  @Post('check/driver/in/same/city')
  checkdrivers(@Query('lat') lat: string, @Query('long') long: string) {
    return this.driverService.findDriversInSameCity(lat, long);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get('driver/payout/listing')
  availableDriver() {
    return this.driverService.driverPayoutList();
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get('payout/:id/export')
  driverPayoutHistoryExport(@Param() id: string) {
    return this.driverService.driverPayoutTransactionExport(id);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Put('edit/commision')
  driverCommision(@Body() body: EditCommission) {
    return this.driverService.editCommision(body);
  }

  @Roles(UsersType.admin, UsersType.Staff, UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'driver track listing for admin' })
  @Get('track/driver/list')
  TrackDriverList(@Query() body: searchDriver, @Request() req) {
    return this.driverService.driverTrackList(body, req.fleet_id);
  }
}
