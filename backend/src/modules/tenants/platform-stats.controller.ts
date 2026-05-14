import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { TenantsService } from './tenants.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';

/**
 * BUG-006: `/api/platform/stats` aggregate endpoint'as.
 *
 * Frontend laukė šio endpoint'o, bet `TenantsController` route'as
 * (`/platform/tenants`) per `:slug` param kolizijuotų su `/platform/stats`,
 * todėl atskiriam į savo controller'į su `@Controller('platform')`.
 */
@ApiTags('platform-stats')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('platform')
export class PlatformStatsController {
  constructor(private readonly tenants: TenantsService) {}

  @Get('stats')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Aggregate platformos statistika (visi tenant\'ai)' })
  @ApiResponse({ status: 200 })
  stats() {
    return this.tenants.getPlatformStats();
  }
}
