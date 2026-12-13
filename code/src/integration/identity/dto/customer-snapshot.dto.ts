import { Equals } from 'class-validator';

import { AccountSnapshotDto } from './account-snapshot.dto';

export class CustomerSnapshotDto extends AccountSnapshotDto {
  @Equals('customer')
  realm: 'customer';
}
