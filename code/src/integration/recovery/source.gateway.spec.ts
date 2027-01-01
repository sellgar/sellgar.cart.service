import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import { of, throwError } from 'rxjs';

import { SourceGateway } from './source.gateway';

describe('Projection recovery sources', () => {
  const client = { send: jest.fn() };
  const gateway = new SourceGateway(
    client as unknown as ClientProxy,
    client as unknown as ClientProxy,
    client as unknown as ClientProxy,
    new ConfigService({ SOURCE_REQUEST_TIMEOUT_MS: '5000' }),
  );

  beforeEach(() => client.send.mockReset());

  it('reads full snapshots including archived sales and passes bootstrap continuation tokens', async () => {
    const snapshot = { uuid: 'store-product', version: 2, status: 'archived', offers: [] };
    client.send.mockReturnValue(of(snapshot));
    await expect(gateway.storeProductSnapshot('store-product')).resolves.toEqual(snapshot);
    await gateway.storeProductByRecord('record');
    await gateway.allStoreProducts('store-next');
    await gateway.catalogProduct('catalog');
    await gateway.allShops('shop-next');
    await gateway.shopByUuid('shop');
    expect(client.send.mock.calls).toEqual([
      [{ cmd: 'store.product.getSnapshot' }, { uuid: 'store-product' }],
      [{ cmd: 'store.product.getByRecordUuid' }, { recordUuid: 'record' }],
      [{ cmd: 'store.product.getSnapshots' }, { query: { limit: 100, nextToken: 'store-next' } }],
      [{ cmd: 'catalog.v2.product.getSnapshot' }, { uuid: 'catalog' }],
      [{ cmd: 'shop.getAll' }, { limit: 100, nextToken: 'shop-next' }],
      [{ cmd: 'shop.getByUuid' }, { uuid: 'shop' }],
    ]);
  });

  it('reports transport failure to the recovery worker', async () => {
    client.send.mockReturnValue(throwError(() => new Error('transport unavailable')));
    await expect(gateway.storeProductSnapshot('store-product')).rejects.toThrow('source is unavailable');
  });
});
