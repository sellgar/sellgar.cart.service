import { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveIdentityLoginData1797200000000 implements MigrationInterface {
  name = 'RemoveIdentityLoginData1797200000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      'ALTER TABLE customer_account_snapshot DROP COLUMN IF EXISTS email, DROP COLUMN IF EXISTS phone',
    );
    await runner.query(`UPDATE inbox_event SET payload=payload-'login'-'email'-'phone'
      WHERE producer='identity_srv' AND aggregate_type IN ('customer','staff')`);
  }

  async down(): Promise<void> {
    // The corrected, unpublished baseline has no credential columns. Do not recreate discarded login data.
  }
}
