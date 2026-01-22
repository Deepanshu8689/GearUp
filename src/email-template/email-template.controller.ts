import {
    Body,
    Controller,
    Get,
    Param,
    Post,
    Put,
    Query,
    UseGuards,
    Req
} from '@nestjs/common';

import { EmailTemplateService } from './email-template.service';

import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { Roles } from 'src/auth/decorators/role.decorators';
import { UsersType } from 'src/auth/role/user.role';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { CreateEmailTemplateDto, TestEmailDto, UpdateEmailTemplateDto } from './dto/emailtemplate.dto';

@ApiTags('Email Template')
    @Controller('email-template')
    
export class EmailTemplateController {
    constructor(private readonly service: EmailTemplateService) { }

    @Roles(UsersType.admin)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Create new email template' })
    @Post()
    create(@Body() dto: CreateEmailTemplateDto) {
        return this.service.create(dto);
    }



    @Roles(UsersType.admin)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'List all email templates (paginated)' })
    @Get()
    findAll(
        @Query('page') page: number,
        @Query('limit') limit: number,
    ) {
        return this.service.findAll(page, limit);
    }

    // ---------------- GET SINGLE TEMPLATE ----------------
    @Roles(UsersType.admin)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Get an email template by name' })
    @Get(':name')
    findOne(@Param('name') name: string) {
        return this.service.findOne(name);
    }

    // ---------------- UPDATE TEMPLATE ----------------
    @Roles(UsersType.admin)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Update email template by name' })
    @Put(':name')
    update(
        @Param('name') name: string,
        @Body() dto: UpdateEmailTemplateDto,
    ) {
        return this.service.update(name, dto);
    }

    @Post('test-email')
    testEmail(@Body() dto: TestEmailDto, @Req() req) {
        return this.service.testEmail(dto, req);
    }
}
