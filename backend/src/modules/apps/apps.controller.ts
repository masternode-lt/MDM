import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { AppsService, UpsertAppDto } from './apps.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Audit } from '../../common/interceptors/audit.interceptor';
import { AuditAction } from '../audit/enums/audit-action.enum';

class CreateAppDto implements UpsertAppDto {
  @IsString()
  @MaxLength(256)
  packageName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  displayName?: string;

  @IsOptional()
  @IsString()
  iconUrl?: string;

  @IsOptional()
  @IsIn(['AVAILABLE', 'FORCE_INSTALLED', 'PREINSTALLED', 'BLOCKED', 'REQUIRED_FOR_SETUP'])
  installType?: UpsertAppDto['installType'];

  @IsOptional()
  @IsIn(['GRANT', 'DENY', 'PROMPT'])
  defaultPermissionPolicy?: 'GRANT' | 'DENY' | 'PROMPT';

  @IsOptional()
  @IsString()
  notes?: string;
}

@ApiTags('apps')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tenants/:slug/apps')
export class AppsController {
  constructor(private readonly apps: AppsService) {}

  @Get()
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER')
  @ApiOperation({ summary: 'Programų katalogo sąrašas' })
  list(@Param('slug') _slug: string) {
    return this.apps.list();
  }

  @Post()
  @Roles('TENANT_ADMIN')
  @HttpCode(201)
  @Audit({ action: AuditAction.APP_CATALOG_CHANGED, resourceType: 'app_catalog' })
  @ApiOperation({ summary: 'Pridėti programą į katalogą' })
  create(@Param('slug') _slug: string, @Body() dto: CreateAppDto) {
    return this.apps.create(dto);
  }

  @Patch(':id')
  @Roles('TENANT_ADMIN')
  @Audit({ action: AuditAction.APP_CATALOG_CHANGED, resourceType: 'app_catalog' })
  @ApiOperation({ summary: 'Atnaujinti programos įrašą' })
  update(
    @Param('slug') _slug: string,
    @Param('id') id: string,
    @Body() dto: Partial<CreateAppDto>,
  ) {
    return this.apps.update(id, dto);
  }

  @Delete(':id')
  @Roles('TENANT_ADMIN')
  @HttpCode(204)
  @Audit({ action: AuditAction.APP_CATALOG_CHANGED, resourceType: 'app_catalog' })
  @ApiOperation({ summary: 'Pašalinti programą iš katalogo' })
  delete(@Param('slug') _slug: string, @Param('id') id: string) {
    return this.apps.delete(id);
  }
}
