import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateClassInput {
  @IsUUID()
  teacherId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @IsString()
  @Matches(/^\d{4}-\d{4}$/, { message: 'academicYear must match YYYY-YYYY' })
  academicYear!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  gradeLevel?: string;
}

export class UpdateClassInput {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{4}$/, { message: 'academicYear must match YYYY-YYYY' })
  academicYear?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  gradeLevel?: string;
}

export class EnrollStudentInput {
  @IsUUID()
  studentId!: string;
}

export class JoinClassInput {
  @IsString()
  @MinLength(4)
  @MaxLength(40)
  code!: string;
}

export class UpdateWhitelistInput {
  @IsArray()
  @ArrayMinSize(0)
  @ArrayMaxSize(500)
  @IsString({ each: true })
  whitelist!: string[];
}

export class CreateAssignmentInput {
  @IsUUID()
  simulationId!: string;

  @IsOptional()
  @IsString()
  dueAt?: string;
}
