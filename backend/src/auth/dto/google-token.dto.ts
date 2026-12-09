import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class GoogleTokenDto {
  @ApiProperty({ description: 'Google OAuth access token từ Google Identity Services' })
  @IsString()
  @IsNotEmpty({ message: 'Thiếu Google access token.' })
  accessToken: string;
}

