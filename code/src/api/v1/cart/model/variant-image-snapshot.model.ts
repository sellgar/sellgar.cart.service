import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';

import { VariantSnapshotModel } from './variant-snapshot.model';

@Entity('variant_image_snapshot')
export class VariantImageSnapshotModel {
  @PrimaryColumn({ name: 'variant_uuid', type: 'uuid' })
  variantUuid: string;

  @PrimaryColumn({ name: 'image_uuid', type: 'uuid' })
  imageUuid: string;

  @Column({ type: 'text' }) source: 's3' | 'external';
  @Column({ type: 'text' }) path: string;
  @Column({ name: 'file_name', type: 'text', nullable: true }) fileName: string | null;

  @Column({ name: 'sort_order', type: 'integer' })
  sortOrder: number;

  @ManyToOne(() => VariantSnapshotModel, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'variant_uuid' })
  variant: VariantSnapshotModel;
}
