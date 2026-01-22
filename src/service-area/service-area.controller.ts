import { Controller, Get, Post, Body, Patch, Param, Delete, Query, Put, UseGuards } from '@nestjs/common';
import { ServiceAreaService } from './service-area.service';
import { CreateServiceAreaDto, PaginationDto } from './dto/create-service-area.dto';
import { UpdateServiceAreaDto } from './dto/update-service-area.dto';
import { Roles } from 'src/auth/decorators/role.decorators';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

@Controller('service-location')
@ApiTags('service-location')
export class ServiceAreaController {
  constructor(private readonly serviceAreaService: ServiceAreaService) { }

  @Get('polygon-coordinates/:city')
  getPolygonCoordinates(@Param('city') city: string) {
    return this.serviceAreaService.getPolygonCoordinates(city);
  }

  @Get('use-service-area')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  // @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  getUseServiceArea() {
    return this.serviceAreaService.getUseServiceArea();
  }


  @Post()
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  create(@Body() createServiceAreaDto: CreateServiceAreaDto) {
    return this.serviceAreaService.create(createServiceAreaDto);
  }

  @Get('active')
  getServiceAreas() {
    return this.serviceAreaService.getServiceAreas();
  }

  @Get()
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  findAll(@Query() query: PaginationDto) {
    return this.serviceAreaService.findAll(query);
  }

  @Get(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  findOne(@Param('id') id: string) {
    return this.serviceAreaService.findOne(id);
  }

  @Patch('toggle-use-service-area')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  toggleUseServiceArea() {
    return this.serviceAreaService.toggleUseServiceArea();
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  update(
    @Param('id') id: string,
    @Body() updateServiceAreaDto: UpdateServiceAreaDto,
  ) {
    return this.serviceAreaService.update(id, updateServiceAreaDto);
  }

  @Put(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  changeStatus(@Param('id') id: string, @Query('status') status: string) {
    return this.serviceAreaService.changeStatus(id, status);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.SERVICELOCATIONS)
  remove(@Param('id') id: string) {
    return this.serviceAreaService.remove(id);
  }
}
