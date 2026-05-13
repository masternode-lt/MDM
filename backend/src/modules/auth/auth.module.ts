import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { MfaService } from './mfa.service';
import { PasswordService } from './password.service';
import { RefreshToken } from './entities/refresh-token.entity';
import { User } from '../users/entities/user.entity';
import { PlatformUser } from '../users/entities/platform-user.entity';
import { EnvService } from '../../config/env.validation';
import { AuditModule } from '../audit/audit.module';
import { OidcModule } from './oidc/oidc.module';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    TypeOrmModule.forFeature([RefreshToken, User, PlatformUser]),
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
    OidcModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, MfaService, PasswordService],
  exports: [AuthService, MfaService, PasswordService],
})
export class AuthModule {}
