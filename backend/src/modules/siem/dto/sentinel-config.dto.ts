import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Per-tenant Sentinel konfigūracija. Saugoma šifruota DB'e
 * (`siem_configs.config` JSONB lauke per EncryptionService).
 *
 * LT klaidų pranešimai privalomi (žr. PROMPT.md kalbos reikalavimai).
 */
export class SentinelConfigDto {
  @ApiProperty({
    description: 'Entra ID tenant\'as (GUID arba domain.onmicrosoft.com)',
    example: '12345678-1234-1234-1234-123456789abc',
  })
  @IsString({ message: 'Sentinel tenantId turi būti tekstas' })
  @IsNotEmpty({ message: 'Sentinel tenantId yra privalomas' })
  @MaxLength(256, { message: 'Sentinel tenantId per ilgas (max 256 simbolių)' })
  tenantId!: string;

  @ApiProperty({
    description: 'Service Principal client ID (GUID)',
    example: '87654321-4321-4321-4321-cba987654321',
  })
  @IsString({ message: 'Sentinel clientId turi būti tekstas' })
  @Matches(/^[0-9a-fA-F-]{36}$/, {
    message: 'Negaliojantis Sentinel clientId formatas (turi būti GUID, pvz. 12345678-1234-1234-1234-123456789abc)',
  })
  clientId!: string;

  @ApiProperty({
    description: 'Service Principal client secret. Šifruojamas DB lygyje — per atsakymą NIEKAD negrąžinamas.',
  })
  @IsString({ message: 'Sentinel clientSecret turi būti tekstas' })
  @IsNotEmpty({ message: 'Sentinel clientSecret yra privalomas' })
  @MaxLength(512, { message: 'Negaliojantis Sentinel client secret formatas (per ilgas)' })
  clientSecret!: string;

  @ApiProperty({
    description: 'Data Collection Endpoint URL — iš Azure portalo „Data Collection Endpoint" resurso',
    example: 'https://my-dce.westeurope.ingest.monitor.azure.com',
  })
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'Sentinel DCE endpoint turi būti galiojantis HTTPS URL' },
  )
  @Matches(/\.ingest\.monitor\.azure\.com$/, {
    message: 'Sentinel DCE endpoint turi baigtis „.ingest.monitor.azure.com"',
  })
  dceEndpoint!: string;

  @ApiProperty({
    description: 'DCR Immutable ID — iš Azure DCR JSON view',
    example: 'dcr-1234567890abcdef1234567890abcdef',
  })
  @IsString({ message: 'Sentinel DCR immutable ID turi būti tekstas' })
  @Matches(/^dcr-[0-9a-fA-F]{32}$/, {
    message: 'Negaliojantis Sentinel DCR immutable ID formatas (turi atitikti „dcr-<32hex>")',
  })
  dcrImmutableId!: string;

  @ApiPropertyOptional({
    description: 'Stream name DCR\'e (default: Custom-MDM_AuditLog_CL)',
    default: 'Custom-MDM_AuditLog_CL',
  })
  @IsOptional()
  @IsString({ message: 'Sentinel stream name turi būti tekstas' })
  @Matches(/^Custom-[A-Za-z0-9_]+$/, {
    message: 'Sentinel stream name turi prasidėti „Custom-" prefiksu',
  })
  streamName?: string;

  @ApiPropertyOptional({
    description: 'Ar adapter\'is aktyvus (false — nepersiunčiama)',
    default: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'isActive turi būti boolean' })
  isActive?: boolean;
}
