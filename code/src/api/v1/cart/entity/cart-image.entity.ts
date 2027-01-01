export interface CartImageEntity {
  uuid: string;
  source: 's3' | 'external';
  path: string;
  fileName: string | null;
}
