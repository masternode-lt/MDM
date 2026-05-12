import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AuditService } from './audit.service';
import { AuditExportService } from './audit-export.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Audit } from '../../common/interceptors/audit.interceptor';
import { AuditAction } from './enums/audit-action.enum';

@ApiTags('audit')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tenants/:slug/audit')
export class AuditController {
  constructor(
    private readonly audit: AuditService,
    private readonly exportService: AuditExportService,
  ) {}

  @Get()
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER')
  @ApiOperation({ summary: 'Audito įrašai (paginacija, filtravimas)' })
  list(
    @Param('slug') slug: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('action') action?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.audit.query(slug, {
      limit: limit ? Number(limit) : undefined,
      offset: offset ? Number(offset) : undefined,
      action,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    });
  }

  @Get('export/csv')
  @Roles('TENANT_ADMIN')
  @Audit({ action: AuditAction.AUDIT_EXPORTED, resourceType: 'audit_export' })
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @ApiOperation({ summary: 'Eksportuoti CSV su SHA-256 manifest header\'iu' })
  async exportCsv(@Param('slug') slug: string, @Res() res: Response): Promise<void> {
    const result = await this.exportService.exportCsv(slug);
    res.setHeader('Content-Disposition', `attachment; filename="${result.manifest.filename}"`);
    res.setHeader('X-Audit-Manifest', Buffer.from(JSON.stringify(result.manifest)).toString('base64'));
    res.setHeader('X-Audit-SHA256', result.manifest.sha256);
    res.send(result.content);
  }

  @Get('export/json')
  @Roles('TENANT_ADMIN')
  @Audit({ action: AuditAction.AUDIT_EXPORTED, resourceType: 'audit_export' })
  @Header('Content-Type', 'application/json; charset=utf-8')
  @ApiOperation({ summary: 'Eksportuoti JSON su SHA-256 manifest header\'iu' })
  async exportJson(@Param('slug') slug: string, @Res() res: Response): Promise<void> {
    const result = await this.exportService.exportJson(slug);
    res.setHeader('Content-Disposition', `attachment; filename="${result.manifest.filename}"`);
    res.setHeader('X-Audit-Manifest', Buffer.from(JSON.stringify(result.manifest)).toString('base64'));
    res.setHeader('X-Audit-SHA256', result.manifest.sha256);
    res.send(result.content);
  }
}
