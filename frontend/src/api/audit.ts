import { apiClient, rawClient } from './client';
import type { AuditEntry, AuditExportRequest, AuditFilters } from '@/types/audit';

export interface AuditListResponse {
  data: AuditEntry[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listAudit(
  tenantSlug: string,
  filters: AuditFilters = {},
): Promise<AuditListResponse> {
  const params: Record<string, string | number | boolean> = {};
  if (filters.from) params.from = filters.from;
  if (filters.to) params.to = filters.to;
  if (filters.actor) params.actor = filters.actor;
  if (filters.resourceType) params.resourceType = filters.resourceType;
  if (filters.actions?.length) params.actions = filters.actions.join(',');
  if (filters.success !== undefined) params.success = filters.success;
  if (filters.page) params.page = filters.page;
  if (filters.pageSize) params.pageSize = filters.pageSize;

  const { data } = await apiClient.get<AuditListResponse>(`/tenants/${tenantSlug}/audit`, {
    params,
  });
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
