import { IdentityPerson } from './identity-person.entity';

export interface IdentityOwner {
  kind: 'user' | 'unknown';
  user: IdentityPerson | null;
}
