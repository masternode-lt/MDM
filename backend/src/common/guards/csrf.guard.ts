import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Request } from 'express';

/**
 * Double-submit cookie CSRF apsauga (ADR-019).
 *
 * Klientas turi turėti `csrf-token` cookie (sameSite=strict) ir tą pačią
 * reikšmę išsiųsti per `X-CSRF-Token` header'į. Jei neatitinka — 403.
 *
 * Taikoma tik state-changing endpoint'ams (POST/PUT/PATCH/DELETE).
 * GET/HEAD/OPTIONS — praleidžiama.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const method = req.method.toUpperCase();

    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return true;
    }

    const cookieToken = req.cookies?.['csrf-token'];
    const headerToken =
      (req.headers['x-csrf-token'] as string) || (req.headers['X-CSRF-Token'] as string);

    if (!cookieToken || !headerToken || cookieToken !== headerToken) {
      throw new ForbiddenException('CSRF token validacija nepavyko');
    }
    return true;
  }
}
