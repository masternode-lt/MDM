import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, QueryRunner } from 'typeorm';
import { AsyncLocalStorage } from 'async_hooks';

interface TenantStore {
  schema: string;
}

/**
 * Tenant context'as per request gyvavimo ciklą (žr. ADR-001).
 *
 * Naudojimas:
 * ```ts
 * await tenantCtx.runWithSchema('tenant_lkt_test', async () => {
 *   // čia visos TypeORM užklausos vykdomos `tenant_lkt_test` schemoje
 * });
 * ```
 *
 * Vidiniai mechanizmai:
 *  - `AsyncLocalStorage` saugo aktyvią schemą per asinchroninį context'ą
 *  - `runQueryWithSchema()` — žemo lygio helper'is SET search_path'ui per
 *    QueryRunner (naudojamas kai TypeORM repository'is įvyniojamas)
 */
@Injectable()
export class TenantContextService {
  private readonly storage = new AsyncLocalStorage<TenantStore>();

  constructor(private readonly dataSource: DataSource) {}

  async runWithSchema<T>(schema: string, fn: (em: EntityManager) => Promise<T>): Promise<T> {
    return this.storage.run({ schema }, async () => {
      const queryRunner: QueryRunner = this.dataSource.createQueryRunner();
      await queryRunner.connect();
      try {
        await queryRunner.query(`SET search_path TO "${schema}", public`);
        return await fn(queryRunner.manager);
      } finally {
        await queryRunner.release();
      }
    });
  }

  getCurrentSchema(): string | undefined {
    return this.storage.getStore()?.schema;
  }

  /**
   * Konstruktuoja tenant'o schemos pavadinimą iš slug'o.
   * Slug'as turi būti pirma validuotas (alphanumeric + hyphen).
   */
  static schemaFromSlug(slug: string): string {
    if (!/^[a-z0-9-]+$/.test(slug)) {
      throw new Error(`Negaliojantis tenant slug'as: ${slug}`);
    }
    return `tenant_${slug.replace(/-/g, '_')}`;
  }
}
