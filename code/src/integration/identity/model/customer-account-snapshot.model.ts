import { Column, Entity, OneToOne, PrimaryColumn } from 'typeorm';

import { IdentityAccountStatus } from '../identity-account-status';
import { CustomerProfileSnapshotModel } from './customer-profile-snapshot.model';

@Entity('customer_account_snapshot')
export class CustomerAccountSnapshotModel {
  @PrimaryColumn('uuid')
  uuid: string;

  @Column({ name: 'source_version', type: 'bigint' })
  sourceVersion: string;

  @Column({ type: 'varchar', length: 32 })
  status: IdentityAccountStatus;

  @Column({ name: 'synced_at', type: 'timestamptz', default: () => 'now()' })
  syncedAt: Date;

  @OneToOne(() => CustomerProfileSnapshotModel, (profile) => profile.account)
  profile: CustomerProfileSnapshotModel | null;
}
