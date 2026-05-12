import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import { AuthenticatedUser } from '../decorators/current-user.decorator';
import { AuditService } from '../../modules/audit/audit.service';
import { AuditAction } from '../../modules/audit/enums/audit-action.enum';

export const AUDIT_KEY = 'audit';

export interface AuditMetadata {
  action: AuditAction;
  resourceType: string;
}

/**
 * Auto-audit interceptor'is: jei route'as pažymėtas `@Audit({...})`,
 * po sėkmingo request'o pabaigos įrašo audit įvykį tenant audit_log'e.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.get<AuditMetadata | undefined>(
      AUDIT_KEY,
      context.getHandler(),
    );
    if (!meta) return next.handle();

    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthenticatedUser | undefined;
    const startedAt = Date.now();

    return next.handle().pipe(
      tap({
        next: (result) => {
          this.auditService
            .log({
              action: meta.action,
              resourceType: meta.resourceType,
              resourceId: this.extractResourceId(result, req),
              actorUserId: user?.sub ?? null,
              actorEmail: user?.email ?? null,
              tenantSlug: user?.tenantSlug ?? req.params?.slug ?? null,
              ip: req.ip,
              userAgent: req.headers['user-agent'] ?? null,
              success: true,
              afterJson: this.sanitize(result),
              latencyMs: Date.now() - startedAt,
            })
            .catch((err) => this.logger.error(`Audit log nepavyko: ${err.message}`));
        },
        error: (err) => {
          this.auditService
            .log({
              action: meta.action,
              resourceType: meta.resourceType,
              resourceId: req.params?.id ?? null,
              actorUserId: user?.sub ?? null,
              actorEmail: user?.email ?? null,
              tenantSlug: user?.tenantSlug ?? req.params?.slug ?? null,
              ip: req.ip,
              userAgent: req.headers['user-agent'] ?? null,
              success: false,
              errorMessage: err?.message ?? String(err),
              latencyMs: Date.now() - startedAt,
            })
            .catch((logErr) =>
              this.logger.error(`Audit log nepavyko: ${logErr.message}`),
            );
        },
      }),
    );
  }

  private extractResourceId(result: unknown, req: { params?: Record<string, string> }): string | null {
    if (result && typeof result === 'object' && 'id' in result) {
      const id = (result as { id: unknown }).id;
      if (typeof id === 'string') return id;
    }
    return req.params?.id ?? null;
  }

  private sanitize(payload: unknown): Record<string, unknown> | null {
    if (!payload || typeof payload !== 'object') return null;
    const clone = JSON.parse(JSON.stringify(payload));
    const redactKeys = ['password', 'totpSecret', 'refreshToken', 'token', 'secret'];
    const walk = (obj: Record<string, unknown>): void => {
      for (const key of Object.keys(obj)) {
        if (redactKeys.some((k) => key.toLowerCase().includes(k))) {
          obj[key] = '[REDACTED]';
        } else if (obj[key] && typeof obj[key] === 'object') {
          walk(obj[key] as Record<string, unknown>);
        }
      }
    };
    walk(clone);
    return clone;
  }
}

export const Audit = (meta: AuditMetadata): MethodDecorator => {
  return (_target, _propertyKey, descriptor) => {
    Reflect.defineMetadata(AUDIT_KEY, meta, descriptor.value as object);
    return descriptor;
  };
};
