import { readFileSync } from 'node:fs';
import { QueryRunner } from 'typeorm';

// One-time migration input, exported from the authoritative File database. Never used by application code.
export async function stageFileLocations(runner: QueryRunner): Promise<void> {
  await runner.query(`CREATE TEMP TABLE legacy_file_location (
    uuid uuid PRIMARY KEY, path text NOT NULL, file_name text NOT NULL
  ) ON COMMIT DROP`);
  if (!process.env.FILE_LOCATION_MANIFEST) return;
  const manifest: unknown = JSON.parse(readFileSync(process.env.FILE_LOCATION_MANIFEST, 'utf8'));
  if (
    !manifest ||
    typeof manifest !== 'object' ||
    !('version' in manifest) ||
    manifest.version !== 1 ||
    !('files' in manifest) ||
    !Array.isArray(manifest.files)
  )
    throw new Error('Invalid File location manifest');
  await runner.query(
    `INSERT INTO legacy_file_location(uuid,path,file_name)
    SELECT uuid,path,name FROM jsonb_to_recordset($1::jsonb) AS file(uuid uuid,path text,name text)`,
    [JSON.stringify(manifest.files)],
  );
}
