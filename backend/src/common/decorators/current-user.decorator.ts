import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Autentifikuoto vartotojo payload'as iš JWT.
 */
export interface AuthenticatedUser {
  sub: string;            // user UUID
  email: string;
  role: 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'TENANT_OPERATOR' | 'TENANT_VIEWER';
  tenantId: string | null;     // null SUPER_ADMIN'ui
  tenantSlug: string | null;
  mfaVerified: boolean;
  sessionId: string;
}

export const CurrentUser = createParamDecorator(
  (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser | undefined;
    if (!user) return undefined;
    return data ? user[data] : user;
  },
);
