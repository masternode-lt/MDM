import { apiClient } from './client';
import type {
  CatalogApp,
  CreatePolicyRequest,
  Policy,
  PolicyApp,
  PolicyType,
  UpdatePolicyRequest,
} from '@/types/policy';

// Backend grąžina AMAPI-aligned strukturą (kioskMode/kioskApp/allowedApps/...).
// UI tikisi struktūros su `type`, `apps`, `restrictions`, `security`, `network`, `updates`.
// Pilnas perdesign'as — BUG-011 (DEFERRED). Mapping kol kas užtikrina, kad puslapis nesulūžtų.
type ApiPolicy = {
  id: string;
  name: string;
  description?: string | null;
  kioskMode?: boolean;
  kioskApp?: string | null;
  allowedApps?: Array<{ packageName: string; installType: string }>;
  blockedFeatures?: Record<string, unknown>;
  passwordPolicy?: Record<string, unknown>;
  updatePolicy?: { type?: string; startMinutes?: number; endMinutes?: number };
  networkPolicy?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

function fromApiPolicy(p: ApiPolicy): Policy {
  const type: PolicyType = p.kioskMode ? 'KIOSK' : 'FULLY_MANAGED';
  return {
    id: p.id,
    name: p.name,
    description: p.description ?? undefined,
    type,
    kioskAppPackage: p.kioskApp ?? undefined,
    apps: (p.allowedApps ?? []).map((a) => ({
      packageName: a.packageName,
      installType: (a.installType as PolicyApp['installType']) ?? 'AVAILABLE',
    })),
    restrictions: {
      camera: false,
      bluetooth: false,
      usbDebugging: false,
      screenCapture: false,
      factoryReset: false,
      installUnknownSources: false,
      safeBoot: false,
      addUser: false,
      microphone: false,
      location: false,
    },
    security: {
      minPinLength: 6,
      biometricsAllowed: true,
      passwordQuality: 'ALPHANUMERIC',
    },
    network: { allowedWifiSsids: [], vpnRequired: false },
    updates: {
      mode: (p.updatePolicy?.type as 'AUTOMATIC' | 'POSTPONE' | 'WINDOWED') ?? 'AUTOMATIC',
    },
    version: 1,
    deviceCount: 0,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

type ApiCatalogApp = {
  packageName: string;
  displayName?: string | null;
  name?: string | null;
  iconUrl?: string | null;
};

function fromApiCatalogApp(a: ApiCatalogApp): CatalogApp {
  return {
    packageName: a.packageName,
    name: a.displayName ?? a.name ?? a.packageName,
    iconUrl: a.iconUrl ?? undefined,
  };
}


export async function listPolicies(tenantSlug: string): Promise<Policy[]> {
  const { data } = await apiClient.get<ApiPolicy[]>(`/tenants/${tenantSlug}/policies`);
  return data.map(fromApiPolicy);
}

export async function getPolicy(tenantSlug: string, id: string): Promise<Policy> {
  const { data } = await apiClient.get<ApiPolicy>(`/tenants/${tenantSlug}/policies/${id}`);
  return fromApiPolicy(data);
}

export async function createPolicy(
  tenantSlug: string,
  body: CreatePolicyRequest,
): Promise<Policy> {
  // BUG-011: frontend struktūra ≠ backend DTO. Iki perdesign'o siunčiam minimaliai —
  // backend priims `name` + optionalius kioskMode/kioskApp/allowedApps, ignoruos UI-only laukus.
  const payload: Record<string, unknown> = {
    name: body.name,
    description: body.description,
    kioskMode: body.type === 'KIOSK',
    kioskApp: body.type === 'KIOSK' ? body.kioskAppPackage : undefined,
    allowedApps: body.apps,
  };
  const { data } = await apiClient.post<ApiPolicy>(`/tenants/${tenantSlug}/policies`, payload);
  return fromApiPolicy(data);
}

export async function updatePolicy(
  tenantSlug: string,
  id: string,
  body: UpdatePolicyRequest,
): Promise<Policy> {
  const payload: Record<string, unknown> = {};
  if (body.name !== undefined) payload.name = body.name;
  if (body.description !== undefined) payload.description = body.description;
  if (body.type !== undefined) payload.kioskMode = body.type === 'KIOSK';
  if (body.kioskAppPackage !== undefined) payload.kioskApp = body.kioskAppPackage;
  if (body.apps !== undefined) payload.allowedApps = body.apps;
  const { data } = await apiClient.put<ApiPolicy>(`/tenants/${tenantSlug}/policies/${id}`, payload);
  return fromApiPolicy(data);
}

export async function deletePolicy(tenantSlug: string, id: string): Promise<void> {
  await apiClient.delete(`/tenants/${tenantSlug}/policies/${id}`);
}

// Managed Google Play catalog. Backend grąžina `displayName`, UI naudoja `name`.
export async function listCatalogApps(tenantSlug: string): Promise<CatalogApp[]> {
  const { data } = await apiClient.get<ApiCatalogApp[]>(`/tenants/${tenantSlug}/apps`);
  return data.map(fromApiCatalogApp);
}

export async function addCatalogApp(
  tenantSlug: string,
  body: { packageName: string; name: string },
): Promise<CatalogApp> {
  // Backend laukia `displayName` ir `installType`
  const { data } = await apiClient.post<ApiCatalogApp>(`/tenants/${tenantSlug}/apps`, {
    packageName: body.packageName,
    displayName: body.name,
    installType: 'AVAILABLE',
  });
  return fromApiCatalogApp(data);
}

export async function removeCatalogApp(tenantSlug: string, packageName: string): Promise<void> {
  await apiClient.delete(`/tenants/${tenantSlug}/apps/${encodeURIComponent(packageName)}`);
}
