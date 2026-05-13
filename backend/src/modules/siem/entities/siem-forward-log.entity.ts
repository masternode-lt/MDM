import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * SIEM persiuntimo istorija — vienas įrašas PER BATCH'A (ne per įvykį,
 * kitaip lentelė augtų lygiagrečiai audit_log'ui).
 *
 * Naudojama:
 *  - SOC operatoriams matyti, ar SIEM stream'as gyvas
 *  - troubleshooting'ui — paskutinė klaida, kuriame batch'e
 *  - statistikai — success/failure ratio per laiką
 */
@Entity({ name: 'siem_forward_log' })
@Index(['timestamp'])
@Index(['adapterName'])
@Index(['batchId'])
export class SiemForwardLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @CreateDateColumn({ name: 'timestamp', type: 'timestamptz' })
  timestamp!: Date;

  @Column({ name: 'adapter_name', type: 'varchar', length: 32 })
  adapterName!: 'sentinel' | 'fortisiem' | 'noop';

  @Column({ name: 'event_count', type: 'integer' })
  eventCount!: number;

  @Column({ name: 'success_count', type: 'integer' })
  successCount!: number;

  @Column({ name: 'failure_count', type: 'integer' })
  failureCount!: number;

  @Column({ name: 'batch_id', type: 'uuid' })
  batchId!: string;

  @Column({ name: 'latency_ms', type: 'integer', nullable: true })
  latencyMs!: number | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage!: string | null;
}
