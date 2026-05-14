import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { DevicesService } from './devices.service';
import { CreateDeviceDto } from './dto/create-device.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Audit } from '../../common/interceptors/audit.interceptor';
import { AuditAction } from '../audit/enums/audit-action.enum';

@ApiTags('devices')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tenants/:slug/devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Get()
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER')
  @ApiOperation({ summary: 'Tenant įrenginių sąrašas' })
  @ApiResponse({ status: 200 })
  list(@Param('slug') slug: string) {
    return this.devices.list(slug);
  }

  @Get(':id')
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER')
  @ApiOperation({ summary: 'Įrenginio detales' })
  get(@Param('slug') slug: string, @Param('id') id: string) {
    return this.devices.findById(slug, id);
  }

  @Post()
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR')
  @HttpCode(201)
  @Audit({ action: AuditAction.DEVICE_CREATED, resourceType: 'device' })
  @ApiOperation({ summary: 'Sukurti įrenginio įrašą (paprastai per enrollment)' })
  create(@Param('slug') slug: string, @Body() dto: CreateDeviceDto) {
    return this.devices.create(slug, dto);
  }

  @Patch(':id')
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR')
  @Audit({ action: AuditAction.DEVICE_UPDATED, resourceType: 'device' })
  @ApiOperation({ summary: 'Atnaujinti įrenginio metaduomenis' })
  update(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() dto: UpdateDeviceDto,
  ) {
    return this.devices.update(slug, id, dto);
  }

  @Put(':id')
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR')
  @Audit({ action: AuditAction.DEVICE_UPDATED, resourceType: 'device' })
  @ApiOperation({ summary: 'Atnaujinti įrenginio metaduomenis (PUT alias)' })
  updatePut(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() dto: UpdateDeviceDto,
  ) {
    return this.devices.update(slug, id, dto);
  }

  @Delete(':id')
  @Roles('TENANT_ADMIN')
  @HttpCode(204)
  @Audit({ action: AuditAction.DEVICE_DELETED, resourceType: 'device' })
  @ApiOperation({ summary: 'Ištrinti įrenginio įrašą' })
  delete(@Param('slug') slug: string, @Param('id') id: string) {
    return this.devices.delete(slug, id);
  }
}
