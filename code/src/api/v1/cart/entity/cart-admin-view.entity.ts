import { IdentityOwner } from '../../../../integration/identity/identity-owner.entity';
import { CartView } from './cart-view.entity';
import { CartAdminMetadata } from './cart-admin-metadata.entity';
import { CartAdminItemView } from './cart-admin-item-view.entity';

export interface CartAdminView extends CartView, CartAdminMetadata {
  items: CartAdminItemView[];
  owner: IdentityOwner;
}
