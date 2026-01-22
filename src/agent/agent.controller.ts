import { Controller, Get, Param, Patch, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AgentService } from './agent.service';
import { Roles } from 'src/auth/decorators/role.decorators';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiOperation } from '@nestjs/swagger';
import { Body, Post, Request } from '@nestjs/common';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { CalculateVehiclePriceDto, CancelBookingDto, CreateBookingDto } from 'src/booking/dto/booking.dto';
import { DashboardCardsFiltersDto } from './schema/agent.schema';
import { editProfileDto, GetAgentListDto } from './dto/update-agent.dto';
import { BookingDto, ListAgentBookingDto, ScheduleBookingDto } from './dto/booking.dto';
import { CreateCustomerDto, GetCustomerQueryDto } from './dto/customer.dto';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';
import { MakePaymentDto } from 'src/payment/dto/payment.dto';


@ApiTags('Agent')
@Controller('agent')
export class AgentController {
    constructor(private readonly agentService: AgentService) { }

    @ApiOperation({ summary: 'Api to list all agents' })
    @ApiBearerAuth('authorization')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(UsersType.AdminStaff, UsersType.admin)
    @Get('/list')
    findAll(@Query() query: GetAgentListDto) {
        return this.agentService.findAll(query);
    }

    @Get('pricings')
    prcings(@Query() body: any) {
        return this.agentService.getPricingToConsider(body?.lat, body?.lng, body?.vehicle_id, 'ride');
    }

    @ApiOperation({ summary: `Api to list all bookings of agent` })
    @Roles(UsersType.Agent)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiBearerAuth('authorization')
    @Get('dashboard/cards')
    async cards(@Request() req, @Query() filters: DashboardCardsFiltersDto) {
        const user_id = req?.user?._id || req?.payload?.user_id;
        console.log(user_id);
        const response = await this.agentService.getDashboardCards(user_id, filters);
        return response;
    }



    @ApiBearerAuth('authorization')
    @UseGuards(AuthGuard)
    @Get('booking')
    getAgentBookings(@Req() req: any, @Query() query: ListAgentBookingDto) {
        return this.agentService.getAgentBookings(req, query);
    }

    @ApiOperation({ summary: `Api to list all earnings of agent` })
    @ApiBearerAuth('authorization')
    @Roles(UsersType.Agent)
    @UseGuards(AuthGuard, RolesGuard)
    @Get('earnings')
    getAgentEarnings(@Req() req: any, @Query() query: ListAgentBookingDto) {
        return this.agentService.getAgentEarnings(req, query);
    }

    @ApiBearerAuth('authorization')
    @UseGuards(AuthGuard)
    @Get('booking/:id')
    getAgentBookingDetails(@Req() req: any, @Param('id') id: string) {
        return this.agentService.getAgentBookingDetails(req, id);
    }

    @ApiOperation({ summary: `Api to list all customers` })
    // @Roles(UsersType.Agent)
    @UseGuards(AuthGuard)
    @ApiBearerAuth('authorization')
    @Get('/customers')
    async customers(@Request() req, @Query() query: GetCustomerQueryDto) {
        const user_id = req?.user?._id || req?.payload?.user_id;
        const response = await this.agentService.getCustomers(user_id, query);
        return response;
    }


    @Roles(UsersType.Agent)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Agent Create booking and find driver' })
    @UseGuards(AuthGuard, RolesGuard)
    @Post('/create-booking')
    create(@Body() createBookingDto: BookingDto | ScheduleBookingDto, @Request() req) {
        const user_id = req?.user?._id || req?.payload?.user_id;
        return this.agentService.createBooking(createBookingDto, user_id, req);
    }

    @Roles(UsersType.AdminStaff, UsersType.admin)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Admin Create Agent' })
    @UseGuards(AuthGuard, RolesGuard)
    @Post('/create-agent')
    createAgent(@Body() createAgentDto: editProfileDto) {
        return this.agentService.createAgent(createAgentDto);
    }

