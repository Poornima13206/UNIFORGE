import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class ConnectionRequestDto {
  @IsUUID()
  targetStudentId!: string;
}

export class RespondConnectionDto {
  @IsIn(['accepted', 'rejected'])
  decision!: 'accepted' | 'rejected';
}

export class CreateReportDto {
  @IsUUID()
  targetUserId!: string;

  @IsOptional()
  @IsUUID()
  connectionId?: string;

  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class ResolveReportDto {
  @IsIn(['resolved', 'dismissed'])
  status!: 'resolved' | 'dismissed';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  resolutionNote?: string;
}
