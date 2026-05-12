import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type InstallType = 'AVAILABLE' | 'FORCE_INSTALLED' | 'PREINSTALLED' | 'BLOCKED' | 'REQUIRED_FOR_SETUP';

@Entity({ name: 'app_catalog' })
export class AppCatalogEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'package_name', type: 'varchar', length: 256, unique: true })
  packageName!: string;

  @Column({ name: 'display_name', type: 'varchar', length: 256, nullable: true })
  displayName!: string | null;

  @Column({ name: 'icon_url', type: 'text', nullable: true })
  iconUrl!: string | null;

  @Column({ name: 'install_type', type: 'varchar', length: 32, default: 'AVAILABLE' })
  installType!: InstallType;

  @Column({ name: 'default_permission_policy', type: 'varchar', length: 32, default: 'PROMPT' })
  defaultPermissionPolicy!: 'GRANT' | 'DENY' | 'PROMPT';

  @Column({ name: 'version_code', type: 'bigint', nullable: true })
  versionCode!: number | null;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
