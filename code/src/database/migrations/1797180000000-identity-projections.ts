import { MigrationInterface, QueryRunner } from 'typeorm';

export class IdentityProjections1797180000000 implements MigrationInterface {
  name = 'IdentityProjections1797180000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE inbox_event ALTER COLUMN aggregate_version TYPE bigint');
    await runner.query('ALTER TABLE sync_issue ALTER COLUMN expected_version TYPE bigint');
    await runner.query(`CREATE TABLE identity_subject_snapshot (
      realm varchar(16) NOT NULL CHECK (realm IN ('customer','guest')),
      uuid uuid NOT NULL,source_version bigint NOT NULL CHECK(source_version>0),payload jsonb NOT NULL,
      PRIMARY KEY(realm,uuid)
    )`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP TABLE identity_subject_snapshot');
  }
}
