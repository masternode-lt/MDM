import { Injectable } from '@nestjs/common';
import { stringify } from 'csv-stringify/sync';
import { createHash } from 'crypto';
import { AuditService } from './audit.service';

export interface ExportManifest {
  tenantSlug: string;
  exportedAt: string;
  recordCount: number;
  format: 'csv' | 'json';
  sha256: string;
  filename: string;
}

/**
 * Audit eksportas su SHA-256 chain-of-custody manifest'u (PROMPT.md 2.5).
 *
 * Manifest'as įrašomas atskirai. Importavus į forensics — galima verifikuoti,
 * kad failas nepakeistas po eksporto.
 */
@Injectable()
export class AuditExportService {
  constructor(private readonly audit: AuditService) {}

  async exportCsv(
    tenantSlug: string,
    range?: { from?: Date; to?: Date },
  ): Promise<{ content: string; manifest: ExportManifest }> {
    const records = await this.audit.query(tenantSlug, {
      limit: 1_000_000,
      from: range?.from,
      to: range?.to,
    });
    const csv = stringify(records, {
      header: true,
      columns: [
        'id',
        'timestamp',
        'tenant_slug',
        'actor_user_id',
        'actor_email',
        'action',
        'resource_type',
        'resource_id',
        'ip',
        'user_agent',
        'success',
        'error_message',
        'category',
      ],
    });
    const filename = `audit-${tenantSlug}-${new Date().toISOString().slice(0, 10)}.csv`;
    return {
      content: csv,
      manifest: this.buildManifest(tenantSlug, csv, records.length, 'csv', filename),
    };
  }

  async exportJson(
    tenantSlug: string,
    range?: { from?: Date; to?: Date },
  ): Promise<{ content: string; manifest: ExportManifest }> {
    const records = await this.audit.query(tenantSlug, {
      limit: 1_000_000,
      from: range?.from,
      to: range?.to,
    });
    const content = JSON.stringify(records, null, 2);
    const filename = `audit-${tenantSlug}-${new Date().toISOString().slice(0, 10)}.json`;
    return {
      content,
      manifest: this.buildManifest(tenantSlug, content, records.length, 'json', filename),
    };
  }

  private buildManifest(
    tenantSlug: string,
    content: string,
    count: number,
    format: 'csv' | 'json',
    filename: string,
  ): ExportManifest {
    return {
      tenantSlug,
      exportedAt: new Date().toISOString(),
      recordCount: count,
      format,
      sha256: createHash('sha256').update(content, 'utf8').digest('hex'),
      filename,
    };
  }
}
