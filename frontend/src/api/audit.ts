import { apiClient, rawClient } from './client';
import type { AuditEntry, AuditExportRequest, AuditFilters } from '@/types/audit';

export interface AuditListResponse {
  data: AuditEntry[];
  total: number;
  page: number;
  pageSize: number;
}

// Backend grąžina audit array tiesiogiai su snake_case laukais
// (žr. backend/src/modules/audit/entities/audit-log.entity.ts). UI naudoja
// camelCase + pagination wrapper'į.
type ApiAuditRow = {
  id: string;
  timestamp: string;
  actor_user_id?: string | null;
  actor_email?: string | null;
  action: string;
  resource_type?: string | null;
  resource_id?: string | null;
  before_json?: unknown;
  after_json?: unknown;
  ip?: string | null;
  user_agent?: string | null;
  success: boolean;
  error_message?: string | null;
};

function fromApiAudit(r: ApiAuditRow): AuditEntry {
  return {
    id: r.id,
    timestamp: r.timestamp,
    actorUserId: r.actor_user_id ?? undefined,
    actorEmail: r.actor_email ?? undefined,
    action: r.action as AuditEntry['action'],
    resourceType: r.resource_type ?? undefined,
    resourceId: r.resource_id ?? undefined,
    beforeJson: r.before_json ?? undefined,
    afterJson: r.after_json ?? undefined,
    ip: r.ip ?? undefined,
    userAgent: r.user_agent ?? undefined,
    success: r.success,
    errorMessage: r.error_message ?? undefined,
  };
}

export async function listAudit(
  tenantSlug: string,
  filters: AuditFilters = {},
): Promise<AuditListResponse> {
  const params: Record<string, string | number | boolean> = {};
  if (filters.from) params.from = filters.from;
  if (filters.to) params.to = filters.to;
  if (filters.actor) params.actor = filters.actor;
  if (filters.resourceType) params.resource = filters.resourceType;
  if (filters.actions?.length) params.action = filters.actions[0];
  if (filters.success !== undefined) params.success = filters.success;
  const pageSize = filters.pageSize ?? 50;
  const page = filters.page ?? 1;
  params.limit = pageSize;
  params.offset = (page - 1) * pageSize;

  const { data } = await apiClient.get<ApiAuditRow[] | AuditListResponse>(
    `/tenants/${tenantSlug}/audit`,
    { params },
  );

  // Backend gali grąžinti arba paged objekt'ą, arba plain array (current default).
  if (Array.isArray(data)) {
    const mapped = data.map(fromApiAudit);
    return { data: mapped, total: mapped.length, page, pageSize };
  }
  return data;
}

export interface AuditExportArtifacts {
  data: Blob;
  manifest: Blob | null;
  filename: string;
  manifestFilename: string | null;
}

// The backend returns a multipart-ish payload: { dataBase64, manifestBase64,
// filename }. We turn it back into blobs the browser can download. The export
// is recorded as AUDIT_EXPORTED in the audit log itself by the backend.
export async function exportAudit(
  tenantSlug: string,
  body: AuditExportRequest,
): Promise<AuditExportArtifacts> {
  const { data } = await rawClient.post<{
    dataBase64: string;
    manifestBase64?: string | null;
    filename: string;
    contentType: string;
  }>(`/tenants/${tenantSlug}/audit/export`, body);

  const decoded = atob(data.dataBase64);
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i += 1) bytes[i] = decoded.charCodeAt(i);
  const dataBlob = new Blob([bytes], { type: data.contentType });

  let manifestBlob: Blob | null = null;
  let manifestFilename: string | null = null;
  if (data.manifestBase64) {
    const m = atob(data.manifestBase64);
    const mb = new Uint8Array(m.length);
    for (let i = 0; i < m.length; i += 1) mb[i] = m.charCodeAt(i);
    manifestBlob = new Blob([mb], { type: 'text/plain' });
    manifestFilename = `${data.filename}.sha256`;
  }

  return {
    data: dataBlob,
    manifest: manifestBlob,
    filename: data.filename,
    manifestFilename,
  };
}
