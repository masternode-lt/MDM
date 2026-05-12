import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DevicesService } from './devices.service';
import { DeviceCommandDto } from './dto/device-command.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { Audit } from '../../common/interceptors/audit.interceptor';
import { AuditAction } from '../audit/enums/audit-action.enum';

@ApiTags('device-commands')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tenants/:slug/devices/:id/commands')
export class DeviceCommandsController {
  constructor(private readonly devices: DevicesService) {}

  @Get()
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER')
  @ApiOperation({ summary: 'Įrenginio komandų istorija' })
  list(@Param('slug') slug: string, @Param('id') id: string) {
    return this.devices.listCommands(slug, id);
  }

  @Post()
  @Roles('TENANT_ADMIN', 'TENANT_OPERATOR')
  @HttpCode(202)
  @Audit({ action: AuditAction.DEVICE_COMMAND_ISSUED, resourceType: 'device_command' })
  @ApiOperation({ summary: 'Išsiųsti komandą įrenginiui (LOCK, REBOOT, WIPE, ...)' })
  issue(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() dto: DeviceCommandDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.devices.issueCommand(slug, id, dto, user.sub);
  }
}
