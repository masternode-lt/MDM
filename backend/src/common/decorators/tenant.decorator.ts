import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Grąžina tenant slug'ą iš URL parametro (`:slug`).
 * Suderintinai naudojamas su TenantGuard, kuris jau patvirtino
 * kad slug atitinka JWT'e esantį tenantSlug'ą.
 */
export const TenantSlug = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const req = ctx.switchToHttp().getRequest();
    return req.params?.slug ?? req.tenantSlug;
  },
);
