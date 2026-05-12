import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { TenantRole } from '../entities/user.entity';

const PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>_\-+=\[\]\\;\/`~]).{14,}$/;

export class CreateUserDto {
  @ApiProperty({ example: 'tenant.admin@kalejimai.lt' })
  @IsEmail({}, { message: 'Negaliojantis el. pašto formatas' })
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: 'Jonas Jonaitis' })
  @IsString()
  @MinLength(2)
  @MaxLength(128)
  fullName!: string;

  @ApiProperty({
    enum: ['TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER'],
    example: 'TENANT_ADMIN',
  })
  @IsIn(['TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER'])
  role!: TenantRole;

  @ApiProperty({
    description:
      'Min 14 simb., didžioji + mažoji + skaitmuo + spec. simbolis (KSRA reikalavimas)',
    example: 'Stip!nasSl@ptaz3odis2026',
  })
  @IsString()
  @MinLength(14)
  @MaxLength(256)
  @Matches(PASSWORD_REGEX, {
    message:
      'Slaptažodis neatitinka politikos (14+ simb., didžioji+mažoji+skaitmuo+specialus)',
  })
  password!: string;
}
