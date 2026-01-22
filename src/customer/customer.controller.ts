import { Controller, Get, Post, Body, Param, Delete, UseGuards, Request, Query, Put } from '@nestjs/common';
import { CustomerService } from './customer.service';
import { BlockCustomerDto, CustomerAddressDto, GuestLoginDto, RefferalsCustomerListingDto, UpdateCustomerStatustDto, findCustomerDto } from './dto/create-customer.dto';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { Roles } from 'src/auth/decorators/role.decorators';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';

@Controller('customer')
@ApiTags('customer')
export class CustomerController {
	constructor(private readonly customerService: CustomerService) { }

	// @ApiOperation({ summary: 'Customer add our home address and work address' })
	// @Post('address')
	// guestLogin(@Body() body: GuestLoginDto) {
	//   return this.customerService.guestLogin(body);
	// }

	// @Roles(UsersType.admin, UsersType.AdminStaff, UsersType.Staff)
	// @ApiBearerAuth('authorization')
	// @UseGuards(AuthGuard)
	@ApiOperation({ summary: 'All customer refferals listing for admin' })
	@Get('refferals')
	findAllRefferalCustomers(@Query() body: RefferalsCustomerListingDto) {
		return this.customerService.getAllRefferalAvailCustomersListing(body);
	}

	@Roles(UsersType.Customer)
	@ApiBearerAuth('authorization')
	@UseGuards(AuthGuard, RolesGuard)
	@ApiOperation({ summary: 'Customer add our home address and work address' })
	@Post('address')
	AddAddress(@Body() CustomerAddressDto: CustomerAddressDto, @Request() req) {
		return this.customerService.add_address(
			CustomerAddressDto,
			req.payload.user_id,
		);
	}

	@Roles(UsersType.Customer)
	@ApiBearerAuth('authorization')
	@UseGuards(AuthGuard, RolesGuard)
	@ApiOperation({
		summary: 'Customer delete our home address and work address',
	})
	@Delete('address/:id')
	delete_Address(@Param('id') id: string) {
		return this.customerService.delete_address(id);
	}

	@Roles(UsersType.Customer)
	@ApiBearerAuth('authorization')
	@UseGuards(AuthGuard, RolesGuard)
	@ApiOperation({ summary: 'Customer get our home address and work address' })
	@Get('address')
	get_Address(@Request() req) {
		return this.customerService.get_customer_address(req.payload.user_id);
	}

	@ApiBearerAuth('authorization')
	@Roles(UsersType.admin, UsersType.Staff)
	@RequirePermissions(StaffRoles.CUSTOMERS)
	@UseGuards(AuthGuard, RolesGuard)
	@ApiOperation({ summary: 'All customer listing for admin' })
	@Get('')
	findAll(@Query() body: findCustomerDto) {
		return this.customerService.FindAllwithStatus(body);
	}

	@ApiBearerAuth('authorization')
	@Roles(UsersType.admin, UsersType.Staff)
	@RequirePermissions(StaffRoles.CUSTOMERS)
	@UseGuards(AuthGuard, RolesGuard)
	@ApiOperation({ summary: 'All customer listing for admin - customer backup' })
	@Get('/customer-backup')
	findAllCustomerBackup(@Query() body: findCustomerDto) {
		return this.customerService.FindAllwithStatusCustomerBackup(body);
	}

	@Roles(UsersType.admin, UsersType.Staff)
	@RequirePermissions(StaffRoles.CUSTOMERS)
	@ApiBearerAuth('authorization')
	@UseGuards(AuthGuard, RolesGuard)
	@ApiOperation({ summary: ' customer detail for admin' })
	@Get('detail/:id')
	findOne(@Param('id') id: string) {
		return this.customerService.customer_details(id);
	}

	@Roles(UsersType.admin, UsersType.Staff)
	@RequirePermissions(StaffRoles.CUSTOMERS)
	@ApiBearerAuth('authorization')
	@UseGuards(AuthGuard, RolesGuard)
	@ApiOperation({ summary: ' customer detail for admin' })
	@Get('bookings/:id')
	customer_booking(
		@Param('id') id: string,
		@Query('page') page: number,
		@Query('limit') limit: number,
	) {
		return this.customerService.customer_bookings(id, page, limit);
	}

	@Roles(UsersType.admin)
	@RequirePermissions(StaffRoles.CUSTOMERS)
	@ApiBearerAuth('authorization')
	@UseGuards(AuthGuard, RolesGuard)
	@ApiOperation({ summary: 'Update driver status for admin' })
	@Put('block/deactive')
	CustomerStatusUpdate(@Body() body: UpdateCustomerStatustDto) {
		return this.customerService.update_customer_active_deactive(body);
	}

	@Roles(UsersType.admin)
	@RequirePermissions(StaffRoles.CUSTOMERS)
	@ApiBearerAuth('authorization')
	@UseGuards(AuthGuard, RolesGuard)
	@ApiOperation({ summary: 'Update driver status for admin' })
	@Put('block/unblock')
	block(@Body() body: BlockCustomerDto) {
		return this.customerService.block(body);
	}
}
