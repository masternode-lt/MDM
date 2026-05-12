import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { TenantRole } from '../entities/user.entity';

const PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>_\-+=\[\]\\;\/`~]).{14,}$/;

export class UpdateUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(128)
  fullName?: string;

  @ApiPropertyOptional({
    enum: ['TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER'],
  })
  @IsOptional()
  @IsIn(['TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER'])
  role?: TenantRole;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(14)
  @MaxLength(256)
  @Matches(PASSWORD_REGEX)
  password?: string;
}
