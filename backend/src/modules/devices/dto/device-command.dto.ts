import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsObject, IsOptional } from 'class-validator';
import { CommandType } from '../entities/device-command.entity';

const COMMAND_TYPES: CommandType[] = [
  'LOCK',
  'REBOOT',
  'RESET_PASSWORD',
  'WIPE',
  'RELINQUISH_OWNERSHIP',
  'CLEAR_APP_DATA',
  'START_LOST_MODE',
  'STOP_LOST_MODE',
];

export class DeviceCommandDto {
  @ApiProperty({ enum: COMMAND_TYPES })
  @IsIn(COMMAND_TYPES)
  commandType!: CommandType;

  @ApiProperty({ required: false, description: 'Papildomi parametrai (pvz., WIPE flags)' })
  @IsOptional()
  @IsObject()
  params?: Record<string, unknown>;
}
