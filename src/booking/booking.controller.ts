import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Request,
  Query,
  Put,
  Res,
  Headers,
} from '@nestjs/common';
import { BookingService } from './booking.service';
import {
  AddtipDto,
  AvailableCouponDto,
  UpdateTipPaymentTypeDto,
  BookingStatusDto,
  CalculateVehiclePriceDto,
  CancelBookingDto,
  ConfirmStopsDto,
  CreateBookingDto,
  RideStatus,
  ScheduleBookingDto,
  UpdateBookingDto,
  findBookingDto,
  CreateBookingByDispatcherDto,
  DispatcherGetBookingsDto,
  DriverIdDto,
  AssignDriverDto,
  RideCompletedDto,
  DriverListOnDispatcherForAssignDto,
  getReceiptDto,
  AssignFleetDto,
  CalculatePricingOnAdminDto,
} from './dto/booking.dto';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { Roles } from 'src/auth/decorators/role.decorators';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';
import { Response } from 'express';
import { CreateBookingService } from './create.booking.service';
import { AvailableRideService } from './avaliable.rides.service';

@Controller('booking')
@ApiTags('booking')
export class BookingController {

  constructor(
    private readonly bookingService: BookingService,
    private readonly createBookingService: CreateBookingService,
    private readonly availableRideService: AvailableRideService,
  ) { }

  @Get('pricings')
  @ApiOperation({ summary: 'get pricing to consider' })
  prcings(@Query() body: any) {
    return this.bookingService.getPricingToConsider(body?.lat, body?.lng, body?.vehicle_id, 'ride');
  }

