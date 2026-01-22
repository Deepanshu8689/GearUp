import { Controller, Get, Post, Body, Patch, Param, Delete, Put, Query } from '@nestjs/common';
import { ManageManufactureService } from './manage-manufacture.service';
import { CreateManufactureDto, ListManufactureDto, UpdateManufactureDto } from './dto/create-manage-manufacture.dto';
import { ApiTags } from '@nestjs/swagger';

@ApiTags("Vehicle - Manage Manufacture")
@Controller('manage-manufacture')
export class ManageManufactureController {

  constructor(private readonly service: ManageManufactureService) { }

  @Post()
  create(@Body() dto: CreateManufactureDto) {
    return this.service.create(dto);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateManufactureDto) {
    return this.service.update(id, dto);
  }

  // @Get()
  // getAll(@Query() dto: ListManufactureDto) {
  //   return this.service.getAll(dto);
  // }

  @Get()
  getAllByVehicle(@Query('vehicle_id') vehicle_id: string) {
    return this.service.getAllByVehicle(vehicle_id);
  }

  @Delete(':id')
  delete(@Param('id') id: string) {
    return this.service.delete(id);
  }
}
