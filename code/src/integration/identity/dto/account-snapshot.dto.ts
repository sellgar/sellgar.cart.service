import { Type } from 'class-transformer';
import { IsDefined, IsEnum, IsUUID, Matches, ValidateIf, ValidateNested } from 'class-validator';

import { IdentityAccountStatus } from '../identity-account-status';
import { ProfileSnapshotDto } from './profile-snapshot.dto';

export abstract class AccountSnapshotDto {
  @IsUUID()
  uuid: string;

  @Matches(/^[1-9][0-9]{0,18}$/)
  version: string;

  @IsEnum(IdentityAccountStatus)
  status: IdentityAccountStatus;

  @ValidateIf((_o, v) => v !== null)
  @IsDefined()
  @ValidateNested()
  @Type(() => ProfileSnapshotDto)
  profile: ProfileSnapshotDto | null;
}
