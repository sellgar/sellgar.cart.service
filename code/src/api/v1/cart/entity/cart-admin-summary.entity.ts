import { IdentityOwner } from '../../../../integration/identity/identity-owner.entity';
import { CartAdminMetadata } from './cart-admin-metadata.entity';

export interface CartAdminSummary extends CartAdminMetadata {
  owner: IdentityOwner;
  uuid: string;
  ownerUuid: string;
  version: string;
  shop: { uuid: string; name: string | null };
  itemsCount: number;
}
