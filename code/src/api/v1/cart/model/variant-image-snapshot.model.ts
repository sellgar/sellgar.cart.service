import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';

import { ImageSnapshotModel } from './image-snapshot.model';
import { VariantSnapshotModel } from './variant-snapshot.model';

@Entity('variant_image_snapshot')
export class VariantImageSnapshotModel {
  @PrimaryColumn({ name: 'variant_uuid', type: 'uuid' })
  variantUuid: string;

  @PrimaryColumn({ name: 'image_uuid', type: 'uuid' })
  imageUuid: string;

  @Column({ name: 'sort_order', type: 'integer' })
  sortOrder: number;

  @ManyToOne(() => VariantSnapshotModel, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'variant_uuid' })
  variant: VariantSnapshotModel;

  @ManyToOne(() => ImageSnapshotModel, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'image_uuid' })
  image: ImageSnapshotModel;
}
