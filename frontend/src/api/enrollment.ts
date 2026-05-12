import { apiClient } from './client';

export interface EnrollmentTokenRequest {
  policyId?: string;
  ttlMinutes?: number;
  oneTime?: boolean;
}

export interface EnrollmentTokenResponse {
  token: string;
  qrPngBase64: string;
  qrPdfBase64: string;
  expiresAt: string;
  oneTime: boolean;
}

export async function createEnrollmentToken(
  tenantSlug: string,
  body: EnrollmentTokenRequest,
): Promise<EnrollmentTokenResponse> {
  const { data } = await apiClient.post<EnrollmentTokenResponse>(
    `/tenants/${tenantSlug}/enrollment/tokens`,
    body,
  );
  return data;
}

export interface BulkEnrollmentResult {
  generated: number;
  failed: number;
  zipBase64: string;
}

export async function createBulkEnrollmentTokens(
  tenantSlug: string,
  formData: FormData,
): Promise<BulkEnrollmentResult> {
  const { data } = await apiClient.post<BulkEnrollmentResult>(
    `/tenants/${tenantSlug}/enrollment/bulk`,
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  );
  return data;
}
