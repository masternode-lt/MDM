import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { MfaSetupDto } from './dto/mfa-setup.dto';
import { MfaVerifyDto } from './dto/mfa-verify.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CsrfGuard } from '../../common/guards/csrf.guard';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({ login: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Vartotojo prisijungimas (1 fazė — email + slaptažodis)' })
  @ApiResponse({ status: 200, description: 'Sėkmingas — grąžinama arba access/refresh, arba MFA challenge' })
  @ApiResponse({ status: 401, description: 'Negaliojantys kredencialai' })
  @ApiResponse({ status: 423, description: 'Paskyra užrakinta' })
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.authService.login(dto, {
      ip: req.ip ?? '0.0.0.0',
      userAgent: req.headers['user-agent'] ?? null,
      response: res,
    });
  }

  @Public()
  @Post('mfa/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'MFA verifikavimas (2 fazė — TOTP kodas)' })
  @ApiResponse({ status: 200, description: 'MFA sėkmingai patvirtinta, grąžinami token\'ai' })
  @ApiResponse({ status: 401, description: 'Negaliojantis TOTP kodas' })
  async mfaVerify(@Body() dto: MfaVerifyDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.authService.verifyMfa(dto, {
      ip: req.ip ?? '0.0.0.0',
      userAgent: req.headers['user-agent'] ?? null,
      response: res,
    });
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('mfa/setup')
  @ApiOperation({ summary: 'Aktyvuoti TOTP MFA — grąžina QR otpauth URI' })
  async mfaSetup(@CurrentUser() user: AuthenticatedUser, @Body() dto: MfaSetupDto) {
    return this.authService.setupMfa(user, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  @ApiOperation({ summary: 'Aktualus prisijungęs vartotojas' })
  async me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getCurrentUser(user);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Pakeisti savo slaptažodį' })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
  ) {
    await this.authService.changePassword(user, dto, {
      ip: req.ip ?? '0.0.0.0',
      userAgent: req.headers['user-agent'] ?? null,
    });
  }

  @Public()
  @UseGuards(CsrfGuard)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Atnaujinti access token su refresh token' })
  async refresh(
    @Body() dto: Partial<RefreshDto>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Cookie fallback — frontend siunčia per httpOnly cookie
    const refreshToken = dto?.refreshToken ?? (req as any).cookies?.['refresh-token'];
    if (!refreshToken) {
      throw new UnauthorizedException('Trūksta refresh token');
    }
    return this.authService.refresh(
      { refreshToken },
      {
        ip: req.ip ?? '0.0.0.0',
        userAgent: req.headers['user-agent'] ?? null,
        response: res,
      },
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Atsijungti — refresh token revoke, audit log\'as' })
  async logout(@CurrentUser() user: AuthenticatedUser, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.authService.logout(user, {
      ip: req.ip ?? '0.0.0.0',
      userAgent: req.headers['user-agent'] ?? null,
      response: res,
    });
  }
}
