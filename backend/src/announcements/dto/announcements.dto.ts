import {
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateAnnouncementDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  title!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  body!: string;

  @IsIn(['update', 'event'])
  type!: 'update' | 'event';

  @IsOptional()
  @IsDateString()
  eventDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsDateString()
  deadlineDate?: string;

  @IsIn(['everyone', 'semester', 'proctee_group'])
  targetType!: 'everyone' | 'semester' | 'proctee_group';

  @IsOptional()
  @IsString()
  targetValue?: string | null;

  @IsOptional()
  @IsArray()
  targetBatches?: number[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  targetBranchIds?: string[];
}

export class UpdateAnnouncementDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  body?: string;

  @IsOptional()
  @IsIn(['update', 'event'])
  type?: 'update' | 'event';

  @IsOptional()
  @IsDateString()
  eventDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsDateString()
  deadlineDate?: string;
}
