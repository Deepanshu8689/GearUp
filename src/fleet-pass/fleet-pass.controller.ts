import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Query, Put, Request } from '@nestjs/common';
import { fleetPassService } from './fleet-pass.service';
import { CreateSubscriptionDto, PaginationDto, PurchaseSubscriptionDto } from './dto/create-payout-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-payout-subscription.dto';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { Roles } from 'src/auth/decorators/role.decorators';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { ApiTags } from '@nestjs/swagger';

@Controller('fleet-pass')
@ApiTags('fleet-pass')
export class FleetPassController {
  constructor(private readonly payoutSubscriptionService: fleetPassService) { }

  @Get('active')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiOperation({ summary: 'purchase subscription' })
  @ApiBearerAuth('authorization')
  getPassesGroupedByVehicleType(@Request() req) {
    return this.payoutSubscriptionService.getSubscriptionsListing(req?.fleet_id);
  }

  // @Roles(UsersType.admin, UsersType.Staff)
  // @UseGuards(AuthGuard, RolesGuard)
  // @RequirePermissions(StaffRoles.SUBSCRIPTION)
  // @ApiOperation({ summary: 'admin update subscription status' })
  // @ApiBearerAuth('authorization')
  // @Put('/change-payout-type/:status')
  // changePayoutType(@Param('status') status: string) {
  //   return this.payoutSubscriptionService.togglePayoutType(status);
  // }

  // @Roles(UsersType.admin, UsersType.Staff)
  // @UseGuards(AuthGuard, RolesGuard)
  // @RequirePermissions(StaffRoles.SUBSCRIPTION)
  // @ApiOperation({ summary: 'admin get remaining vehicle types' })
  // @ApiBearerAuth('authorization')
  // @Get('/remaining-vehicle-types')
  // getRemainingVehicleTypes() {
  //   return this.payoutSubscriptionService.getRemainingVehicleTypes();
  // }

  @Post('purchase')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiOperation({ summary: 'purchase fleet pass' })
  @ApiBearerAuth('authorization')
  purchasePass(@Body() body: PurchaseSubscriptionDto, @Request() req) {
    return this.payoutSubscriptionService.purchaseSubscription(req.fleet_id, body?.subscriptionId);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.SUBSCRIPTION)
  @ApiOperation({ summary: 'admin create subscription' })
  @ApiBearerAuth('authorization')
  @Post()
  create(@Body() createSubscriptionDto: CreateSubscriptionDto) {
    return this.payoutSubscriptionService.create(createSubscriptionDto);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.SUBSCRIPTION, StaffRoles.PASS)
  @ApiOperation({ summary: 'admin find subscriptions by their category' })
  @ApiBearerAuth('authorization')
  @Get()
  findAll(@Query() query: PaginationDto) {
    return this.payoutSubscriptionService.findAll(query);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.SUBSCRIPTION)
  @ApiOperation({ summary: 'admin find subscription by id' })
  @ApiBearerAuth('authorization')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.payoutSubscriptionService.findOne(id);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.SUBSCRIPTION)
  @ApiOperation({ summary: 'admin update subscription' })
  @ApiBearerAuth('authorization')
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateSubscriptionDto: UpdateSubscriptionDto) {
    return this.payoutSubscriptionService.update(id, updateSubscriptionDto);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @UseGuards(AuthGuard, RolesGuard)
  @RequirePermissions(StaffRoles.SUBSCRIPTION)
  @ApiOperation({ summary: 'admin update subscription status' })
  @ApiBearerAuth('authorization')
  @Put(':id')
  changeSubscriptionStatus(@Param('id') id: string, @Query('status') status: string) {
    return this.payoutSubscriptionService.changeStatus(id, status);
  }

}
