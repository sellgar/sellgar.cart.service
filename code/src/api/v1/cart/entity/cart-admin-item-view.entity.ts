import { CartItemView } from './cart-item-view.entity';

export interface CartAdminItemView extends CartItemView {
  imageUuid: string | null;
}
