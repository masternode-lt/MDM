import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Response } from 'express';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { EnvService } from '../../config/env.validation';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('health')
@SkipThrottle({ default: true, login: true })
@Controller()
export class HealthController {
  private readonly redis: Redis;

  constructor(
    private readonly dataSource: DataSource,
    private readonly env: EnvService,
  ) {
    this.redis = new Redis(this.env.getOrThrow('REDIS_URL'), {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
    });
  }

  @Public()
  @Get('healthz')
  @ApiOperation({ summary: 'Liveness probe — proceso būsena' })
  @ApiResponse({ status: 200, description: 'Servisas pakeliui' })
  healthz(@Res() res: Response): void {
    res.status(HttpStatus.OK).json({ status: 'ok', timestamp: new Date().toISOString() });
  }

  @Public()
  @Get('readyz')
  @ApiOperation({ summary: 'Readiness probe — DB + Redis ping' })
  @ApiResponse({ status: 200, description: 'Servisas pasiruošęs' })
  @ApiResponse({ status: 503, description: 'Bent vienas backing service neveikia' })
  async readyz(@Res() res: Response): Promise<void> {
    const checks: Record<string, 'ok' | 'fail'> = { db: 'fail', redis: 'fail' };
    try {
      await this.dataSource.query('SELECT 1');
      checks.db = 'ok';
    } catch {
      checks.db = 'fail';
    }
    try {
      if (this.redis.status !== 'ready') {
        await this.redis.connect().catch(() => undefined);
      }
      const pong = await this.redis.ping();
      checks.redis = pong === 'PONG' ? 'ok' : 'fail';
    } catch {
      checks.redis = 'fail';
    }
    const allOk = Object.values(checks).every((v) => v === 'ok');
    res
      .status(allOk ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE)
      .json({ status: allOk ? 'ok' : 'degraded', checks });
  }
}
