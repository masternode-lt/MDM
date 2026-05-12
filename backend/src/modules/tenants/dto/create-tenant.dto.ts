import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateTenantDto {
  @ApiProperty({
    example: 'lkt-test',
    description: 'Unikalus slug\'as — mažosios raidės, skaitmenys, brūkšneliai',
  })
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, {
    message: 'Slug\'as turi būti: a-z, 0-9 ir brūkšneliai (negali prasidėti/baigtis brūkšneliu)',
  })
  slug!: string;

  @ApiProperty({ example: 'Lietuvos kalėjimų tarnyba — testas' })
  @IsString()
  @MinLength(2)
  @MaxLength(128)
  name!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  description?: string;
}