  @Roles(UsersType.Customer, UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Customer Create booking and find driver' })
  @Post()
  create(@Body() createBookingDto: CreateBookingDto, @Request() req) {
    const user_id = req?.user?._id || req?.payload?.user_id;
    return this.bookingService.create(createBookingDto, user_id);
  }

  @Roles(UsersType.Customer, UsersType.Driver, UsersType.Company)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Customer Create booking and find driver' })
  @Post('corporate')
  createBooking(@Body() createBookingDto: CreateBookingDto, @Request() req) {
    const user_id = req?.user?._id || req?.payload?.user_id;
    return this.createBookingService.createBooking(createBookingDto, req?.payload?.type, user_id);
  }

  @Get('receipt')
  getReceipt(@Query() query: getReceiptDto) {
    return this.bookingService.getReciept(query._id);
  }

  @Roles(UsersType.Customer, UsersType.Company)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Customer Create booking and find driver' })
  @Post('booking-amount')
  getBookingAmount(@Body() createBookingDto: CreateBookingDto, @Request() req) {
    return this.createBookingService.getBookingAmount(createBookingDto, req?.user);
  }

  @Roles(UsersType.Staff)
  @RequirePermissions(StaffRoles.dispatcher)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'booking list created by dispather' })
  @Get('/dispatcher')
  dispatcherBookingList(
    @Query() payload: DispatcherGetBookingsDto,
    @Request() req,
  ) {
    return this.bookingService.dispatcherBookingList(
      payload,
      req?.payload?.user_id,
    );
  }

  @Get('download/invoice/:id')
  async generateInvoice(@Res() res: Response, @Param('id') id: string, @Headers('timezone') timezone: string) {
    return this.bookingService.getInvoice(res, id, timezone)
  }

  @Roles(UsersType.Staff)
  @RequirePermissions(StaffRoles.dispatcher)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'booking list created by dispather' })
  @Get('scheduled/dispatcher')
  scheduledBookingList(@Query() payload: DispatcherGetBookingsDto, @Request() req) {
    return this.bookingService.scheduledBookingList(payload, req.payload.user_id);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UsersType.Staff)
  @RequirePermissions(StaffRoles.dispatcher)
  @ApiOperation({ summary: 'create booking by dispatcher' })
  @Post('dispatcher')
  createBookingByDispatcher(
    @Body() createBookingDto: CreateBookingByDispatcherDto,
    @Request() req,
  ) {
    return this.bookingService.createBookingByDispatcher(
      createBookingDto,
      req.payload.user_id,
    );
  }

  @Roles(UsersType.Customer)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @Post('schedule_booking')
  @ApiOperation({ summary: 'Customer Create Schedule booking ' })
  schedule_booking(@Body() body: ScheduleBookingDto, @Request() req) {
    return this.bookingService.schedule_booking(body, req?.payload?.user_id);
  }

  @Roles(UsersType.Customer)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Customer update stops  ' })
  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() updateBookingDto: UpdateBookingDto,
    @Request() req,
  ) {
    return this.bookingService.update(updateBookingDto, id);
  }

  // @Roles(UsersType.Staff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @UseGuards(AuthGuard)
  @ApiOperation({
    summary: 'get available drivers also via available for booking ',
  })
  @Get('/driver/dispatcher')
  availableDriverforThisBooking(@Query() payload: DriverIdDto) {
    return this.bookingService.availableDriverforThisBooking(
      payload?.id,
      payload,
    );
  }

  @Roles(UsersType.Staff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @UseGuards(AuthGuard)
  @ApiOperation({
    summary: 'get available drivers also via available for booking ',
  })
  @Get('waitingForDriver/dispatcher')
  waitingForDriver(@Query() payload: DriverIdDto) {
    return this.bookingService.waitingForDriver(payload);
  }

  // @Roles(UsersType.Customer)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get booking detail for Customer & Driver ' })
  @Get(':id')
  view_booking(@Param('id') id: string, @Request() req) {
    return this.bookingService.get_booking(id, req.payload);
  }

  @Roles(UsersType.Customer, UsersType.Company, UsersType.Agent)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Customer check available rides' })
  @Post('available-rides')
  Available_rides(@Body() body: CalculateVehiclePriceDto, @Request() req) {
    // return this.bookingService.available_rides(body, req.payload.user_id);
    return this.availableRideService.availableRides(body, req.payload.user_id);
  }

  @Roles(UsersType.Staff)
  @ApiBearerAuth('authorization')
  @RequirePermissions(StaffRoles.dispatcher)
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Customer check available rides' })
  @Post('available-rides/dispatcher')
  availableRides(@Body() body: CalculateVehiclePriceDto, @Request() req) {
    return this.bookingService.availableRides(body, req.payload.user_id);
  }

  // @Roles(UsersType.Customer, UsersType.Staff)
  // @RequirePermissions(StaffRoles.dispatcher)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Available Coupons for booking' })
  @Get('available/coupons')
  Available_coupons(@Query() body: AvailableCouponDto, @Request() req) {
    return this.bookingService.available_coupons(body, req.payload.user_id);
  }

  @Roles(UsersType.Customer)
  // @RequirePermissions(StaffRoles.dispatcher)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'apply promo code for booking' })
  @Get('apply/promo/code')
  promo_code(@Query('promo_code') promo_code: string, @Request() req) {
    return this.bookingService.ApplyPromoCode(
      promo_code,
      req,
      req.payload.user_id,
    );
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver accept booking request' })
  @Put('accept-booking/:id')
  Accept_booking(@Param('id') id: string, @Request() req) {
    return this.bookingService.accept_booking(id, req.payload.user_id);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver decline booking request' })
  @Put('decline-booking/:id')
  decline_booking(@Param('id') id: string, @Request() req) {
    return this.bookingService.decline_booking(id, req.payload.user_id);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver marked as arrived at the pick-up location' })
  @Put('ride/status')
  RideStatus(@Query() body: RideStatus) {
    return this.bookingService.RideStatus(body);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver marked as completed the ride' })
  @Put('ride-completed/:id')
  RideCompleted(
    @Param('id') id: string,
    @Query('toll_amount') tollAmount: number,
    @Request() req,
    @Query('parcel_img') parcel_img: string
  ) {
    return this.bookingService.Ride_Completed(
      id,
      tollAmount,
      req.payload.user_id,
      parcel_img
    );
  }

  @Roles(UsersType.Customer)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Customer add tip for driver' })
  @Put('add-tip/:id')
  AddTip(@Param('id') id: string, @Body() body: AddtipDto, @Request() req) {
    return this.bookingService.add_tip(id, body, req, req.payload.user_id);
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
    return this.bookingService.booking_cancelled(id, body, req.payload, req);
  }

  @Roles(UsersType.Staff)
  @RequirePermissions(StaffRoles.BOOKINGS)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'dispatcher broadcast request' })
  @Put('broadcast/request/:id')
  broadcastRequest(@Param('id') id: string, @Request() req) {
    return this.bookingService.broadCastRequest(id, req.payload, req?.fleet_id);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Marked as booking cancelled' })
  @Put('cancel/request/:id')
  cancel_request(@Param('id') id: string, @Request() req) {
    return this.bookingService.cancel_request(id, req.payload.user_id);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'confirm recive payment' })
  @Put('recived/payment/:id')
  recived_payment(@Param('id') id: string, @Request() req) {
    return this.bookingService.recived_payment(id, req.payload.user_id);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Bookings listing for driver, customer and agent' })
  @Get('/listing/status')
  booking_listing(@Query() body: BookingStatusDto, @Request() req) {
    return this.bookingService.booking_listing(body, req.payload);
  }

  @ApiOperation({ summary: 'Get available drivers list - available for booking ' })
  @Get('/dispatcher/driver/list')
  listOfDriverForAssinByDispatcher(@Query() dto: DriverListOnDispatcherForAssignDto, @Request() req) {
    return this.bookingService.listOfDriverForAssinByDispatcher(req, dto);
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'get the status of order' })
  @Get('/get-order-status/:id')
  getOrderDetails(@Param('id') id: string) {
    return this.bookingService.getOrderDetails(id)
  }


  @Roles(UsersType.admin, UsersType.Staff)
  @RequirePermissions(StaffRoles.BOOKINGS)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Bookings listing for admin' })
  @Get('/admin/listing')
  AdminBookingListing(@Query() body: findBookingDto) {
    return this.bookingService.AdminBookingListing(body);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @RequirePermissions(StaffRoles.BOOKINGS)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Bookings listing for admin' })
  @Get('/admin/listing/export')
  AdminBookingListingExport(@Query() body: findBookingDto) {
    return this.bookingService.AdminBookingListingExport(body);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @RequirePermissions(StaffRoles.BOOKINGS)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Bookings listing for admin' })
  @Get('/logs/:id')
  BookingLogs(@Param('id') id: string) {
    return this.bookingService.BookingLogs(id);
  }

  @Roles(UsersType.admin, UsersType.Staff)
  @RequirePermissions(StaffRoles.BOOKINGS)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Bookings listing for admin' })
  @Get('detail/admin/:id')
  AdminBookingDetail(@Param('id') id: string) {
    return this.bookingService.AdminBookingDetail(id);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'confirm recive payment' })
  @Put('update/tip/payment_type')
  update_booking(@Body() body: UpdateTipPaymentTypeDto, @Request() req) {
    return this.bookingService.updateBookingInfo(body, req.payload.user_id);
  }

  @Roles(UsersType.Customer)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Bookings listing for admin' })
  @Get('check/schedule/ride')
  CheckScheduleRide(@Request() req, @Query() query) {
    return this.bookingService.CheckScheduleBooking(req.payload.user_id, query);
  }

  @Roles(UsersType.Customer)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @Get('check/coupon/:coupon_id')
  CheckCoupon(@Param('coupon_id') coupon_id: string) {
    return this.bookingService.CheckCoupon(coupon_id);
  }

  @Get('dispatch/Booking/Drivers')
  dispatchBookingDrivers() {
    return this.bookingService.dispatchBookingDrivers();
  }

  @Roles(UsersType.Staff, UsersType.admin, UsersType.Fleet, UsersType.FleetStaff)
  @RequirePermissions(StaffRoles.dispatcher)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver marked as arrived at the pick-up location' })
  @Put(':id/assign-driver')
  assignADriver(@Param('id') id: string, @Body() payload: AssignDriverDto, @Request() req) {
    return this.bookingService.assignADriver(id, payload, req.payload.user_id, req?.fleet_id);
  }

  @Roles(UsersType.Staff, UsersType.admin)
  @RequirePermissions(StaffRoles.dispatcher)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Driver marked as arrived at the pick-up location' })
  @Put(':id/assign-fleet')
  assignAFleet(@Param('id') id: string, @Body() payload: AssignFleetDto, @Request() req) {
    return this.bookingService.assignAFleet(id, payload);
  }

  @Post('admin/calculate/pricing')
  calculatePricingOnAdmin(@Body() dto: CalculatePricingOnAdminDto): Promise<any> {
    return this.createBookingService.calculatePricingOnAdmin(dto);
  }

}
