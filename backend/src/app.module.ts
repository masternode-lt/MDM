import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';

import { ConfigModule } from './config/config.module';
import { EnvService } from './config/env.validation';
import { TypeOrmModule } from '@nestjs/typeorm';
import { buildDataSourceOptions } from './config/typeorm.config';

import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { UsersModule } from './modules/users/users.module';
import { DevicesModule } from './modules/devices/devices.module';
import { PoliciesModule } from './modules/policies/policies.module';
import { AppsModule } from './modules/apps/apps.module';
import { AuditModule } from './modules/audit/audit.module';
import { AmapiModule } from './modules/amapi/amapi.module';
import { EncryptionModule } from './modules/encryption/encryption.module';
import { TenantContextModule } from './modules/tenant-context/tenant-context.module';
import { SiemModule } from './modules/siem/siem.module';

import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { TenantGuard } from './common/guards/tenant.guard';
import { AuditInterceptor } from './common/interceptors/audit.interceptor';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRootAsync({
      inject: [EnvService],
      useFactory: (env: EnvService) => ({
        pinoHttp: {
          level: env.get('LOG_LEVEL') ?? 'info',
          transport:
            env.get('NODE_ENV') === 'development'
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
          redact: {
            paths: [
              'req.headers.authorization',
              'req.headers.cookie',
              'req.body.password',
              'req.body.totpCode',
              'req.body.refreshToken',
            ],
            censor: '[REDACTED]',
          },
          // Korelacijos ID — vartotojui matomas (X-Request-Id), audit'ui privalomas
          genReqId: (req) => req.headers['x-request-id']?.toString() ?? cryptoRandom(),
          customProps: () => ({ app: 'mdm-backend' }),
        },
      }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [EnvService],
      useFactory: (env: EnvService) => ({
        throttlers: [
          {
            name: 'default',
            ttl: env.getNumber('THROTTLE_TTL_SEC', 60) * 1000,
            limit: env.getNumber('THROTTLE_LIMIT', 100),
          },
          {
            name: 'login',
            ttl: 60_000,
            limit: env.getNumber('LOGIN_THROTTLE_LIMIT', 10),
          },
        ],
      }),
    }),
    TypeOrmModule.forRootAsync({
      inject: [EnvService],
      useFactory: (env: EnvService) => buildDataSourceOptions(env),
    }),
    EncryptionModule,
    TenantContextModule,
    HealthModule,
    AuthModule,
    TenantsModule,
    UsersModule,
    DevicesModule,
    PoliciesModule,
    AppsModule,
    AuditModule,
    AmapiModule,
    SiemModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: TenantGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}

function cryptoRandom(): string {
  // 16 baitų hex — pakanka request id'ui
  return [...Array(16)]
    .map(() => Math.floor(Math.random() * 256).toString(16).padStart(2, '0'))
    .join('');
}
