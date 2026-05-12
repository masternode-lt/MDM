import {
  Body,
  Controller,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DevicesService } from './devices.service';
import {
  CreateEnrollmentTokenDto,
  BulkEnrollmentTokenDto,
} from './dto/enrollment-token.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { Audit } from '../../common/interceptors/audit.interceptor';
import { AuditAction } from '../audit/enums/audit-action.enum';

@ApiTags('enrollment')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tenants/:slug/enrollment')
export class EnrollmentController {
  constructor(private readonly devices: DevicesService) {}

  @Post('tokens')
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR')
  @HttpCode(201)
  @Audit({ action: AuditAction.ENROLLMENT_TOKEN_CREATED, resourceType: 'enrollment_token' })
  @ApiOperation({ summary: 'Sugeneruoti vieną enrollment token + QR PNG' })
  generate(
    @Param('slug') slug: string,
    @Body() dto: CreateEnrollmentTokenDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.devices.createEnrollmentToken(slug, dto, user.sub);
  }

  @Post('tokens/bulk')
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR')
  @HttpCode(201)
  @Audit({ action: AuditAction.ENROLLMENT_TOKEN_BULK, resourceType: 'enrollment_token' })
  @ApiOperation({ summary: 'Bulk enrollment: CSV su IMEI/serial → token\'ai' })
  bulk(
    @Param('slug') slug: string,
    @Body() dto: BulkEnrollmentTokenDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.devices.createBulkEnrollmentTokens(slug, dto, user.sub);
  }
}