    @Roles(UsersType.Agent)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Agent Create booking and find driver' })
    @UseGuards(AuthGuard, RolesGuard)
    @Post('/create-customer')
    createCustomer(@Body() createCustomerDto: CreateCustomerDto, @Request() req) {
        const user_id = req?.user?._id || req?.payload?.user_id;
        return this.agentService.createCustomer(createCustomerDto, user_id);
    }

    @Roles(UsersType.Agent)
    @ApiBearerAuth('authorization')
    @UseGuards(AuthGuard, RolesGuard)
    @ApiOperation({ summary: 'Payment by Agent' })
    @Post("/make-payment")
    make_payment(@Body() body: MakePaymentDto, @Request() req) {
        return this.agentService.makePayment(body, req);
    }

    @ApiOperation({ summary: `Api to get profile` })
    @Roles(UsersType.Agent)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiBearerAuth('authorization')
    @Get('profile')
    async profile(@Request() req) {
        const user_id = req?.user?._id || req?.payload?.user_id;
        const response = await this.agentService.getProfile(user_id);
        return response;
    }

    @Roles(UsersType.Agent)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Agent update profile' })
    @UseGuards(AuthGuard, RolesGuard)
    @Patch('/profile')
    updateProfile(@Body() body: editProfileDto, @Request() req) {
        const user_id = req?.user?._id || req?.payload?.user_id;
        return this.agentService.updateProfile(user_id, body);
    }

    @Roles(UsersType.Agent)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Agent cancel booking' })
    @UseGuards(AuthGuard, RolesGuard)
    @Patch('/cancel-booking/:id')
    cancelBooking(@Request() req, @Param('id') id: string) {
        const user_id = req?.user?._id || req?.payload?.user_id;
        return this.agentService.cancelBooking(user_id, id, req);
    }

    @Roles(UsersType.AdminStaff, UsersType.admin)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Admin update commission percentage' })
    @UseGuards(AuthGuard, RolesGuard)
    @Patch('/commission/:id')
    updateCommission(@Body() body, @Param('id') id: string) {
        return this.agentService.updateCommission(id, body);
    }

    @Roles(UsersType.AdminStaff, UsersType.admin)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Admin blocking agent' })
    @UseGuards(AuthGuard, RolesGuard)
    @Patch('/block/:id')
    blockAgent(@Param('id') id: string, @Body() body: any) {
        return this.agentService.blockAgent(id, body);
    }

    @Roles(UsersType.AdminStaff, UsersType.admin)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Admin delete agent' })
    @UseGuards(AuthGuard, RolesGuard)
    @Patch('/delete/:id')
    deleteAgent(@Param('id') id: string) {
        return this.agentService.deleteAgent(id);
    }

    @Roles(UsersType.AdminStaff, UsersType.admin)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Admin approve agent' })
    @UseGuards(AuthGuard, RolesGuard)
    @Patch('/approve/:id')
    approveAgent(@Param('id') id: string, @Body() payload: any) {
        return this.agentService.approveAgent(id, payload);
    }

    @ApiOperation({ summary: `Api to get agent` })
    @Roles(UsersType.AdminStaff, UsersType.admin)
    @ApiBearerAuth('authorization')
    @UseGuards(AuthGuard, RolesGuard)
    @Get('/:id')
    getAgent(@Param('id') id: string) {
        return this.agentService.getAgent(id);
    }

    @ApiBearerAuth('authorization')
    @UseGuards(AuthGuard)
    @ApiOperation({ summary: 'Marked as booking cancelled' })
    @Put('cancelled/:id')
    booking_cancelled(
        @Param('id') id: string,
        @Body() body: CancelBookingDto,
        @Request() req,
    ) {
        return this.agentService.booking_cancelled(id, body, req.payload, req);
    }

    // @Roles(UsersType.Staff)
    // @ApiBearerAuth('authorization')
    // @RequirePermissions(StaffRoles.dispatcher)
    // @UseGuards(AuthGuard, RolesGuard)
    // @ApiOperation({ summary: 'Agent check available rides' })
    // @Post('available-rides/dispatcher')
    // availableRides(@Body() body: CalculateVehiclePriceDto, @Request() req) {
    //     return this.agentService.availableRides(body, req.payload.user_id);
    // }

}
