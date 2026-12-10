import { AttendanceStatus } from '@prisma/client';
import { IsIn, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class ReportAbsenceDto {
  @IsUUID('4', { message: 'Học sinh không hợp lệ.' })
  studentId!: string;

  @IsUUID('4', { message: 'Buổi học không hợp lệ.' })
  sessionId!: string;

  @IsIn([AttendanceStatus.ABSENT_EXCUSED, AttendanceStatus.ABSENT_UNEXCUSED], {
    message: 'Trạng thái báo vắng không hợp lệ.',
  })
  status!: AttendanceStatus;

  @IsString()
  @MinLength(2, { message: 'Vui lòng nhập lý do vắng (tối thiểu 2 ký tự).' })
  @MaxLength(300, { message: 'Lý do tối đa 300 ký tự.' })
  reason!: string;
}

