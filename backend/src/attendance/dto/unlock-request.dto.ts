import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class UnlockRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập lý do cần mở khóa điểm danh.' })
  @MinLength(5, { message: 'Lý do phải có ít nhất 5 ký tự.' })
  @MaxLength(500)
  reason!: string;
}

