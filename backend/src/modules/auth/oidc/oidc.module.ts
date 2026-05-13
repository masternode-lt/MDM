import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';

import { OidcController } from './oidc.controller';
import { OidcService } from './oidc.service';
import { JitProvisioningService } from './jit-provisioning.service';
import { GroupMappingService } from './group-mapping.service';
import { PasswordService } from '../password.service';

import { SsoConfig } from './entities/sso-config.entity';
import { SsoGroupMapping } from './entities/sso-group-mapping.entity';
import { RefreshToken } from '../entities/refresh-token.entity';
import { User } from '../../users/entities/user.entity';
import { Tenant } from '../../tenants/entities/tenant.entity';

import { EnvService } from '../../../config/env.validation';
import { AuditModule } from '../../audit/audit.module';

/**
 * OidcModule — Entra ID SSO (OIDC) integracija.
 *
 * Importuojamas iš `AuthModule`. Conditional registracija per
 * `SSO_MODE` env kintamąjį — modulis visada importuojamas (kad
 * admin galėtų konfigūruoti per UI), bet `/auth/oidc/start` ir
 * `/callback` grąžins 400 jei DB config'as `mode='disabled'`.
 *
 * Nepriklauso nuo `AuthService` (tikslingai — kad nebūtų circular dep).
 * Generuoja MDM JWT'us savo `OidcService.issueMdmTokens()` per dalinai
 * dubliuotą logiką. JWT secret'as imama iš to paties `JWT_ACCESS_SECRET`.
 *
 * `PasswordService` exportuotas iš `AuthModule`, bet kad išvengtume
 * circular dep, čia jį pridedame kaip atskirą provider (PasswordService
 * neturi state'o — saugu).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([SsoConfig, SsoGroupMapping, RefreshToken, User, Tenant]),
    JwtModule.registerAsync({
      inject: [EnvService],
      useFactory: (env: EnvService) => ({
        secret: env.getOrThrow('JWT_ACCESS_SECRET'),
        signOptions: {
          expiresIn: env.get('ACCESS_TOKEN_TTL') ?? '15m',
        },
      }),
    }),
    AuditModule,
  ],
  controllers: [OidcController],
  providers: [OidcService, JitProvisioningService, GroupMappingService, PasswordService],
  exports: [OidcService, JitProvisioningService, GroupMappingService],
})
export class OidcModule {}
