import { UserRole } from '@prisma/client';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class SendNotificationDto {
  @IsArray({ message: 'Danh sách vai trò nhận không hợp lệ.' })
  @ArrayMinSize(1, { message: 'Vui lòng chọn ít nhất 1 vai trò nhận thông báo.' })
  @IsEnum(UserRole, { each: true, message: 'Vai trò không hợp lệ.' })
  targetRoles!: UserRole[];

  @IsString()
  @MinLength(2, { message: 'Tiêu đề tối thiểu 2 ký tự.' })
  @MaxLength(160, { message: 'Tiêu đề tối đa 160 ký tự.' })
  title!: string;

  @IsString()
  @MinLength(2, { message: 'Nội dung tối thiểu 2 ký tự.' })
  @MaxLength(1500, { message: 'Nội dung tối đa 1500 ký tự.' })
  message!: string;
}

