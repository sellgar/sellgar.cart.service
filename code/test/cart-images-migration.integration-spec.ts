import 'reflect-metadata';

import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { DataSource } from 'typeorm';

import { CartDatabaseOptions } from '../src/database/cart-database.options';
import { CartImageProjection1797900000000 } from '../src/database/migrations/1797900000000-cart-image-projection';

if (existsSync('.env')) {
  for (const [key, value] of Object.entries(parseEnv(readFileSync('.env', 'utf8')))) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

describe('Existing Cart image relation migration', () => {
  const schema = `cart_image_migration_${randomUUID().replace(/-/g, '')}`;
  let db: DataSource;

  beforeAll(async () => {
    db = await new DataSource({
      ...CartDatabaseOptions.create({ ...process.env, CART_DATABASE_SCHEMA: schema }),
      entities: [],
      migrations: [],
    }).initialize();
    await db.query(`CREATE SCHEMA "${schema}"`);
    await db.query('CREATE TABLE variant_snapshot(uuid uuid PRIMARY KEY,image_uuid uuid)');
  });

  afterAll(async () => {
    if (db?.isInitialized) {
      await db.query(`DROP SCHEMA "${schema}" CASCADE`);
      await db.destroy();
    }
  });

  it('preserves existing references, supports missing images, and enforces both relation foreign keys', async () => {
    const variants = [randomUUID(), randomUUID(), randomUUID()];
    const image = randomUUID();
    await db.query('INSERT INTO variant_snapshot VALUES($1,$4),($2,$4),($3,NULL)', [...variants, image]);
    const runner = db.createQueryRunner();
    try {
      await new CartImageProjection1797900000000().up(runner);
      expect(await db.query('SELECT * FROM image_snapshot')).toEqual([
        { uuid: image, file_name: null, status: 'sync_pending', source_version: 0 },
      ]);
      expect(await db.query('SELECT * FROM variant_image_snapshot ORDER BY variant_uuid')).toEqual(
        variants
          .slice(0, 2)
          .sort()
          .map((uuid) => ({ variant_uuid: uuid, image_uuid: image, sort_order: 0 })),
      );
      await expect(
        db.query('INSERT INTO variant_image_snapshot VALUES($1,$2,0)', [variants[2], randomUUID()]),
      ).rejects.toThrow('foreign key');
      await expect(
        db.query('INSERT INTO variant_image_snapshot VALUES($1,$2,0)', [randomUUID(), image]),
      ).rejects.toThrow('foreign key');
      await new CartImageProjection1797900000000().down(runner);
      expect(await db.query('SELECT uuid,image_uuid FROM variant_snapshot ORDER BY uuid')).toEqual(
        variants
          .map((uuid, index) => ({ uuid, image_uuid: index === 2 ? null : image }))
          .sort((a, b) => a.uuid.localeCompare(b.uuid)),
      );
    } finally {
      await runner.release();
    }
  });
});
