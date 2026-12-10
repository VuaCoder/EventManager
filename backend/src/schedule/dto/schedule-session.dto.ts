import { SessionStatus, SessionType } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateScheduleSessionDto {
  @IsUUID('4', { message: 'CLB không hợp lệ.' })
  clubId!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Ngày học phải theo định dạng YYYY-MM-DD.',
  })
  date!: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Giờ bắt đầu phải theo định dạng HH:mm.',
  })
  startTime!: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Giờ kết thúc phải theo định dạng HH:mm.',
  })
  endTime!: string;

  @IsOptional()
  @IsEnum(SessionType)
  type?: SessionType;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  topic?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateScheduleSessionDto {
  @IsOptional()
  @IsUUID('4', { message: 'CLB không hợp lệ.' })
  clubId?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Ngày học phải theo định dạng YYYY-MM-DD.',
  })
  date?: string;

  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Giờ bắt đầu phải theo định dạng HH:mm.',
  })
  startTime?: string;

  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Giờ kết thúc phải theo định dạng HH:mm.',
  })
  endTime?: string;

  @IsOptional()
  @IsEnum(SessionType)
  type?: SessionType;

  @IsOptional()
  @IsEnum(SessionStatus)
  status?: SessionStatus;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  topic?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

