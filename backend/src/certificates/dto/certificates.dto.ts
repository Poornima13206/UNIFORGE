import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateCertificateDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  issuingOrganization?: string;

  @IsOptional()
  @IsIn(['certificate', 'leetcode_screenshot'])
  submissionType?: 'certificate' | 'leetcode_screenshot';

  @IsIn([
    'technical',
    'sports',
    'cultural',
    'research',
    'internship',
    'hackathon',
    'workshop',
    'department_contribution',
  ])
  category!:
    | 'technical'
    | 'sports'
    | 'cultural'
    | 'research'
    | 'internship'
    | 'hackathon'
    | 'workshop'
    | 'department_contribution';

  @IsIn(['college', 'state', 'national', 'international'])
  level!: 'college' | 'state' | 'national' | 'international';

  @IsIn(['participation', 'winner', 'runner-up'])
  result!: 'participation' | 'winner' | 'runner-up';

  @IsDateString()
  issueDate!: string;

  @IsOptional()
  @IsUUID()
  reviewerId?: string;
}

export class ReviewCertificateDto {
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  manualEasy?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  manualMedium?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  manualHard?: number;
}

export class CertificateAccessRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class DecideCertificateAccessDto {
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}
