import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { ExtraPermission } from '../../auth/auth.types';

export class CreateUserDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsIn(['student', 'faculty', 'admin'])
  role!: 'student' | 'faculty' | 'admin';

  @IsOptional()
  @IsString()
  @MinLength(2)
  fullName?: string;

  @IsOptional()
  @IsString()
  departmentCode?: string;

  @IsOptional()
  @IsString()
  usn?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  year?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(8)
  currentSemester?: number;

  @IsOptional()
  @IsString()
  section?: string;

  @IsOptional()
  @IsInt()
  @Min(2000)
  @Max(2100)
  batch?: number;

  @IsOptional()
  @IsUUID()
  proctorId?: string;

  @IsOptional()
  @IsString()
  designation?: string;

  @IsOptional()
  @IsBoolean()
  hodFlag?: boolean;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  fullName?: string;

  @IsOptional()
  @IsString()
  departmentCode?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  year?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(8)
  currentSemester?: number;

  @IsOptional()
  @IsString()
  section?: string;

  @IsOptional()
  @IsInt()
  @Min(2000)
  @Max(2100)
  batch?: number;

  @IsOptional()
  @IsString()
  designation?: string;

  @IsOptional()
  @IsBoolean()
  hodFlag?: boolean;
}

export class UpdateUserStatusDto {
  @IsIn(['active', 'blocked'])
  status!: 'active' | 'blocked';
}

export class AssignProctorDto {
  @IsOptional()
  @IsUUID()
  proctorId!: string | null;
}

export class BulkUploadCsvDto {
  @IsOptional()
  @IsString()
  csv?: string;
}

export class UpdateUserPermissionsDto {
  @IsArray()
  @IsIn(['placement_cell', 'achievers_committee'], { each: true })
  permissions!: ExtraPermission[];
}
