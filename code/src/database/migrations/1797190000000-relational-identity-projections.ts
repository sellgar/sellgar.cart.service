import { MigrationInterface, QueryRunner } from 'typeorm';

export class RelationalIdentityProjections1797190000000 implements MigrationInterface {
  name = 'RelationalIdentityProjections1797190000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE TABLE customer_account_snapshot (
      uuid uuid PRIMARY KEY,source_version bigint NOT NULL CHECK(source_version>0),
      status varchar(32) NOT NULL CHECK(status IN ('pending_confirmation','pending_password','active','blocked')),
      synced_at timestamptz NOT NULL DEFAULT now()
    )`);
    await runner.query(`CREATE TABLE customer_profile_snapshot (
      uuid uuid PRIMARY KEY,account_uuid uuid NOT NULL UNIQUE,
      source_version bigint NOT NULL CHECK(source_version>0),
      name varchar(256),surname varchar(256),patronymic varchar(256),synced_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT customer_profile_snapshot_account_fk FOREIGN KEY(account_uuid)
        REFERENCES customer_account_snapshot(uuid) ON DELETE RESTRICT
    )`);
    await runner.query(
      `INSERT INTO customer_account_snapshot(uuid,source_version,status) SELECT uuid,source_version,payload->>'status' FROM identity_subject_snapshot WHERE realm='customer'`,
    );
    await runner.query(`INSERT INTO customer_profile_snapshot(uuid,account_uuid,source_version,name,surname,patronymic)
      SELECT (payload->'profile'->>'uuid')::uuid,uuid,source_version,
        payload->'profile'->>'name',payload->'profile'->>'surname',payload->'profile'->>'patronymic'
      FROM identity_subject_snapshot WHERE realm='customer' AND payload->'profile'->>'uuid' IS NOT NULL`);
    await runner.query(`ALTER TABLE carts ADD CONSTRAINT carts_customer_account_fk
      FOREIGN KEY(owner_uuid) REFERENCES customer_account_snapshot(uuid) ON DELETE RESTRICT`);
    await runner.query(`DROP TABLE identity_subject_snapshot`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE carts DROP CONSTRAINT carts_customer_account_fk');
    await runner.query(`CREATE TABLE identity_subject_snapshot (
      realm varchar(16) NOT NULL CHECK(realm IN ('staff','customer','guest')),
      uuid uuid NOT NULL,source_version bigint NOT NULL CHECK(source_version>0),payload jsonb NOT NULL,
      PRIMARY KEY(realm,uuid))`);
    await runner.query(`INSERT INTO identity_subject_snapshot(realm,uuid,source_version,payload)
      SELECT 'customer',a.uuid,a.source_version,jsonb_build_object(
        'uuid',a.uuid,'realm','customer','version',a.source_version::text,'status',a.status,
        'name',p.name,'surname',p.surname,'patronymic',p.patronymic,
        'profile',CASE WHEN p.uuid IS NULL THEN NULL ELSE jsonb_build_object('uuid',p.uuid,'accountUuid',p.account_uuid,
          'name',p.name,'surname',p.surname,'patronymic',p.patronymic) END)
      FROM customer_account_snapshot a LEFT JOIN customer_profile_snapshot p ON p.account_uuid=a.uuid`);
    await runner.query('DROP TABLE customer_profile_snapshot,customer_account_snapshot');
  }
}
