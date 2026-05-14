import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Audit } from '../../common/interceptors/audit.interceptor';
import { AuditAction } from '../audit/enums/audit-action.enum';

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tenants/:slug/users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER')
  @ApiOperation({ summary: 'Tenant vartotojų sąrašas' })
  @ApiResponse({ status: 200 })
  list(@Param('slug') slug: string) {
    return this.usersService.listTenantUsers(slug);
  }

  @Post()
  @Roles('TENANT_ADMIN')
  @HttpCode(201)
  @Audit({ action: AuditAction.USER_CREATED, resourceType: 'user' })
  @ApiOperation({ summary: 'Sukurti tenant vartotoją' })
  create(@Param('slug') slug: string, @Body() dto: CreateUserDto) {
    return this.usersService.createTenantUser(slug, dto);
  }

  @Patch(':id')
  @Roles('TENANT_ADMIN')
  @Audit({ action: AuditAction.USER_UPDATED, resourceType: 'user' })
  @ApiOperation({ summary: 'Atnaujinti tenant vartotoją' })
  update(@Param('slug') slug: string, @Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.usersService.updateTenantUser(slug, id, dto);
  }

  @Put(':id')
  @Roles('TENANT_ADMIN')
  @Audit({ action: AuditAction.USER_UPDATED, resourceType: 'user' })
  @ApiOperation({ summary: 'Atnaujinti tenant vartotoją (PUT alias)' })
  updatePut(@Param('slug') slug: string, @Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.usersService.updateTenantUser(slug, id, dto);
  }

  @Delete(':id')
  @Roles('TENANT_ADMIN')
  @HttpCode(204)
  @Audit({ action: AuditAction.USER_DELETED, resourceType: 'user' })
  @ApiOperation({ summary: 'Ištrinti tenant vartotoją' })
  delete(@Param('slug') slug: string, @Param('id') id: string) {
    return this.usersService.deleteTenantUser(slug, id);
  }

  @Post(':id/disable-mfa')
  @Roles('TENANT_ADMIN')
  @HttpCode(204)
  @Audit({ action: AuditAction.MFA_DISABLED, resourceType: 'user' })
  @ApiOperation({ summary: 'Atstatyti vartotojo MFA (admin)' })
  @ApiResponse({ status: 204, description: 'MFA atstatytas' })
  async disableMfa(@Param('slug') slug: string, @Param('id') id: string) {
    await this.usersService.disableMfa(slug, id);
  }
}
