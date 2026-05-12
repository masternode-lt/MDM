import { SetMetadata } from '@nestjs/common';

export type Role =
  | 'SUPER_ADMIN'
  | 'TENANT_ADMIN'
  | 'TENANT_OPERATOR'
  | 'TENANT_VIEWER';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
