import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { User } from './entities/user.entity';
import { PlatformUser } from './entities/platform-user.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { UsersController } from './users.controller';
import { PlatformUsersController } from './platform-users.controller';
import { UsersService } from './users.service';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([User, PlatformUser, Tenant]), AuthModule, AuditModule],
  controllers: [UsersController, PlatformUsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
