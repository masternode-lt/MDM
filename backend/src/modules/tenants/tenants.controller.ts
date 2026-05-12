import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { TenantsService } from './tenants.service';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Audit } from '../../common/interceptors/audit.interceptor';
import { AuditAction } from '../audit/enums/audit-action.enum';

@ApiTags('platform-tenants')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('platform/tenants')
export class TenantsController {
  constructor(private readonly tenants: TenantsService) {}

  @Get()
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Tenant\'ų sąrašas (tik metaduomenys, NE turinys)' })
  @ApiResponse({ status: 200 })
  list() {
    return this.tenants.list();
  }

  @Post()
  @Roles('SUPER_ADMIN')
  @HttpCode(201)
  @Audit({ action: AuditAction.TENANT_CREATED, resourceType: 'tenant' })
  @ApiOperation({ summary: 'Sukurti naują tenant\'ą (sukuria atskirą PG schemą)' })
  create(@Body() dto: CreateTenantDto) {
    return this.tenants.create(dto);
  }

  @Patch(':slug')
  @Roles('SUPER_ADMIN')
  @Audit({ action: AuditAction.TENANT_UPDATED, resourceType: 'tenant' })
  @ApiOperation({ summary: 'Atnaujinti tenant metaduomenis' })
  update(@Param('slug') slug: string, @Body() dto: UpdateTenantDto) {
    return this.tenants.update(slug, dto);
  }

  @Get(':slug/stats')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Tenant statistika (kiekiai) — be turinio' })
  stats(@Param('slug') slug: string) {
    return this.tenants.getStats(slug);
  }
}
