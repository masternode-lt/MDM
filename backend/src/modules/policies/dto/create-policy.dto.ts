import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class AllowedAppDto {
  @ApiProperty({ example: 'com.android.chrome' })
  @IsString()
  packageName!: string;

  @ApiProperty({ enum: ['AVAILABLE', 'FORCE_INSTALLED', 'PREINSTALLED', 'BLOCKED', 'REQUIRED_FOR_SETUP'] })
  @IsString()
  installType!: 'AVAILABLE' | 'FORCE_INSTALLED' | 'PREINSTALLED' | 'BLOCKED' | 'REQUIRED_FOR_SETUP';

  @ApiPropertyOptional({ enum: ['GRANT', 'DENY', 'PROMPT'] })
  @IsOptional()
  @IsString()
  defaultPermissionPolicy?: 'GRANT' | 'DENY' | 'PROMPT';
}

export class CreatePolicyDto {
  @ApiProperty({ example: 'Kiosk — Chrome' })
  @IsString()
  @MinLength(2)
  @MaxLength(128)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  kioskMode?: boolean;

  @ApiPropertyOptional({ example: 'com.android.chrome' })
  @IsOptional()
  @IsString()
  kioskApp?: string;

  @ApiPropertyOptional({ type: [AllowedAppDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AllowedAppDto)
  allowedApps?: AllowedAppDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  blockedFeatures?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  passwordPolicy?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  updatePolicy?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  networkPolicy?: Record<string, unknown>;
}
