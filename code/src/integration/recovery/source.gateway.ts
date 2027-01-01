import { BadGatewayException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';

export const SOURCE_STORE = 'SOURCE_STORE';
export const SOURCE_PRODUCT = 'SOURCE_PRODUCT';
export const SOURCE_SHOP = 'SOURCE_SHOP';

@Injectable()
export class SourceGateway {
  constructor(
    @Inject(SOURCE_STORE) private readonly store: ClientProxy,
    @Inject(SOURCE_PRODUCT) private readonly product: ClientProxy,
    @Inject(SOURCE_SHOP) private readonly shop: ClientProxy,
    private readonly config: ConfigService,
  ) {}

  storeProductSnapshot(uuid: string): Promise<any> {
    return this.request(this.store, 'store.product.getSnapshot', { uuid });
  }
  storeProductByRecord(recordUuid: string): Promise<any> {
    return this.request(this.store, 'store.product.getByRecordUuid', { recordUuid });
  }
  allStoreProducts(nextToken?: string): Promise<any> {
    return this.request(this.store, 'store.product.getSnapshots', { query: { limit: 100, nextToken } });
  }
  catalogProduct(uuid: string): Promise<any> {
    return this.request(this.product, 'catalog.v2.product.getSnapshot', { uuid });
  }
  allShops(nextToken?: string): Promise<any> {
    return this.request(this.shop, 'shop.getAll', { limit: 100, nextToken });
  }
  shopByUuid(uuid: string): Promise<any> {
    return this.request(this.shop, 'shop.getByUuid', { uuid });
  }

  private async request(client: ClientProxy, cmd: string, data: object): Promise<any> {
    try {
      return await firstValueFrom(
        client.send({ cmd }, data).pipe(timeout(Number(this.config.get('SOURCE_REQUEST_TIMEOUT_MS', 5000)))),
      );
    } catch {
      throw new BadGatewayException('Authoritative source is unavailable');
    }
  }
}
