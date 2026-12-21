import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('image_snapshot')
export class ImageSnapshotModel {
  @PrimaryColumn({ name: 'uuid', type: 'uuid' })
  uuid: string;

  @Column({ name: 'file_name', type: 'text', nullable: true })
  fileName: string | null;

  @Column({ name: 'status', type: 'text' })
  status: string;

  @Column({ name: 'source_version', type: 'integer' })
  sourceVersion: number;
}
