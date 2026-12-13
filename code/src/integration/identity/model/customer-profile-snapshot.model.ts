import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';

import { CustomerAccountSnapshotModel } from './customer-account-snapshot.model';

@Entity('customer_profile_snapshot')
export class CustomerProfileSnapshotModel {
  @PrimaryColumn('uuid')
  uuid: string;

  @Column({ name: 'account_uuid', type: 'uuid', unique: true })
  accountUuid: string;

  @JoinColumn({ name: 'account_uuid', foreignKeyConstraintName: 'customer_profile_snapshot_account_fk' })
  @OneToOne(() => CustomerAccountSnapshotModel, { onDelete: 'RESTRICT' })
  account: CustomerAccountSnapshotModel;

  @Column({ name: 'source_version', type: 'bigint' })
  sourceVersion: string;

  @Column({ type: 'varchar', length: 256, nullable: true })
  name: string | null;

  @Column({ type: 'varchar', length: 256, nullable: true })
  surname: string | null;

  @Column({ type: 'varchar', length: 256, nullable: true })
  patronymic: string | null;

  @Column({ name: 'synced_at', type: 'timestamptz', default: () => 'now()' })
  syncedAt: Date;
}
