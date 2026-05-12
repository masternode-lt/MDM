import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CreateDeviceDto {
  @ApiPropertyOptional({ description: 'IMEI (15 skaitmenų)' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{15}$/, { message: 'IMEI turi būti tiksliai 15 skaitmenų' })
  imei?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  serialNumber?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(128)
  model!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  manufacturer?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}
