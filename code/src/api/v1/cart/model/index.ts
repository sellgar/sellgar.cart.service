import { CustomerProfileSnapshotModel } from '../../../../integration/identity/model/customer-profile-snapshot.model';
import { CustomerAccountSnapshotModel } from '../../../../integration/identity/model/customer-account-snapshot.model';

import { CartModel } from './carts.model';
import { CartItemModel } from './cart-items.model';
import { CartCheckoutModel } from './cart-checkouts.model';
import { ShopSnapshotModel } from './shop-snapshot.model';
import { ProductSnapshotModel } from './product-snapshot.model';
import { ImageSnapshotModel } from './image-snapshot.model';
import { VariantImageSnapshotModel } from './variant-image-snapshot.model';
import { VariantSnapshotModel } from './variant-snapshot.model';
import { StoreProductSnapshotModel } from './store-product-snapshot.model';
import { StoreOfferSnapshotModel } from './store-offer-snapshot.model';
import { AccountingRecordSnapshotModel } from './accounting-record-snapshot.model';
import { RecordInventorySnapshotModel } from './record-inventory-snapshot.model';
import { CommandRequestModel } from './command-request.model';
import { InboxEventModel } from './inbox-event.model';
import { OutboxEventModel } from './outbox-event.model';
import { SyncIssueModel } from './sync-issue.model';

export const CART_MODELS = [
  CustomerProfileSnapshotModel,
  CustomerAccountSnapshotModel,
  CartModel,
  CartItemModel,
  CartCheckoutModel,
  ShopSnapshotModel,
  ProductSnapshotModel,
  VariantSnapshotModel,
  ImageSnapshotModel,
  VariantImageSnapshotModel,
  StoreProductSnapshotModel,
  StoreOfferSnapshotModel,
  AccountingRecordSnapshotModel,
  RecordInventorySnapshotModel,
  CommandRequestModel,
  InboxEventModel,
  OutboxEventModel,
  SyncIssueModel,
];
