import {
  Controller,
  UseGuards,
  Request,
  Get,
  Query,
  Body,
  Patch,
  Param,
  Delete,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/auth/decorators/role.decorators';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { StaffRoles, UsersType } from 'src/auth/role/user.role';
import { DocumentsTypeService } from './documents-type.service';
import * as dto from './dto';
import { RequirePermissions } from 'src/auth/decorators/require.permission.decorators';

@Controller('documents-type')
@ApiTags('Documents Type')
@ApiBearerAuth('authorization')
@Roles(UsersType.admin)
@UseGuards(AuthGuard, RolesGuard)
@RequirePermissions(StaffRoles.DRIVERSREQUESTED, StaffRoles.DOCSUPDATED)
export class DocumentsTypeController {
  constructor(private documentsService: DocumentsTypeService) { }

  @Get()
  @ApiOperation({ summary: 'Get all documents' })
  async getAllDocuments(
    @Request() req: any,
    @Query() dto: dto.document.GetPaginationDto,
  ) {
    return this.documentsService.getAllDocuments(req, dto);
  }


  @Put()
  @ApiOperation({ summary: 'Add/ update an existing document' })
  async updateDocument(
    @Body() dto: dto.update_document.AddUpdateDocumentDto,
    @Request() req: any,
  ) {
    return this.documentsService.updateDocument(req, dto);
  }


}
