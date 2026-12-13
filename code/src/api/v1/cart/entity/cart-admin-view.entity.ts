import { IdentityOwner } from '../../../../integration/identity/identity-owner.entity';
import { CartView } from './cart-view.entity';
import { CartAdminMetadata } from './cart-admin-metadata.entity';

export interface CartAdminView extends CartView, CartAdminMetadata {
  owner: IdentityOwner;
}
