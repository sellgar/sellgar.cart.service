import { MigrationInterface, QueryRunner } from 'typeorm';

export class CartImageProjection1797900000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE TABLE image_snapshot (
      uuid uuid PRIMARY KEY, file_name text,
      status text NOT NULL DEFAULT 'sync_pending' CHECK(status IN ('sync_pending','pending','ready','deleted')),
      source_version integer NOT NULL DEFAULT 0 CHECK(source_version >= 0)
    )`);
    await runner.query(`CREATE TABLE variant_image_snapshot (
      variant_uuid uuid NOT NULL REFERENCES variant_snapshot(uuid) ON DELETE CASCADE,
      image_uuid uuid NOT NULL REFERENCES image_snapshot(uuid) ON DELETE RESTRICT,
      sort_order integer NOT NULL CHECK(sort_order >= 0),
      PRIMARY KEY(variant_uuid,image_uuid)
    )`);
    await runner.query('CREATE INDEX variant_image_snapshot_image_idx ON variant_image_snapshot(image_uuid)');
    await runner.query(`INSERT INTO image_snapshot(uuid)
      SELECT DISTINCT image_uuid FROM variant_snapshot WHERE image_uuid IS NOT NULL`);
    await runner.query(`INSERT INTO variant_image_snapshot(variant_uuid,image_uuid,sort_order)
      SELECT uuid,image_uuid,0 FROM variant_snapshot WHERE image_uuid IS NOT NULL`);
    await runner.query('ALTER TABLE variant_snapshot DROP COLUMN image_uuid');
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE variant_snapshot ADD COLUMN image_uuid uuid');
    await runner.query(`UPDATE variant_snapshot v SET image_uuid=(SELECT vi.image_uuid
      FROM variant_image_snapshot vi WHERE vi.variant_uuid=v.uuid ORDER BY vi.sort_order,vi.image_uuid LIMIT 1)`);
    await runner.query('DROP TABLE variant_image_snapshot');
    await runner.query('DROP TABLE image_snapshot');
  }
}
