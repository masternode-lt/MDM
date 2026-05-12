import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, Matches } from 'class-validator';

export class MfaVerifyDto {
  @ApiProperty({ description: 'MFA challenge token gautas iš /auth/login' })
  @IsString()
  mfaChallengeToken!: string;

  @ApiProperty({ example: '123456', description: '6 skaitmenų TOTP kodas' })
  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/, { message: 'TOTP kodas turi būti 6 skaitmenys' })
  totpCode!: string;
}
