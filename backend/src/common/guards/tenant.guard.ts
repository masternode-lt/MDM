import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthenticatedUser } from '../decorators/current-user.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/**
 * KRITINIS guard'as: užtikrina, kad URL'e esantis `:slug` atitinka
 * JWT'e užfiksuotą tenantSlug'ą. Tai pirmoji apsaugos linija nuo
 * cross-tenant duomenų nutekėjimo (PROMPT.md 2.1, ADR-001).
 *
 * Veikimo logika:
 *  - Public endpoint'ams — praleidžia.
 *  - Maršrutams be `:slug` — praleidžia (ne tenant-scoped).
 *  - SUPER_ADMIN: pagal ADR-012 NEGALI prieiti tenant turinio
 *    endpoint'ų — net jei URL'e nurodytas slug'as, grąžinam 403.
 *  - Tenant rolėms: slug'as URL'e PRIVALO sutapti su JWT.tenantSlug;
 *    bet koks neatitikimas — 403.
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest();
    const urlSlug: string | undefined = req.params?.slug;

    // Ne tenant-scoped maršrutas — guard'as netaikomas
    if (!urlSlug) return true;

    const user = req.user as AuthenticatedUser | undefined;
    if (!user) throw new ForbiddenException('Nera autentifikuoto vartotojo');

    // BUG-E (CLAUDE.md): SUPER_ADMIN gali pasiekti `/platform/*` route'us
    // (tenant metaduomenys, stats, sukūrimas, pašalinimas). Tai NĖRA tenant
    // TURINIO prieiga (audit log, devices, users) — tai platform valdymo
    // route'ai, skirti būtent SUPER_ADMIN'ui (ADR-012 leidžia metaduomenis).
    const path: string = req.path || req.url || '';
    const isPlatformRoute = path.startsWith('/platform/') || path.startsWith('/api/platform/');

    // SUPER_ADMIN izoliuotas nuo tenant TURINIO (ADR-012), bet platformos
    // valdymo route'uose — turi pilną prieigą.
    if (user.role === 'SUPER_ADMIN') {
      if (isPlatformRoute) return true;
      throw new ForbiddenException(
        'SUPER_ADMIN negali pasiekti tenant turinio. Naudokite /platform/* endpoint\'us.',
      );
    }

    // Tenant slug iš JWT PRIVALO sutapti su URL slug'u
    if (!user.tenantSlug || user.tenantSlug !== urlSlug) {
      throw new ForbiddenException(
        `Prieiga uždrausta: vartotojas nepriklauso tenant'ui "${urlSlug}".`,
      );
    }

    return true;
  }
}
