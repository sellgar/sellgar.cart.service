import { MigrationInterface, QueryRunner } from 'typeorm';
import { stageFileLocations } from './support/file-locations';

export class CartImageLocations1798766403000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await stageFileLocations(runner);
    await runner.query(
      'ALTER TABLE variant_image_snapshot ADD COLUMN source text, ADD COLUMN path text, ADD COLUMN file_name text',
    );
    await runner.query(
      "UPDATE variant_image_snapshot link SET source='s3',path=f.path,file_name=coalesce(i.file_name,f.file_name) FROM legacy_file_location f,image_snapshot i WHERE f.uuid=link.image_uuid AND i.uuid=link.image_uuid",
    );
    const [missing] = await runner.query(
      'SELECT count(*)::int AS n FROM variant_image_snapshot WHERE path IS NULL',
    );
    if (missing.n) throw new Error('File location manifest does not cover Cart images');
    await runner.query(`ALTER TABLE variant_image_snapshot ALTER COLUMN source SET NOT NULL, ALTER COLUMN path SET NOT NULL,
      ADD CONSTRAINT variant_image_snapshot_source_ck CHECK(source IN ('s3','external')), ADD CONSTRAINT variant_image_snapshot_path_ck CHECK(length(path)>0), DROP CONSTRAINT variant_image_snapshot_image_uuid_fkey`);
    await runner.query('DROP TABLE image_snapshot');
    await runner.query(
      "DELETE FROM sync_issue WHERE event_uuid IN (SELECT event_uuid FROM inbox_event WHERE producer='file_srv')",
    );
    await runner.query("DELETE FROM inbox_event WHERE producer='file_srv'");
  }
  async down(): Promise<void> {
    throw new Error('Restore the pre-migration backup to recover retired File projections');
  }
}
