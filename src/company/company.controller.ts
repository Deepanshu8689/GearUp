import { Controller, Get, Post, Body, Patch, Param, Delete, Req, Query, Put, UseGuards } from '@nestjs/common';
import { CompanyService } from './company.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { BlockUnblockStaffDto, CreateCompanyStaffDto, DashboardCardDto, GetCompanyStaffQueryDto, ListCompanyBookingDto, UpdateCompanyDto } from './dto/update-company.dto';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from 'src/auth/guard/auth.guard';

@ApiTags('Company')
@Controller('company')
export class CompanyController {
  constructor(private readonly companyService: CompanyService) { }

  @Post()
  create(@Body() createCompanyDto: CreateCompanyDto) {
    return this.companyService.create(createCompanyDto);
  }

  @Get('list')
  findAll(@Query() query: ListCompanyBookingDto) {
    return this.companyService.findAll(query);
  }

  // @Get(':id')
  // findOne(@Param('id') id: string) {
  //   return this.companyService.findOne(+id);
  // }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() updateCompanyDto: UpdateCompanyDto,
  ) {
    return this.companyService.update(id, updateCompanyDto);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @Get('dashboard/card')
  getDashbord(@Req() req: any, @Query() dto: DashboardCardDto) {
    return this.companyService.getDashbord(req, dto);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @Get('booking')
  getCompanyBookings(@Req() req: any, @Query() query: ListCompanyBookingDto) {
    return this.companyService.getCompanyBookings(req, query);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @Get('booking/:id')
  getCompanyBookingDetails(@Req() req: any, @Param('id') id: string) {
    return this.companyService.getCompanyBookingDetails(req, id);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @Get('invoice')
  getInvoices(@Req() req: any, @Query() query: ListCompanyBookingDto) {
    return this.companyService.getInvoices(req, query);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @Post('staff')
  async createCompanyStaff(@Req() req, @Body() body: CreateCompanyStaffDto) {
    return this.companyService.createCompanyStaff(req, body);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @Get('staff')
  async getCompanyStaffList(@Req() req, @Query() query: GetCompanyStaffQueryDto) {
    return this.companyService.getCompanyStaffList(req, query);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @Get('staff/:id')
  async getStaffById(@Param('id') id: string) {
    return this.companyService.getStaffById(id);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @Put('staff/:id')
  async updateCompanyStaff(@Param('id') id: string, @Body() body: CreateCompanyStaffDto) {
    return this.companyService.updateStaff(id, body);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @Patch('staff/block-unblock/:id')
  async blockUnblockStaff(
    @Param('id') id: string,
    @Body() body: BlockUnblockStaffDto
  ) {
    return this.companyService.blockUnblockStaff(id, body);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @Delete('staff/:id')
  async deleteCompanyStaff(@Param('id') id: string) {
    return this.companyService.removeStaff(id);
  }

  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard)
  @Put('credit-limit/:id/:amount')
  async updateCreaditLimitByAdmin(@Param('id') id: string, @Param('amount') amount: number) {
    return this.companyService.updateCreaditLimitByAdmin(id, amount);
  }
}
