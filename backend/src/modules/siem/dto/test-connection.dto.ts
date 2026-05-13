import { IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * Test connection payload — pasirenkamas adapter'is.
 * Sub-agent B'ui (FortiSIEM): šis DTO PALAIKO `fortisiem` reikšmę — nereikia keisti.
 */
export class TestConnectionDto {
  @ApiProperty({
    description: 'Kurį adapter\'į testuoti',
    enum: ['sentinel', 'fortisiem'],
    example: 'sentinel',
  })
  @IsIn(['sentinel', 'fortisiem'], {
    message: 'adapterName turi būti „sentinel" arba „fortisiem"',
  })
  adapterName!: 'sentinel' | 'fortisiem';
}
