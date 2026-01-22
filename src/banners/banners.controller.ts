import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UseGuards } from '@nestjs/common';
import { BannersService } from './banners.service';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import { PaginationDto } from 'src/service-area/dto/create-service-area.dto';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { Roles } from 'src/auth/decorators/role.decorators';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

@Controller('banners')
@ApiTags('Banners')
export class BannersController {

  constructor(private readonly bannersService: BannersService) { }

  @Get('active')
  getBanners() {
    return this.bannersService.getBanners();
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.BANNERS)
  create(@Body() createBannerDto: CreateBannerDto) {
    return this.bannersService.create(createBannerDto);
  }

  @Get()
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.BANNERS)
  findAll(@Query() query: PaginationDto) {
    return this.bannersService.findAll(query);
  }

  @Get(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.BANNERS)
  findOne(@Param('id') id: string) {
    return this.bannersService.findOne(id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.BANNERS)
  update(@Param('id') id: string, @Body() updateBannerDto: UpdateBannerDto) {
    return this.bannersService.update(id, updateBannerDto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.admin)
  @RequirePermissions(StaffRoles.BANNERS)
  remove(@Param('id') id: string) {
    return this.bannersService.remove(id);
  }

}
