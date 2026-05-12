import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Audit } from '../../common/interceptors/audit.interceptor';
import { AuditAction } from '../audit/enums/audit-action.enum';

@ApiTags('platform-users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('platform/users')
export class PlatformUsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'SUPER_ADMIN vartotojų sąrašas (platformos lygmuo)' })
  list() {
    return this.usersService.listPlatformUsers();
  }

  @Post()
  @Roles('SUPER_ADMIN')
  @HttpCode(201)
  @Audit({ action: AuditAction.PLATFORM_USER_CREATED, resourceType: 'platform_user' })
  @ApiOperation({ summary: 'Sukurti naują SUPER_ADMIN vartotoją' })
  create(@Body() dto: CreateUserDto) {
    return this.usersService.createPlatformUser(dto);
  }
}
