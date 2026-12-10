import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { AttendanceStatus } from '@prisma/client';

export class MarkAttendanceDto {
  @IsOptional()
  @IsEnum(AttendanceStatus)
  status?: AttendanceStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  teacherNote?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  proctorComment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  parentRequestReason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  emergencyNotice?: string;
}

