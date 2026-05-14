import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, Matches } from 'class-validator';

const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>_\-+=\[\]\\;\/`~]).{14,}$/;

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MaxLength(256)
  currentPassword!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(256)
  @Matches(PASSWORD_REGEX, {
    message:
      'Slaptažodis neatitinka politikos (14+ simb., didžioji+mažoji+skaitmuo+specialus)',
  })
  newPassword!: string;
}
