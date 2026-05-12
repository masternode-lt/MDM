import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type CommandType =
  | 'LOCK'
  | 'REBOOT'
  | 'RESET_PASSWORD'
  | 'WIPE'
  | 'RELINQUISH_OWNERSHIP'
  | 'CLEAR_APP_DATA'
  | 'START_LOST_MODE'
  | 'STOP_LOST_MODE';

export type CommandStatus = 'PENDING' | 'IN_PROGRESS' | 'SUCCESS' | 'FAILED' | 'CANCELED';

@Entity({ name: 'device_commands' })
export class DeviceCommand {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'device_id', type: 'uuid' })
  deviceId!: string;

  @Column({ name: 'command_type', type: 'varchar', length: 32 })
  commandType!: CommandType;

  @Column({ type: 'varchar', length: 32, default: 'PENDING' })
  status!: CommandStatus;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  params!: Record<string, unknown>;

  @Column({ name: 'requested_by', type: 'uuid', nullable: true })
  requestedBy!: string | null;

  @Column({ name: 'amapi_operation_name', type: 'varchar', length: 256, nullable: true })
  amapiOperationName!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  result!: Record<string, unknown> | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @Column({ name: 'executed_at', type: 'timestamptz', nullable: true })
  executedAt!: Date | null;
}
