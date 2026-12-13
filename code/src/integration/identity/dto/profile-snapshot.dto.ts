import { IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';

export class ProfileSnapshotDto {
  @IsUUID()
  uuid: string;

  @IsUUID()
  accountUuid: string;

  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(256)
  name: string | null;

  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(256)
  surname: string | null;

  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(256)
  patronymic: string | null;
}
