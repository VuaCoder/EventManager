import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Nguyễn Văn A' })
  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'Họ tên phải có ít nhất 2 ký tự.' })
  @MaxLength(80, { message: 'Họ tên không được vượt quá 80 ký tự.' })
  fullName?: string;

  @ApiPropertyOptional({ example: '6A1' })
  @IsOptional()
  @IsString()
  @MaxLength(20, { message: 'Tên lớp không được vượt quá 20 ký tự.' })
  homeroomClass?: string;
}

