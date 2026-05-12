import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'enrollment_tokens' })
export class EnrollmentToken {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'token_value', type: 'varchar', length: 128, unique: true })
  tokenValue!: string;

  @Column({ name: 'policy_id', type: 'uuid', nullable: true })
  policyId!: string | null;

  @Column({ name: 'one_time', type: 'boolean', default: true })
  oneTime!: boolean;

  @Column({ name: 'used_at', type: 'timestamptz', nullable: true })
  usedAt!: Date | null;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy!: string | null;

  @Column({ name: 'qr_payload', type: 'jsonb', nullable: true })
  qrPayload!: Record<string, unknown> | null;

  @Column({ name: 'batch_id', type: 'uuid', nullable: true })
  batchId!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
