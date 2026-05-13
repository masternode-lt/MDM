import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const GUID_RX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export class CreateGroupMappingDto {
  @ApiProperty({ description: 'Entra ID group object ID (GUID)' })
  @IsString()
  @Matches(GUID_RX, { message: 'entraGroupId turi būti GUID formato' })
  entraGroupId!: string;

  @ApiProperty({ description: 'MDM tenant slug', example: 'lkt-test' })
  @IsString()
  @Matches(/^[a-z0-9-]+$/, { message: 'tenantSlug turi būti lowercase + hyphen' })
  @MaxLength(64)
  tenantSlug!: string;

  @ApiProperty({
    enum: ['TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER'],
    description: 'MDM rolė. SUPER_ADMIN per SSO NĖRA leidžiama (break-glass).',
  })
  @IsIn(['TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER'], {
    message: 'mdmRole turi būti viena iš tenant rolių; SUPER_ADMIN per SSO neleidžiama',
  })
  mdmRole!: 'TENANT_ADMIN' | 'TENANT_OPERATOR' | 'TENANT_VIEWER';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(256)
  description?: string;
}

export class UpdateGroupMappingDto {
  @ApiPropertyOptional({
    enum: ['TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER'],
  })
  @IsOptional()
  @IsIn(['TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER'])
  mdmRole?: 'TENANT_ADMIN' | 'TENANT_OPERATOR' | 'TENANT_VIEWER';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(256)
  description?: string;
}

export class UpdateSsoConfigDto {
  @ApiPropertyOptional({ enum: ['disabled', 'enabled'] })
  @IsOptional()
  @IsEnum(['disabled', 'enabled'] as const)
  mode?: 'disabled' | 'enabled';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  tenantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  clientId?: string;

  /** Atviras tekstas — šifruojamas service'e prieš įrašant į DB. */
  @ApiPropertyOptional({ description: 'Naujas client secret (atviras tekstas — šifruojamas).' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  clientSecret?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  redirectUri?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(64)
  @ArrayUnique()
  @IsString({ each: true })
  allowedGroups?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  jitProvisioning?: boolean;

  @ApiPropertyOptional({ enum: ['TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER'] })
  @IsOptional()
  @IsIn(['TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER'])
  defaultRole?: 'TENANT_ADMIN' | 'TENANT_OPERATOR' | 'TENANT_VIEWER';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]+$/)
  @MaxLength(64)
  defaultTenantSlug?: string;

  @ApiPropertyOptional({ description: 'Issuer URL override (testams su mock IdP)' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  issuerUrl?: string;
}
