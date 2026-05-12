/* eslint-disable no-console */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { AuditExportService } from '../modules/audit/audit-export.service';
import * as fs from 'fs';
import * as path from 'path';

/**
 * CLI: eksportuoti tenant audit log'us į CSV+JSON su manifest'u.
 *
 * Naudojimas:
 *   node dist/scripts/audit-export.js <tenant-slug> [output-dir]
 */
async function run(): Promise<void> {
  const [, , slug, outDirArg] = process.argv;
  if (!slug) {
    console.error('Naudojimas: audit-export <tenant-slug> [output-dir]');
    process.exit(1);
  }
  const outDir = path.resolve(outDirArg ?? `./audit-exports/${slug}-${new Date().toISOString().slice(0, 10)}`);
  fs.mkdirSync(outDir, { recursive: true });

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const exporter = app.get(AuditExportService);

    const csv = await exporter.exportCsv(slug);
    fs.writeFileSync(path.join(outDir, csv.manifest.filename), csv.content, 'utf8');
    fs.writeFileSync(
      path.join(outDir, `${csv.manifest.filename}.manifest.json`),
      JSON.stringify(csv.manifest, null, 2),
      'utf8',
    );

    const json = await exporter.exportJson(slug);
    fs.writeFileSync(path.join(outDir, json.manifest.filename), json.content, 'utf8');
    fs.writeFileSync(
      path.join(outDir, `${json.manifest.filename}.manifest.json`),
      JSON.stringify(json.manifest, null, 2),
      'utf8',
    );

    console.log(`Audit eksportas baigtas:`);
    console.log(`  ${path.join(outDir, csv.manifest.filename)} (sha256=${csv.manifest.sha256})`);
    console.log(`  ${path.join(outDir, json.manifest.filename)} (sha256=${json.manifest.sha256})`);
  } finally {
    await app.close();
  }
}

run().catch((err) => {
  console.error('Audit export nepavyko:', err);
  process.exit(1);
});
