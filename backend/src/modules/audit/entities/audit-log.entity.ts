import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Audit log entitetas. WORM apsauga ADR-010:
 *  - DB lygmenyje REVOKE UPDATE, DELETE
 *  - Aplikacijoje — AuditService neturi update/delete metodų
 *  - TypeORM repository'is naudojamas TIK insert/select
 *
 * Saugoma tenant'o schemoje (`tenant_<slug>.audit_log`).
 * Per `TenantContextService.runWithSchema()` SET'inama search_path.
 */
@Entity({ name: 'audit_log' })
@Index(['timestamp'])
@Index(['action'])
@Index(['actorUserId'])
@Index(['resourceType', 'resourceId'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  timestamp!: Date;

  @Column({ name: 'tenant_slug', type: 'varchar', length: 64, nullable: true })
  tenantSlug!: string | null;

  @Column({ name: 'actor_user_id', type: 'uuid', nullable: true })
  actorUserId!: string | null;

  @Column({ name: 'actor_email', type: 'varchar', length: 254, nullable: true })
  actorEmail!: string | null;

  @Column({ type: 'varchar', length: 64 })
  action!: string;

  @Column({ name: 'resource_type', type: 'varchar', length: 64 })
  resourceType!: string;

  @Column({ name: 'resource_id', type: 'varchar', length: 128, nullable: true })
  resourceId!: string | null;

  @Column({ name: 'before_json', type: 'jsonb', nullable: true })
  beforeJson!: Record<string, unknown> | null;

  @Column({ name: 'after_json', type: 'jsonb', nullable: true })
  afterJson!: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip!: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 512, nullable: true })
  userAgent!: string | null;

  @Column({ type: 'boolean' })
  success!: boolean;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage!: string | null;

  @Column({ name: 'latency_ms', type: 'integer', nullable: true })
  latencyMs!: number | null;

  @Column({ type: 'varchar', length: 32, default: 'STANDARD' })
  category!: 'STANDARD' | 'SECURITY_EVENT';
}
