import { DataSource, DataSourceOptions, DefaultNamingStrategy, NamingStrategyInterface } from 'typeorm';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { EnvService } from './env.validation';

/**
 * snake_case naming strategy — užtikrina, kad TypeORM entity'iuose
 * deklaruoti camelCase laukai DB sluoksnyje virstų snake_case stulpeliais.
 * Pagal mūsų migracijas (žr. 1700000000000-InitialPlatformSchema.ts) visi
 * DB stulpeliai snake_case.
 */
class SnakeNamingStrategy extends DefaultNamingStrategy implements NamingStrategyInterface {
  private snake(s: string): string {
    return s.replace(/([a-z\d])([A-Z])/g, '$1_$2').toLowerCase();
  }
  override columnName(propertyName: string, customName: string | undefined, _embeddedPrefixes: string[] = []): string {
    if (customName && customName.length > 0) return customName;
    return this.snake(propertyName);
  }
  override tableName(targetName: string, userSpecifiedName: string | undefined): string {
    return userSpecifiedName && userSpecifiedName.length > 0 ? userSpecifiedName : this.snake(targetName);
  }
  override relationName(propertyName: string): string {
    return this.snake(propertyName);
  }
  override joinColumnName(relationName: string, referencedColumnName: string): string {
    return this.snake(`${relationName}_${referencedColumnName}`);
  }
}

/**
 * Bendras TypeORM DataSource konfigūracijos factory'is.
 * Naudojamas tiek runtime aplikacijoje, tiek migration CLI komandose.
 *
 * Schema-per-tenant strategija (žr. ADR-001): `public` schema laiko
 * platform lenteles (tenants, platform_users), o tenant'o duomenys
 * — `tenant_<slug>` schemose. Per-request schema persijungimas
 * vykdomas per `TenantContextService.runWithSchema()`.
 */
export function buildDataSourceOptions(env: EnvService): TypeOrmModuleOptions & DataSourceOptions {
  return {
    type: 'postgres',
    url: env.getOrThrow('DATABASE_URL'),
    // Pastaba: sąmoningai nenustatom default schema'os. Platform entitetai
    // turi `schema: 'public'` decorator'iuose, o tenant entitetai —
    // be schema'os, kad veiktų search_path persijungimas runtime'e
    // (TenantContextService.runWithSchema).
    entities: [__dirname + '/../**/*.entity.{ts,js}'],
    migrations: [__dirname + '/../migrations/*.{ts,js}'],
    migrationsTableName: 'platform_migrations',
    synchronize: false,
    logging: env.get('NODE_ENV') === 'development' ? ['error', 'warn'] : ['error'],
    namingStrategy: new SnakeNamingStrategy(),
    extra: {
      max: 20,
      idleTimeoutMillis: 30_000,
      // Statement timeout: 30 sek. — bet kokia užklausa ilgesnė nei tai — abort
      statement_timeout: 30_000,
    },
    ssl:
      env.get('DATABASE_SSL') === 'true'
        ? {
            // Production'e — CA cert turi būti pateiktas per DATABASE_CA_CERT_PATH.
            // Jei jis nustatytas — verifikuojam serverio cert. Jei ne (development
            // self-signed scenarijus) — nepatikrintai prisijungiame (žr. FINDING-001).
            rejectUnauthorized: Boolean(env.get('DATABASE_CA_CERT_PATH')),
            ca: env.get('DATABASE_CA_CERT_PATH')
              ? require('fs').readFileSync(env.get('DATABASE_CA_CERT_PATH') as string)
              : undefined,
          }
        : false,
  };
}

/**
 * CLI eksportas (TypeORM migracijų CLI'aus reikalauja `export default DataSource`).
 * Pasiima env tiesiai iš process.env (CLI kontekste nėra Nest container'io).
 */
class StandaloneConfigService extends ConfigService {
  get<T = unknown>(key: string): T | undefined {
    return process.env[key] as T | undefined;
  }
}
const standaloneEnv = new EnvService(new StandaloneConfigService());

export default new DataSource(buildDataSourceOptions(standaloneEnv));
