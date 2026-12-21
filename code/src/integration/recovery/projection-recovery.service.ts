import { CursorPage } from '@sellgar/pagination';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import { checked } from '../../common/checked';
import { ProductPayloadDto } from '../projection/source-payload.dto';
import { legacyStoreSnapshot, storePayload } from '../projection/store-payload';
import { ProjectionKind } from '../projection/integration-event';
import { ProjectionService } from '../projection/projection.service';
import { SourceGateway } from './source.gateway';

@Injectable()
export class ProjectionRecoveryService implements OnModuleDestroy {
  private readonly logger = new Logger(ProjectionRecoveryService.name);
  private timer?: ReturnType<typeof setInterval>;
  private pending?: Promise<void>;
  private stopped = false;
  private bootstrapped = false;

  constructor(
    @InjectDataSource() private readonly source: DataSource,
    private readonly gateway: SourceGateway,
    private readonly projections: ProjectionService,
    private readonly config: ConfigService,
  ) {}

  start(): void {
    if (this.timer || this.stopped) return;
    this.bootstrapped = String(this.config.get('CART_BOOTSTRAP_ON_START', 'true')) !== 'true';
    this.timer = setInterval(() => this.tick(), Number(this.config.get('CART_RECOVERY_INTERVAL_MS', 5000)));
    this.tick();
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    await this.pending;
  }

  async synchronize(kind: ProjectionKind, uuid: string): Promise<void> {
    switch (kind) {
      case 'file':
        await this.projections.synchronize('file', await this.gateway.fileSnapshot(uuid));
        return;
      case 'shop':
        await this.projections.synchronize('shop', await this.gateway.shopByUuid(uuid));
        return;
      case 'product':
        await this.product(uuid);
        return;
      case 'store_product':
        await this.storeProduct(await this.gateway.storeProductSnapshot(uuid));
        return;
      case 'record_inventory':
        await this.storeProduct(await this.gateway.storeProductByRecord(uuid));
        return;
    }
  }

  async bootstrap(): Promise<{ products: number }> {
    await this.visitPages(
      (token) => this.gateway.allShops(token),
      (shop) => this.projections.synchronize('shop', shop),
    );
    const products = await this.visitPages(
      (token) => this.gateway.allStoreProducts(token),
      (product) => this.storeProduct(product),
    );
    return { products };
  }

  private async visitPages(
    load: (token?: string) => Promise<CursorPage<any>>,
    consume: (item: any) => Promise<unknown>,
  ): Promise<number> {
    const seen = new Set<string>();
    let nextToken: string | undefined;
    let count = 0;
    while (!this.stopped) {
      const page = await load(nextToken);
      const token = page?.meta?.nextToken;
      if (
        !Array.isArray(page.items) ||
        (token !== null && (typeof token !== 'string' || token.length === 0 || seen.has(token)))
      ) {
        throw new Error('Invalid cursor page from bootstrap source');
      }
      for (const item of page.items) {
        if (this.stopped) break;
        await consume(item);
        count += 1;
      }
      if (token === null) break;
      seen.add(token);
      nextToken = token;
    }
    return count;
  }

  async recover(): Promise<void> {
    const missing: { uuid: string }[] = await this.source.query(
      'SELECT uuid FROM image_snapshot WHERE source_version=0 ORDER BY uuid LIMIT 50',
    );
    for (const image of missing) {
      if (this.stopped) break;
      try {
        await this.synchronize('file', image.uuid);
      } catch {
        this.logger.warn('Image projection recovery pending');
      }
    }
    const issues: {
      aggregate_type: ProjectionKind;
      aggregate_uuid: string;
      payload: { recordUuid?: string };
    }[] = await this.source.query(`SELECT ie.aggregate_type,ie.aggregate_uuid,ie.payload
      FROM sync_issue si JOIN inbox_event ie USING(event_uuid) WHERE si.resolved_at IS NULL AND ie.producer IN ('file_srv','product_srv','shop_srv','store_srv') ORDER BY si.created_at LIMIT 50`);
    for (const issue of issues) {
      if (this.stopped) break;
      try {
        const uuid =
          issue.aggregate_type === 'record_inventory' ? issue.payload.recordUuid : issue.aggregate_uuid;
        if (!uuid) throw new Error('Inventory recovery has no record reference');
        await this.synchronize(issue.aggregate_type, uuid);
      } catch {
        this.logger.warn(`Projection recovery pending: ${issue.aggregate_type}`);
      }
    }
  }

  private async product(uuid: string): Promise<void> {
    const product = await checked(ProductPayloadDto, await this.gateway.catalogProduct(uuid));
    const imageUuids = [
      ...new Set(product.variants.flatMap((v) => v.images.map((image) => image.imageUuid))),
    ];
    const known: { uuid: string }[] = await this.source.query(
      'SELECT uuid FROM image_snapshot WHERE uuid=ANY($1::uuid[]) AND source_version > 0',
      [imageUuids],
    );
    const present = new Set(known.map((image) => image.uuid));
    for (const imageUuid of imageUuids) {
      if (!present.has(imageUuid)) await this.synchronize('file', imageUuid);
    }
    await this.projections.synchronize('product', product);
  }

  private async storeProduct(product: any): Promise<void> {
    // Validate root first, before using its identifiers for owner requests.
    product = await storePayload(product, legacyStoreSnapshot(product));
    await this.synchronize('shop', product.shopUuid);
    await this.synchronize('product', product.productUuid);
    await this.projections.synchronize('store_product', product);
  }

  private tick(): void {
    if (this.pending || this.stopped) return;
    this.pending = (async () => {
      if (!this.bootstrapped) {
        await this.bootstrap();
        this.bootstrapped = true;
      }
      await this.recover();
    })()
      .catch(() => this.logger.warn('Projection bootstrap/recovery will retry'))
      .finally(() => {
        this.pending = undefined;
      });
  }
}
