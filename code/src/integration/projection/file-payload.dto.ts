import { IsIn, IsInt, IsString, IsUUID, Min } from 'class-validator';

export class FilePayloadDto {
  @IsUUID() uuid: string;
  @IsInt() @Min(1) version: number;
  @IsString() name: string;
  @IsString() mime: string;
  @IsIn(['pending', 'ready', 'deleted']) status: string;
}
