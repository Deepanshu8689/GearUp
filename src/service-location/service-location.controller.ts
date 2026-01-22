import { Controller, Get, Post, Body, Patch, Param, Delete, Query, Put, UseGuards } from '@nestjs/common';
import { ServiceLocationService } from './service-location.service';
import { CreateServiceAreaDto, PaginationDto } from './dto/create-service-area.dto';
import { UpdateServiceAreaDto } from './dto/update-service-area.dto';
import { Roles } from 'src/auth/decorators/role.decorators';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

@Controller('service-area')
@ApiTags('service-area')
export class ServiceLocationController {
  constructor(private readonly serviceLocationService: ServiceLocationService) { }

  @Get('use-service-area')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin, UsersType.FleetStaff, UsersType.Fleet)
  @RequirePermissions(StaffRoles.FLEET, StaffRoles.SERVICELOCATIONS, StaffRoles.SERVICEAREA)
  getUseServiceArea() {
    return this.serviceLocationService.getUseServiceArea();
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  create(@Body() createServiceLocationDto: CreateServiceAreaDto) {
    return this.serviceLocationService.create(createServiceLocationDto);
  }

  @Get('active')
  getServiceAreas() {
    return this.serviceLocationService.getServiceAreas();
  }

  @Get()
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin, UsersType.FleetStaff)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  findAll(@Query() query: PaginationDto) {
    return this.serviceLocationService.findAll(query);
  }

  @Get(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  findOne(@Param('id') id: string) {
    return this.serviceLocationService.findOne(id);
  }

  @Patch('toggle-use-service-area')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  toggleUseServiceArea() {
    return this.serviceLocationService.toggleUseServiceArea();
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  update(@Param('id') id: string, @Body() updateServiceLocationDto: UpdateServiceAreaDto) {
    return this.serviceLocationService.update(id, updateServiceLocationDto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  remove(@Param('id') id: string) {
    return this.serviceLocationService.remove(id);
  }

  @Put(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  changeStatus(@Param('id') id: string, @Query('status') status: string) {
    return this.serviceLocationService.changeStatus(id, status);
  }

}
