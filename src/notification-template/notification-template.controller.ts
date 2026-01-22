import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Post,
    Put,
    Query,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiOperation,
    ApiQuery,
    ApiTags,
} from '@nestjs/swagger';

import { NotificationTemplateService } from './notification-template.service';
import {
    CreateNotificationTemplateDto,
    UpdateNotificationTemplateDto,
} from './dto/notification-template.dto';

import { AuthGuard } from 'src/auth/guard/auth.guard';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { Roles } from 'src/auth/decorators/role.decorators';
import { UsersType } from 'src/auth/role/user.role';

@ApiTags('Notification Template')
@Controller('notification-template')
export class NotificationTemplateController {
    constructor(private readonly service: NotificationTemplateService) { }

    // ---------- CREATE ----------
    @Roles(UsersType.admin)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Create notification template' })
    @Post()
    create(@Body() dto: CreateNotificationTemplateDto) {
        return this.service.create(dto);
    }

    // ---------- LIST ----------
    @Roles(UsersType.admin)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Get all notification templates' })
    @ApiQuery({ name: 'key', required: false })
    @ApiQuery({ name: 'page', required: false })
    @ApiQuery({ name: 'limit', required: false })
    @Get()
    findAll(
        @Query('key') key?: string,
        @Query('page') page?: number,
        @Query('limit') limit?: number,
    ) {
        return this.service.findAll(key, page, limit);
    }

    // ---------- GET BY ID ----------
    @Roles(UsersType.admin)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Get notification template by ID' })
    @Get(':id')
    findOne(@Param('id') id: string) {
        return this.service.findOne(id);
    }

    // ---------- UPDATE ----------
    @Roles(UsersType.admin)
    @UseGuards(AuthGuard, RolesGuard)
    @ApiBearerAuth('authorization')
    @ApiOperation({ summary: 'Update notification template' })
    @Put(':id')
    update(
        @Param('id') id: string,
        @Body() dto: UpdateNotificationTemplateDto,
    ) {
        return this.service.update(id, dto);
    }
}
