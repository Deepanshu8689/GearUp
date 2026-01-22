import { Controller, Get, Post, Body, Patch, Param, Delete, Query, Put, UseGuards, Request } from '@nestjs/common';
import { VehicleService } from './vehicle.service';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AddBundleDto, AddVehicleDto, addVehicleDto, findVehicleDto, UpdateBundleDto, UpdateVehicleSequenceDto } from './dto/vehicle.dto';
import { Roles } from 'src/auth/decorators/role.decorators';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';

@Controller('vehicle')
@ApiTags('Vehicle')
export class VehicleController {
  constructor(private readonly vehicleService: VehicleService) { }

  @Get('alternate-types')
  getAlternateVehicleTypeOptions(@Query('id') id: string) {
    return this.vehicleService.getAlternateVehicleTypeOptions(id);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.FLEETVEHICLES, StaffRoles.VEHICLES, StaffRoles.FLEET)
  @ApiOperation({ summary: 'Add vehicle' })
  @Get('/fleet/:status')
  getFleetVehiclesListing(@Param('status') status: string, @Query() query: any) {
    return this.vehicleService.getFleetVehiclesByStatus(status, query);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.FLEETVEHICLES)
  @ApiOperation({ summary: 'Add vehicle' })
  @Get('/fleet/all/:fleetId')
  getAllFleetVehicles(@Param('fleetId') fleetId: string, @Query() query: any) {
    return this.vehicleService.getAllFleetVehicles(fleetId, query);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES, StaffRoles.DRIVERSREQUESTED, StaffRoles.CUSTOMERS)
  @ApiOperation({ summary: 'Add vehicle' })
  @Get('/calculate-pricing')
  priceCalculateAccordingtoBaseFee(@Query() body: any) {
    console.log("body--------------------", body);
    return this.vehicleService.priceCalculateAccordingtoBaseFee(body);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.FLEETVEHICLES)
  @ApiOperation({ summary: 'Add vehicle' })
  @Get('/fleet/detail/:id')
  getFleetVehicleDetails(@Param('id') id: string) {
    return this.vehicleService.getFleetVehicleDetail(id);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.FLEETVEHICLES)
  @ApiOperation({ summary: 'Add vehicle' })
  @Patch('/fleet/status')
  updateFleetVehicleStatus(@Body() updateFleetStatusDto: any) {
    return this.vehicleService.updateVehicleStatus(updateFleetStatusDto);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @RequirePermissions(StaffRoles.FLEETVEHICLES)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get('/history/:id')
  vehicle_history(
    @Param('id') id: string,
    @Query('page') page: number,
    @Query('limit') limit: number,
  ) {
    return this.vehicleService.DocUpdateHistory(id, page, limit);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.FLEETVEHICLES)
  @ApiOperation({ summary: 'Add vehicle' })
  @Get('/fleet/vehicles/:id')
  getFleetVehicles(@Param('id') id: string) {
    return this.vehicleService.getFleetVehicles(id);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'vehicle listing' })
  @Get('types')
  FindVehicleTypes(@Request() req) {
    return this.vehicleService.findVehicleType(req.payload);
  }

  @ApiOperation({ summary: 'vehicle listing' })
  @Get('types/admin')
  AdminFindVehicleTypes(@Request() req) {
    return this.vehicleService.findVehicleTypeAdmin();
  }

  @ApiOperation({ summary: 'vehicle listing' })
  @Get('types/admin/remaining')
  AdminFindVehicleTypesRemaining(@Request() req) {
    return this.vehicleService.findVehicleTypeRemainingAdmin();
  }


  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES, StaffRoles.DRIVERSREQUESTED, StaffRoles.CUSTOMERS)
  @ApiOperation({ summary: 'Add vehicle' })
  @Post()
  create(@Body() createVehicleDto: addVehicleDto) {
    return this.vehicleService.create(createVehicleDto);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Add vehicle' })
  @Post('add/vehicle')
  addVehicle(@Body() dto: AddVehicleDto) {
    return this.vehicleService.add(dto);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Add vehicle bundle' })
  @Post('add/bundle')
  addBundle(@Body() dto: AddBundleDto) {
    return this.vehicleService.add_bundle(dto);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Update vehicle bundle' })
  @Patch('bundle/:id')
  updateBundle(@Param('id') id: string, @Body() dto: UpdateBundleDto) {
    return this.vehicleService.update_bundle(id, dto);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Update vehicle sequence' })
  @Put('sequence')
  updateSequence(@Body() body: UpdateVehicleSequenceDto[]) {
    return this.vehicleService.updateSequence(body);
  }

  @Get('cityname')
  getVehicleType(@Query() query) {
    return this.vehicleService.getNames(query);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Customer gets parcel items we donot deliver data for vehicle' })
  @Get('parcel/:id')
  getParcelDetails(@Param('id') id: string) {
    return this.vehicleService.getParcelDetails(id);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.CUSTOMERS, StaffRoles.VEHICLES)
  @ApiOperation({ summary: 'vehicle listing' })
  @Get()
  findAll(@Query() body: findVehicleDto) {
    return this.vehicleService.findAll(body);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES, StaffRoles.DRIVERSREQUESTED, StaffRoles.CUSTOMERS)
  @ApiOperation({ summary: 'vehicle listing' })
  @Get('groups')
  findGroups() {
    return this.vehicleService.findGroups();
  }


  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @RequirePermissions(StaffRoles.VEHICLES, StaffRoles.DRIVERSREQUESTED, StaffRoles.CUSTOMERS)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Update vehicle' })
  @Patch('edit-grouptype')
  editGroupType(@Body() body: any) {
    return this.vehicleService.editGroupType(body);
  }


  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES, StaffRoles.DRIVERSREQUESTED, StaffRoles.CUSTOMERS)
  @ApiOperation({ summary: 'vehicle listing' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.vehicleService.findOne(id);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @RequirePermissions(StaffRoles.VEHICLES, StaffRoles.DRIVERSREQUESTED, StaffRoles.CUSTOMERS)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Update vehicle' })
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateVehicleDto: addVehicleDto) {
    return this.vehicleService.update(id, updateVehicleDto);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Delete vehicle' })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.vehicleService.remove(id);
  }

  @Roles(UsersType.admin)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.VEHICLES, StaffRoles.DRIVERSREQUESTED, StaffRoles.CUSTOMERS)
  @ApiOperation({ summary: 'deactivate vehicle' })
  @Put(':id')
  deactive(@Param('id') id: string, @Query('status') status: string) {
    return this.vehicleService.deactivate(id, status);
  }


}
