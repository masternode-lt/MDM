import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ComplianceState, EnrollmentState } from '../entities/device.entity';

/**
 * BUG-013: Įrenginio atnaujinimas (PUT/PATCH).
 * Frontend tikisi galėti atnaujinti modelį/manufacturer/notes/tags/policy.
 * IMEI ir serialNumber — immutable po sukūrimo (saugumas).
 */
export class UpdateDeviceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  model?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  manufacturer?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  policyId?: string;

  @ApiPropertyOptional({
    enum: ['PENDING', 'PROVISIONING', 'ACTIVE', 'DISABLED', 'DELETED'],
  })
  @IsOptional()
  @IsIn(['PENDING', 'PROVISIONING', 'ACTIVE', 'DISABLED', 'DELETED'])
  enrollmentState?: EnrollmentState;

  @ApiPropertyOptional({
    enum: ['UNKNOWN', 'COMPLIANT', 'NON_COMPLIANT'],
  })
  @IsOptional()
  @IsIn(['UNKNOWN', 'COMPLIANT', 'NON_COMPLIANT'])
  complianceState?: ComplianceState;
}
