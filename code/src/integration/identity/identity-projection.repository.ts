import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DataSource, EntityManager, In, Not } from 'typeorm';

import { CustomerSnapshotDto } from './dto/customer-snapshot.dto';
import { IdentityAccountEventDto } from './dto/identity-account-event.dto';
import { IdentityOwner } from './identity-owner.entity';
import { CustomerAccountSnapshotModel } from './model/customer-account-snapshot.model';
import { CustomerProfileSnapshotModel } from './model/customer-profile-snapshot.model';

type Snapshot = CustomerSnapshotDto;

@Injectable()
export class IdentityProjectionRepository {
  constructor(@InjectDataSource() private readonly source: DataSource) {}

  async apply(input: unknown): Promise<'processed' | 'ignored' | 'parked'> {
    const event = await this.checked(IdentityAccountEventDto, input);
    if (BigInt(event.aggregateVersion) > 9223372036854775807n)
      throw new BadRequestException('Identity version exceeds bigint range');
    if (event.eventType !== `identity.${event.aggregateType}.updated.v1`)
      throw new BadRequestException('Identity event does not match its aggregate');
    if (event.schemaVersion === 1) return this.parkLegacy(event);
    const payload = await this.snapshot(event.payload);
    if (
      event.aggregateType !== payload.realm ||
      event.aggregateUuid !== payload.uuid ||
      event.aggregateVersion !== payload.version
    )
      throw new BadRequestException('Identity event does not match its snapshot');
    return this.source.transaction(async (manager) => {
      await this.lock(manager, payload);
      const [seen] = await manager.query('SELECT status FROM inbox_event WHERE event_uuid=$1', [event.eventUuid]);
      if (seen?.status === 'processed' || seen?.status === 'ignored') return 'ignored';
      const current = await this.version(manager, payload);
      const status =
        BigInt(payload.version) <= current
          ? 'ignored'
          : BigInt(payload.version) > current + 1n
            ? 'parked'
            : 'processed';
      await manager.query(
        `INSERT INTO inbox_event(event_uuid,producer,event_type,schema_version,aggregate_type,aggregate_uuid,aggregate_version,payload,status,attempts)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,1) ON CONFLICT(event_uuid) DO UPDATE SET attempts=inbox_event.attempts+1,status=EXCLUDED.status`,
        [
          event.eventUuid,
          event.producer,
          event.eventType,
          event.schemaVersion,
          event.aggregateType,
          event.aggregateUuid,
          event.aggregateVersion,
          JSON.stringify(payload),
          status,
        ],
      );
      if (status === 'parked') {
        await manager.query(
          `INSERT INTO sync_issue(event_uuid,reason,expected_version) VALUES($1,'version_gap',$2)
          ON CONFLICT(event_uuid) DO NOTHING`,
          [event.eventUuid, String(current + 1n)],
        );
      } else {
        if (status === 'processed') await this.write(manager, payload);
        await this.covered(manager, payload);
        await manager.query('UPDATE inbox_event SET processed_at=now() WHERE event_uuid=$1', [event.eventUuid]);
      }
      return status;
    });
  }

  async synchronize(input: unknown): Promise<void> {
    const payload = await this.snapshot(input);
    await this.source.transaction(async (manager) => {
      await this.lock(manager, payload);
      if (BigInt(payload.version) >= (await this.version(manager, payload))) await this.write(manager, payload);
      await this.covered(manager, payload);
    });
  }

  private async snapshot(input: unknown): Promise<Snapshot> {
    const realm = (input as { realm?: unknown } | null)?.realm;
    if (realm !== 'customer') throw new BadRequestException('Unsupported Identity account');
    const payload = await this.checked(CustomerSnapshotDto, input);
    if (BigInt(payload.version) > 9223372036854775807n)
      throw new BadRequestException('Identity version exceeds bigint range');
    if (payload.profile && payload.profile.accountUuid !== payload.uuid)
      throw new BadRequestException('Identity profile belongs to another account');
    return payload;
  }

  private async checked<T extends object>(type: new () => T, input: unknown): Promise<T> {
    const value = plainToInstance(type, input);
    if (!value || (await validate(value, { whitelist: true, forbidUnknownValues: true })).length)
      throw new BadRequestException('Invalid Identity snapshot');
    return value;
  }

