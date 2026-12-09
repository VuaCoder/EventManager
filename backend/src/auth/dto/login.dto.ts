import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin@fpt.edu.vn' })
  @IsEmail({}, { message: 'Email tài khoản không hợp lệ.' })
  @IsNotEmpty({ message: 'Vui lòng nhập tài khoản.' })
  email: string;

  @ApiProperty({ example: 'FptHue@2026' })
  @IsString()
  @MinLength(6, { message: 'Mật khẩu phải có ít nhất 6 ký tự.' })
  @IsNotEmpty({ message: 'Vui lòng nhập mật khẩu.' })
  password: string;
}

