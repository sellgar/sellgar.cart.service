import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { firstValueFrom, timeout } from 'rxjs';

import { IdentityProjectionRepository, REALMS } from './identity-projection.repository';

export const IDENTITY_PROJECTION_SOURCE = 'IDENTITY_PROJECTION_SOURCE';
type Cursor = { realm: string; uuid: string };

@Injectable()
export class IdentityProjectionRecoveryService implements OnModuleDestroy {
  private readonly logger = new Logger(IdentityProjectionRecoveryService.name);
  private timer?: ReturnType<typeof setInterval>;
  private pending?: Promise<void>;
  private stopped = false;
  private bootstrapped = false;

  constructor(
    @Inject(IDENTITY_PROJECTION_SOURCE) private readonly identity: ClientProxy,
    private readonly projections: IdentityProjectionRepository,
    private readonly config: ConfigService,
    @InjectDataSource() private readonly source: DataSource,
  ) {}

  start(): void {
    if (this.timer || this.stopped) return;
    this.timer = setInterval(
      () => void this.recover(),
      Number(this.config.get('IDENTITY_PROJECTION_RECOVERY_INTERVAL_MS', 5000)),
    );
    void this.recover();
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    await this.pending;
  }

  recover(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    this.pending ??= (async () => {
      if (!this.bootstrapped) {
        await this.bootstrap();
        this.bootstrapped = true;
      }
      await this.recoverGaps();
    })()
      .catch(() => {
        this.logger.warn('Identity projection recovery pending; local reads remain available');
      })
      .finally(() => {
        this.pending = undefined;
      });
    return this.pending;
  }

  private async bootstrap(): Promise<void> {
    let after: Cursor | undefined;
    const seen = new Set<string>();
    while (!this.stopped) {
      const page = await firstValueFrom(
        this.identity
          .send({ cmd: 'identity.subject.getSnapshots' }, { realms: REALMS, ...(after ? { after } : {}) })
          .pipe(timeout(5000)),
      );
      if (!Array.isArray(page?.items) || !('next' in page)) throw new Error('Invalid Identity snapshot page');
      for (const item of page.items) {
        if (this.stopped) return;
        await this.projections.synchronize(item);
      }
      if (page.next === null) return;
      if (!REALMS.includes(page.next?.realm) || typeof page.next?.uuid !== 'string')
        throw new Error('Invalid Identity snapshot cursor');
      const key = `${page.next.realm}:${page.next.uuid}`;
      if (seen.has(key)) throw new Error('Repeated Identity snapshot cursor');
      seen.add(key);
      after = page.next;
    }
  }
  private async recoverGaps(): Promise<void> {
    const rows: { aggregate_type: string; aggregate_uuid: string }[] = await this.source.query(`
      SELECT DISTINCT ie.aggregate_type,ie.aggregate_uuid FROM sync_issue si JOIN inbox_event ie USING(event_uuid)
      WHERE si.resolved_at IS NULL AND ie.producer='identity_srv' AND ie.aggregate_type IN ('customer') LIMIT 50`);
    for (const row of rows) {
      if (this.stopped) return;
      const snapshot = await firstValueFrom(
        this.identity
          .send({ cmd: 'identity.subject.getSnapshot' }, { realm: row.aggregate_type, uuid: row.aggregate_uuid })
          .pipe(timeout(5000)),
      );
      if (snapshot?.realm !== row.aggregate_type || snapshot?.uuid !== row.aggregate_uuid)
        throw new Error('Identity recovery returned another subject');
      await this.projections.synchronize(snapshot);
    }
  }
}
