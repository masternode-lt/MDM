import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Audit } from '../../common/interceptors/audit.interceptor';
import { AuditAction } from '../audit/enums/audit-action.enum';
import { SiemService } from './siem.service';
import { SentinelConfigDto } from './dto/sentinel-config.dto';
import { TestConnectionDto } from './dto/test-connection.dto';

/**
 * Tenant'o SIEM konfigūracijos endpoint'ai.
 *
 * Pasiekiama tik `TENANT_ADMIN` rolėje (kiti negali matyti credentials'ų).
 *
 * Path'as — `/tenants/:slug/siem` (tenant-scope per :slug, kaip ir audit/user
 * endpoint'ai).
 */
@ApiTags('siem')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tenants/:slug/siem')
export class SiemController {
  constructor(private readonly siem: SiemService) {}

  @Get('configs')
  @Roles('TENANT_ADMIN')
  @ApiOperation({ summary: 'Tenant\'o SIEM konfigūracijų sąrašas (be slaptų laukų)' })
  @ApiResponse({ status: 200 })
  listConfigs(@Param('slug') slug: string) {
    return this.siem.listConfigsForUi(slug);
  }

  @Put('configs/sentinel')
  @Roles('TENANT_ADMIN')
  @HttpCode(200)
  @Audit({ action: AuditAction.SETTINGS_CHANGED, resourceType: 'siem_config_sentinel' })
  @ApiOperation({ summary: 'Įrašyti / atnaujinti Microsoft Sentinel konfigūraciją' })
  @ApiResponse({ status: 200, description: 'Konfigūracija įrašyta (clientSecret šifruojamas)' })
  @ApiResponse({ status: 400, description: 'Negaliojantis DTO formatas' })
  upsertSentinel(@Param('slug') slug: string, @Body() dto: SentinelConfigDto) {
    return this.siem.upsertSentinelConfig(slug, dto);
  }

  @Post('test-connection')
  @Roles('TENANT_ADMIN')
  @HttpCode(200)
  @Audit({ action: AuditAction.SETTINGS_CHANGED, resourceType: 'siem_test_connection' })
  @ApiOperation({ summary: 'Testuoti pasirinkto SIEM adapter\'io ryšį' })
  @ApiResponse({ status: 200, description: 'Test rezultatas (success/message/latencyMs)' })
  @ApiResponse({ status: 404, description: 'Pasirinktam adapter\'iui nėra konfigūracijos' })
  testConnection(@Param('slug') slug: string, @Body() dto: TestConnectionDto) {
    return this.siem.testConnection(slug, dto.adapterName);
  }

  @Post('flush')
  @Roles('TENANT_ADMIN')
  @HttpCode(200)
  @ApiOperation({ summary: 'Manualinis flush — užforce\'ina eilėje esančius įvykius' })
  @ApiResponse({ status: 200, description: 'Grąžina pending count ir resume rezultatą' })
  flush() {
    return this.siem.manualFlush();
  }
}
