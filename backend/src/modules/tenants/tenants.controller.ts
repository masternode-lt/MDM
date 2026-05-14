import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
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

  @Get(':slug')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Vienas tenant pagal slug' })
  @ApiResponse({ status: 200 })
  @ApiResponse({ status: 404, description: 'Tenant nerastas' })
  findOne(@Param('slug') slug: string) {
    return this.tenants.findBySlug(slug);
  }

  @Patch(':slug')
  @Roles('SUPER_ADMIN')
  @Audit({ action: AuditAction.TENANT_UPDATED, resourceType: 'tenant' })
  @ApiOperation({ summary: 'Atnaujinti tenant metaduomenis' })
  update(@Param('slug') slug: string, @Body() dto: UpdateTenantDto) {
    return this.tenants.update(slug, dto);
  }

  @Put(':slug')
  @Roles('SUPER_ADMIN')
  @Audit({ action: AuditAction.TENANT_UPDATED, resourceType: 'tenant' })
  @ApiOperation({ summary: 'Atnaujinti tenant metaduomenis (PUT alias)' })
  updatePut(@Param('slug') slug: string, @Body() dto: UpdateTenantDto) {
    return this.tenants.update(slug, dto);
  }

  @Delete(':slug')
  @Roles('SUPER_ADMIN')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Ištrinti tenant (drop\'ina schemą + visus duomenis)' })
  @ApiResponse({ status: 204, description: 'Tenant ištrintas' })
  @ApiResponse({ status: 404, description: 'Tenant nerastas' })
  async delete(@Param('slug') slug: string) {
    await this.tenants.deleteTenant(slug);
  }

  @Get(':slug/stats')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Tenant statistika (kiekiai) — be turinio' })
  stats(@Param('slug') slug: string) {
    return this.tenants.getStats(slug);
  }
}
