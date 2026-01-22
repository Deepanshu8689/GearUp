import { Controller, Get, Post, Body, Patch, Param, Query, UseGuards, Put, Request } from '@nestjs/common';
import { PassService } from './pass.service';
import { CheckPassDto, CreatePassDto, PaginationAdminListDto, PaginationDto, PurchasePassDto } from './dto/create-pass.dto';
import { UpdatePassDto } from './dto/update-pass.dto';
import { Roles } from 'src/auth/decorators/role.decorators';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';

@Controller('pass')
@ApiTags('pass')
export class PassController {
  constructor(private readonly passService: PassService) { }

  @Get('active')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.Customer)
  @ApiOperation({ summary: 'purchase pass' })
  @ApiBearerAuth('authorization')
  getPassesGroupedByVehicleType(@Request() req, @Query() query: PaginationDto) {
    return this.passService.getPassesGroupedByVehicleType(req?.payload?.user_id, query);
  }

  @Post('purchase')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.Customer)
  @ApiOperation({ summary: 'purchase pass' })
  @ApiBearerAuth('authorization')
  purchasePass(@Body() body: PurchasePassDto,@Request() req) {
    return this.passService.purchasePass(req?.payload?.user_id,body?.passId);
  }

  @Get('my-pass/:status')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.Customer)
  @ApiOperation({ summary: 'purchase pass' })
  @ApiBearerAuth('authorization')
  getMyPasses(@Param('status') status: string,@Request() req) {
    return this.passService.getCustomerPasses(req?.payload?.user_id,status);
  }

  @Get('have-pass')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.Customer)
  @ApiOperation({ summary: 'purchase pass' })
  @ApiBearerAuth('authorization')
  checkHaveActivePassForBooking(@Request() req, @Query() query : CheckPassDto) {
    return this.passService.checkHaveActivePassForBooking(req?.payload?.user_id,query);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.PASS)
  @ApiOperation({ summary: 'admin create pass' })
  @ApiBearerAuth('authorization')
  @Post()
  create(@Body() createPassDto: CreatePassDto) {
    return this.passService.create(createPassDto);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.PASS)
  @ApiOperation({ summary: 'admin find passes by their category' })
  @ApiBearerAuth('authorization')
  @Get()
  findAll(@Query() query: PaginationAdminListDto) {
    return this.passService.findAllByCategory(query);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.PASS)
  @ApiOperation({ summary: 'admin find pass by id' })
  @ApiBearerAuth('authorization')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.passService.findOne(id);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.PASS)
  @ApiOperation({ summary: 'admin update pass' })
  @ApiBearerAuth('authorization')
  @Patch(':id')
  update(@Param('id') id: string, @Body() updatePassDto: UpdatePassDto) {
    return this.passService.update(id, updatePassDto);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.PASS)
  @ApiOperation({ summary: 'admin update pass status' })
  @ApiBearerAuth('authorization')
  @Put(':id')
  changePassStatus(@Param('id') id: string, @Query('status') status: string) {
    return this.passService.changeStatus(id, status);
  }

}
