import { Body, Controller, Get, Param, Post, Put, Request, UseGuards } from '@nestjs/common';
import { BankService } from './bank.service';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AddBankDto, editBankDto } from './dto/bank.dto';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { UsersType } from 'src/auth/role/user.role';
import { Roles } from 'src/auth/decorators/role.decorators';
import { RolesGuard } from 'src/auth/guard/role.guard';

@ApiTags('bank')
@Controller('bank')
export class BankController {
  constructor(private readonly bankService: BankService) { }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @Get("fleet")
  getFleetBankDetails(@Request() req) {
    return this.bankService.getFleetBankDetails(req.fleet_id)
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'add bank' })
  @Post()
  addBank(@Body() body: AddBankDto, @Request() req) {
    return this.bankService.addBank(body, req.payload.user_id, req)
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'add bank' })
  @Get()
  GetBank(@Request() req) {
    return this.bankService.get_bank_detail(req.payload.user_id)
  }


  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'add bank' })
  @Put()
  editBank(@Body() body: editBankDto, @Request() req) {
    return this.bankService.editBank(body, req)
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'add bank' })
  @Post('fleet')
  addFleetBank(@Body() body: AddBankDto, @Request() req) {
    return this.bankService.addFleetBank(body, req.fleet_id)
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'add bank' })
  @Get('fleet')
  GetFleetBank(@Request() req) {
    return this.bankService.get_fleet_bank_detail(req.fleet_id)
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'edit fleet bank' })
  @Put('fleet')
  editFleetBank(@Body() body: editBankDto, @Request() req) {
    return this.bankService.editFleetBank(body, req.fleet_id)
  }

  @Roles(UsersType.Fleet, UsersType.FleetStaff, UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'add scanner for driver' })
  @Post('scanner')
  addScanner(@Body() body: any, @Request() req) {
    return this.bankService.addScanner(body, req.payload.user_id)
  }

  @Roles(UsersType.Driver)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'get scanner for driver' })
  @Get('scanner')
  getScanner(@Request() req) {
    return this.bankService.getScanner(req.payload.user_id)
  }

  @ApiBearerAuth('authorization')
  @ApiOperation({ summary: 'get driver bank' })
  @Get("/:id")
  GetDriverBank(@Param() id: any) {
    return this.bankService.getDriverBankDetails(id)
  }
}