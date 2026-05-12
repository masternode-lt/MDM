import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class CreateEnrollmentTokenDto {
  @ApiPropertyOptional({ description: 'Politika, kuri bus pritaikyta po registracijos' })
  @IsOptional()
  @IsUUID()
  policyId?: string;

  @ApiProperty({ default: true })
  @IsOptional()
  @IsBoolean()
  oneTime?: boolean = true;

  @ApiProperty({
    description: 'TTL minutėmis (default 60)',
    minimum: 5,
    maximum: 60 * 24 * 7,
    default: 60,
  })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(60 * 24 * 7)
  ttlMinutes?: number = 60;

  @ApiPropertyOptional({ description: 'Pavadinimas / aprašymas batch operacijoms' })
  @IsOptional()
  @IsString()
  label?: string;
}

export class BulkEnrollmentTokenDto {
  @ApiProperty({ description: 'CSV failo turinys (IMEI/serial vienoje eilutėje)' })
  @IsString()
  csvContent!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  policyId?: string;
}
