import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class MfaSetupDto {
  @ApiProperty({ default: true, description: 'Patvirtinimas, kad vartotojas nori įjungti MFA' })
  @IsBoolean()
  @IsOptional()
  optIn?: boolean = true;
}
