import { Equals, IsDateString, IsIn, IsObject, IsUUID, Matches } from 'class-validator';

export class IdentityAccountEventDto {
  @IsUUID()
  eventUuid: string;

  @IsIn(['identity.customer.updated.v1'])
  eventType: string;

  @Equals('identity_srv')
  producer: string;

  @IsIn([1, 2, 3])
  schemaVersion: number;

  @IsIn(['customer'])
  aggregateType: string;

  @IsUUID()
  aggregateUuid: string;

  @Matches(/^[1-9][0-9]{0,18}$/)
  aggregateVersion: string;

  @IsDateString()
  occurredAt: string;

  @IsObject()
  payload: Record<string, unknown>;
}
