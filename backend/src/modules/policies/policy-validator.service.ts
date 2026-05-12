import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import Ajv, { ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class PolicyValidatorService implements OnModuleInit {
  private readonly logger = new Logger(PolicyValidatorService.name);
  private validateFn!: ValidateFunction;

  onModuleInit(): void {
    const ajv = new Ajv({ allErrors: true, strict: false });
    addFormats(ajv);

    const schemaPath = this.locateSchema();
    const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf-8'));
    this.validateFn = ajv.compile(schema);
    this.logger.log(`AMAPI Policy schema užkrauta: ${schemaPath}`);
  }

  /**
   * Validuoja AMAPI Policy JSON pagal embedded schemą.
   * Meta `BadRequestException` su detaliais klaidų aprašymais arba grąžina ok.
   */
  validate(amapiPolicy: Record<string, unknown>): void {
    const ok = this.validateFn(amapiPolicy);
    if (!ok) {
      const errors = (this.validateFn.errors ?? []).map(
        (e) => `${e.instancePath || '/'} ${e.message}`,
      );
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: ['AMAPI Policy validacija nepavyko', ...errors],
      });
    }
  }

  private locateSchema(): string {
    const candidates = [
      path.join(__dirname, 'schemas', 'amapi-policy.schema.json'),
      path.join(__dirname, '..', '..', '..', 'src', 'modules', 'policies', 'schemas', 'amapi-policy.schema.json'),
    ];
    for (const p of candidates) if (fs.existsSync(p)) return p;
    throw new Error('amapi-policy.schema.json nerastas');
  }
}
