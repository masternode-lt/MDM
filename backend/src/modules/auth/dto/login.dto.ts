import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength, MaxLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin@mdm.local' })
  @IsEmail({}, { message: 'Negaliojantis el. pašto formatas' })
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: 'StrongP@ssword123!' })
  @IsString()
  @MinLength(1)
  @MaxLength(256)
  password!: string;
}
