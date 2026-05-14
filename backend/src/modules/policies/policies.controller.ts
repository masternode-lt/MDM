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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PoliciesService } from './policies.service';
import { CreatePolicyDto } from './dto/create-policy.dto';
import { UpdatePolicyDto } from './dto/update-policy.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { Audit } from '../../common/interceptors/audit.interceptor';
import { AuditAction } from '../audit/enums/audit-action.enum';

@ApiTags('policies')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tenants/:slug/policies')
export class PoliciesController {
  constructor(private readonly policies: PoliciesService) {}

  @Get()
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER')
  @ApiOperation({ summary: 'Politikų sąrašas' })
  list(@Param('slug') _slug: string) {
    return this.policies.list();
  }

  @Get(':id')
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER')
  @ApiOperation({ summary: 'Politikos detalės su sukompiliuotu AMAPI JSON' })
  get(@Param('slug') _slug: string, @Param('id') id: string) {
    return this.policies.findById(id);
  }

  @Post()
  @Roles('TENANT_ADMIN')
  @HttpCode(201)
  @Audit({ action: AuditAction.POLICY_CREATED, resourceType: 'policy' })
  @ApiOperation({ summary: 'Sukurti politiką (validuojama prieš AMAPI schemą)' })
  create(
    @Param('slug') _slug: string,
    @Body() dto: CreatePolicyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.create(dto, user.sub);
  }

  @Patch(':id')
  @Roles('TENANT_ADMIN')
  @Audit({ action: AuditAction.POLICY_UPDATED, resourceType: 'policy' })
  @ApiOperation({ summary: 'Atnaujinti politiką' })
  update(
    @Param('slug') _slug: string,
    @Param('id') id: string,
    @Body() dto: UpdatePolicyDto,
  ) {
    return this.policies.update(id, dto);
  }

  @Put(':id')
  @Roles('TENANT_ADMIN')
  @Audit({ action: AuditAction.POLICY_UPDATED, resourceType: 'policy' })
  @ApiOperation({ summary: 'Atnaujinti politiką (PUT alias)' })
  updatePut(
    @Param('slug') _slug: string,
    @Param('id') id: string,
    @Body() dto: UpdatePolicyDto,
  ) {
    return this.policies.update(id, dto);
  }

  @Delete(':id')
  @Roles('TENANT_ADMIN')
  @HttpCode(204)
  @Audit({ action: AuditAction.POLICY_DELETED, resourceType: 'policy' })
  @ApiOperation({ summary: 'Ištrinti politiką' })
  delete(@Param('slug') _slug: string, @Param('id') id: string) {
    return this.policies.delete(id);
  }
}
