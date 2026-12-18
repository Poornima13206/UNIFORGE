import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreatePlacementOpportunityDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  companyName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  companyLogoUrl?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  jobTitle!: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  companyDescription?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(5000)
  jobDescription!: string;

  @IsArray()
  eligibleBatches!: Array<number>;

  @IsArray()
  @IsUUID('4', { each: true })
  eligibleBranchIds!: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  minimumCgpa?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  maximumBacklogs?: number;

  @IsArray()
  @IsString({ each: true })
  requiredSkills!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  otherEligibilityRequirements?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  salaryOrStipend?: string;

  @IsOptional()
  @IsDateString()
  companyVisitDate?: string;

  @IsDateString()
  applicationOpenDate!: string;

  @IsDateString()
  applicationCloseDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  additionalInstructions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  officialCompanyUrl?: string;

  @IsOptional()
  @IsBoolean()
  allowExceptions?: boolean;

  @IsOptional()
  @IsUUID()
  responsiblePublisherId?: string;
}

export class UpdatePlacementOpportunityDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  companyName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  companyLogoUrl?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  jobTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  companyDescription?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(5000)
  jobDescription?: string;

  @IsOptional()
  @IsArray()
  eligibleBatches?: number[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  eligibleBranchIds?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  minimumCgpa?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  maximumBacklogs?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredSkills?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  otherEligibilityRequirements?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  salaryOrStipend?: string;

  @IsOptional()
  @IsDateString()
  companyVisitDate?: string;

  @IsOptional()
  @IsDateString()
  applicationOpenDate?: string;

  @IsOptional()
  @IsDateString()
  applicationCloseDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  additionalInstructions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  officialCompanyUrl?: string;

  @IsOptional()
  @IsBoolean()
  allowExceptions?: boolean;

  @IsOptional()
  @IsIn(['upcoming', 'open', 'closed', 'completed'])
  status?: 'upcoming' | 'open' | 'closed' | 'completed';
}

export class ApplyPlacementDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  technicalSkills?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  experienceProjects?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  additionalInfo?: string;
}

export class UpdatePlacementApplicationStatusDto {
  @IsIn(['submitted', 'under_review', 'shortlisted', 'rejected', 'selected'])
  status!: 'submitted' | 'under_review' | 'shortlisted' | 'rejected' | 'selected';

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  internalRemarks?: string;
}

export class VerifyStudentPlacementProfileDto {
  @IsOptional()
  @IsIn(['verified', 'rejected'])
  cgpaStatus?: 'verified' | 'rejected';

  @IsOptional()
  @IsIn(['verified', 'rejected'])
  activeBacklogsStatus?: 'verified' | 'rejected';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  cgpaRemark?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  activeBacklogsRemark?: string;
}

export class ReassignPlacementPublisherDto {
  @IsUUID()
  responsiblePublisherId!: string;
}

export class SubmitStudentPlacementProfileDto {
  @IsNumber()
  @Min(0)
  @Max(10)
  cgpa!: number;

  @IsInt()
  @Min(0)
  activeBacklogs!: number;
}

export class ReviewAcademicVerificationDto {
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  rejectionReason?: string;
}
