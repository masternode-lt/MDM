import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Joi from 'joi';

/**
 * Aplinkos kintamųjų schema (Joi).
 * Bet kuris trūkstamas kritiškas raktas — startup'as nutraukiamas.
 */
const envSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('production'),
  PORT: Joi.number().default(3000),
  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace')
    .default('info'),

  // Database
  DATABASE_URL: Joi.string().uri({ scheme: ['postgresql', 'postgres'] }).required(),

  // Redis
  REDIS_URL: Joi.string().uri({ scheme: ['redis', 'rediss'] }).required(),

  // JWT + encryption (base64, ~44 simb. = 32 baitai)
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  ENCRYPTION_KEY: Joi.string().min(32).required(),

  ACCESS_TOKEN_TTL: Joi.string().default('15m'),
  REFRESH_TOKEN_TTL: Joi.string().default('7d'),

  // AMAPI
  AMAPI_MODE: Joi.string().valid('mock', 'production').default('mock'),
  AMAPI_PROJECT_ID: Joi.string().allow('').optional(),
  AMAPI_SERVICE_ACCOUNT_JSON_PATH: Joi.string().allow('').optional(),
  AMAPI_ENTERPRISE_NAME: Joi.string().allow('').optional(),

  // Public
  PUBLIC_URL: Joi.string().uri().default('https://localhost'),

  // SMTP
  SMTP_HOST: Joi.string().allow('').optional(),
  SMTP_PORT: Joi.number().default(587),
  SMTP_USER: Joi.string().allow('').optional(),
  SMTP_PASS: Joi.string().allow('').optional(),
  SMTP_FROM: Joi.string().allow('').optional(),

  // Throttler
  THROTTLE_TTL_SEC: Joi.number().default(60),
  THROTTLE_LIMIT: Joi.number().default(100),
  LOGIN_THROTTLE_LIMIT: Joi.number().default(5),

  // Saugumas
  MAX_FAILED_LOGINS: Joi.number().default(5),
  LOCKOUT_DURATION_MINUTES: Joi.number().default(15),
  SESSION_IDLE_MINUTES: Joi.number().default(15),

  // Audit
  AUDIT_RETENTION_DAYS: Joi.number().default(550),

  // Microsoft Sentinel SIEM (žr. backend/src/modules/siem/* ir docs/sentinel-setup.md)
  SENTINEL_MODE: Joi.string().valid('mock', 'production', 'disabled').default('mock'),
  SENTINEL_TENANT_ID: Joi.string().allow('').optional(),
  SENTINEL_CLIENT_ID: Joi.string().allow('').optional(),
  SENTINEL_CLIENT_SECRET: Joi.string().allow('').optional(),
  SENTINEL_DCE_ENDPOINT: Joi.string().allow('').optional(),
  SENTINEL_DCR_IMMUTABLE_ID: Joi.string().allow('').optional(),
  SENTINEL_STREAM_NAME: Joi.string().default('Custom-MDM_AuditLog_CL'),
  SENTINEL_BATCH_SIZE: Joi.number().min(1).max(500).default(100),
  SENTINEL_FLUSH_INTERVAL_SEC: Joi.number().min(5).max(600).default(30),
}).unknown(true);

export function validateEnv(env: Record<string, unknown>): Record<string, unknown> {
  const { error, value } = envSchema.validate(env, {
    abortEarly: false,
    allowUnknown: true,
    convert: true,
  });
  if (error) {
    throw new Error(
      `Aplinkos kintamųjų validacija nepavyko:\n${error.details.map((d) => `  - ${d.message}`).join('\n')}`,
    );
  }
  return value;
}

/**
 * Plonas wrapper'is virš ConfigService — su tipizuotomis prieigomis.
 */
@Injectable()
export class EnvService {
  constructor(private readonly config: ConfigService) {}

  get<T = string>(key: string): T | undefined {
    return this.config.get<T>(key);
  }

  getOrThrow<T = string>(key: string): T {
    const value = this.config.get<T>(key);
    if (value === undefined || value === null || value === '') {
      throw new Error(`Trūkstamas privalomas aplinkos kintamasis: ${key}`);
    }
    return value;
  }

  getNumber(key: string, fallback?: number): number {
    const raw = this.config.get<string | number>(key);
    if (raw === undefined || raw === null || raw === '') {
      if (fallback === undefined) throw new Error(`Trūkstamas skaitinis kintamasis: ${key}`);
      return fallback;
    }
    const n = Number(raw);
    if (Number.isNaN(n)) throw new Error(`Negaliojantis skaitinis kintamasis ${key}=${raw}`);
    return n;
  }

  getBoolean(key: string, fallback = false): boolean {
    const raw = this.config.get<string>(key);
    if (raw === undefined) return fallback;
    return raw === 'true' || raw === '1';
  }
}