  private lock(manager: EntityManager, payload: Snapshot): Promise<unknown> {
    return manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
      `identity_srv:${payload.realm}:${payload.uuid}`,
    ]);
  }

  private async version(manager: EntityManager, payload: Pick<Snapshot, 'realm' | 'uuid'>): Promise<bigint> {
    const row = await manager.findOneBy(CustomerAccountSnapshotModel, { uuid: payload.uuid });
    return BigInt(row?.sourceVersion ?? 0);
  }

  private async write(manager: EntityManager, payload: Snapshot): Promise<void> {
    const account = {
      uuid: payload.uuid,
      sourceVersion: payload.version,
      status: payload.status,
      syncedAt: new Date(),
    };
    await manager.upsert(CustomerAccountSnapshotModel, account, ['uuid']);
    await manager.delete(CustomerProfileSnapshotModel, {
      accountUuid: payload.uuid,
      ...(payload.profile ? { uuid: Not(payload.profile.uuid) } : {}),
    });
    if (payload.profile)
      await manager.upsert(
        CustomerProfileSnapshotModel,
        {
          ...payload.profile,
          sourceVersion: payload.version,
          syncedAt: account.syncedAt,
        },
        ['uuid'],
      );
  }

  private async parkLegacy(event: IdentityAccountEventDto): Promise<'ignored' | 'parked'> {
    return this.source.transaction(async (manager) => {
      const reference = { realm: event.aggregateType as Snapshot['realm'], uuid: event.aggregateUuid };
      await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
        `identity_srv:${reference.realm}:${reference.uuid}`,
      ]);
      const [seen] = await manager.query('SELECT status FROM inbox_event WHERE event_uuid=$1', [event.eventUuid]);
      if (seen?.status === 'processed' || seen?.status === 'ignored') return 'ignored';
      const current = await this.version(manager, reference);
      const status = BigInt(event.aggregateVersion) <= current ? 'ignored' : 'parked';
      await manager.query(
        `INSERT INTO inbox_event(event_uuid,producer,event_type,schema_version,aggregate_type,aggregate_uuid,aggregate_version,payload,status)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(event_uuid) DO NOTHING`,
        [
          event.eventUuid,
          event.producer,
          event.eventType,
          event.schemaVersion,
          event.aggregateType,
          event.aggregateUuid,
          event.aggregateVersion,
          JSON.stringify({ uuid: event.aggregateUuid, realm: event.aggregateType, version: event.aggregateVersion }),
          status,
        ],
      );
      if (status === 'parked')
        await manager.query(
          `INSERT INTO sync_issue(event_uuid,reason,expected_version)
        VALUES($1,'snapshot_schema_upgrade',$2) ON CONFLICT(event_uuid) DO NOTHING`,
          [event.eventUuid, String(current + 1n)],
        );
      return status;
    });
  }

  private async covered(manager: EntityManager, payload: Snapshot): Promise<void> {
    await manager.query(
      `UPDATE sync_issue si SET resolved_at=now() FROM inbox_event ie
      WHERE si.event_uuid=ie.event_uuid AND si.resolved_at IS NULL AND ie.producer='identity_srv'
      AND ie.aggregate_type=$1 AND ie.aggregate_uuid=$2 AND ie.aggregate_version<=$3`,
      [payload.realm, payload.uuid, payload.version],
    );
    await manager.query(
      `UPDATE inbox_event SET status='ignored',processed_at=now()
      WHERE producer='identity_srv' AND aggregate_type=$1 AND aggregate_uuid=$2 AND aggregate_version<=$3 AND status='parked'`,
      [payload.realm, payload.uuid, payload.version],
    );
  }

  async owners(manager: EntityManager, uuids: string[]): Promise<Map<string, IdentityOwner>> {
    if (!uuids.length) return new Map();
    const rows = await manager.find(CustomerAccountSnapshotModel, {
      where: { uuid: In(uuids) },
      relations: { profile: true },
    });
    return new Map(
      rows.map((row) => [
        row.uuid,
        {
          kind: 'user' as const,
          user: {
            name: row.profile?.name ?? null,
            surname: row.profile?.surname ?? null,
            patronymic: row.profile?.patronymic ?? null,
          },
        },
      ]),
    );
  }

  unknown(): IdentityOwner {
    return { kind: 'unknown', user: null };
  }
}

export const REALMS: readonly string[] = ['customer'];
