import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthService, AuthTokensResult } from './auth.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { GoogleTokenDto } from './dto/google-token.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { GoogleProfilePayload } from './strategies/google.strategy';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng nhập bằng tài khoản và mật khẩu (bcrypt + JWT jti)' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.loginWithPassword(dto.email, dto.password, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    this.setAuthCookies(res, result);
    return {
      user: result.user,
      message: 'Đăng nhập thành công.',
    };
  }

  @Post('google/token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xác thực Google Token từ Frontend Identity Services và cấp JWT jti' })
  async loginGoogleToken(
    @Body() dto: GoogleTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.loginWithGoogleToken(dto.accessToken, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    this.setAuthCookies(res, result);
    return {
      user: result.user,
      message: 'Đăng nhập Google thành công.',
    };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Làm mới Access Token và xoay vòng jti' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshToken = req.cookies?.refresh_token as string | undefined;
    const result = await this.authService.refreshTokens(refreshToken || '', {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    this.setAuthCookies(res, result);
    return {
      user: result.user,
      message: 'Làm mới phiên đăng nhập thành công.',
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng xuất và thu hồi phiên hiện tại' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const accessToken = req.cookies?.access_token as string | undefined;
    const refreshToken = req.cookies?.refresh_token as string | undefined;
    await this.authService.logoutByTokens(accessToken, refreshToken);
    this.clearAuthCookies(res);
    return { message: 'Đăng xuất thành công.' };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Lấy thông tin tài khoản hiện tại' })
  async me(@CurrentUser() user: RequestUser) {
    const profile = await this.authService.getMe(user.id);
    return { user: profile };
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Cập nhật thông tin cá nhân của tài khoản hiện tại' })
  async updateMe(@CurrentUser() user: RequestUser, @Body() dto: UpdateProfileDto) {
    const profile = await this.authService.updateMe(user.id, dto);
    return {
      user: profile,
      message: 'Cập nhật thông tin thành công.',
    };
  }

  @Post('me/avatar')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  @ApiOperation({ summary: 'Tải ảnh đại diện lên Cloudinary' })
  async uploadAvatar(
    @CurrentUser() user: RequestUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn tệp ảnh.');
    }
    const profile = await this.authService.uploadAvatar(user.id, file);
    return {
      user: profile,
      message: 'Cập nhật ảnh đại diện thành công.',
    };
  }

  @Patch('me/password')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Đổi mật khẩu tài khoản hiện tại' })
  async changePassword(
    @CurrentUser() user: RequestUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(
      user.id,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  @Get('google/config')
  @ApiOperation({ summary: 'Lấy Google OAuth Client ID công khai cho frontend' })
  googleConfig() {
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID') || null;
    return { clientId };
  }

  @Get('google')
  @UseGuards(AuthGuard('google'))
  @ApiOperation({ summary: 'Chuyển hướng sang Google OAuth 2.0' })
  googleAuth() {
    if (!this.config.get<string>('GOOGLE_CLIENT_ID')) {
      throw new ServiceUnavailableException('Google OAuth 2.0 chưa được cấu hình.');
    }
  }

  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  @ApiOperation({ summary: 'Nhận callback Google OAuth 2.0 và cấp HttpOnly Cookies' })
  async googleCallback(@Req() req: Request, @Res() res: Response) {
    const primaryWebUrl = (this.config.get<string>('WEB_URL') || 'http://localhost:3000')
      .split(',')[0]
      .trim();

    try {
      const profile = req.user as GoogleProfilePayload;
      const result = await this.authService.loginWithGoogle(profile, {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      this.setAuthCookies(res, result);
      return res.redirect(`${primaryWebUrl}?auth=success`);
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : 'Đăng nhập Google không thành công.';
      return res.redirect(`${primaryWebUrl}?auth=error&message=${encodeURIComponent(reason)}`);
    }
  }

  private setAuthCookies(res: Response, result: AuthTokensResult) {
    const isProd = this.config.get<string>('NODE_ENV') === 'production';
    const sameSite: 'none' | 'lax' = isProd ? 'none' : 'lax';

    res.cookie('access_token', result.accessToken, {
      httpOnly: true,
      sameSite,
      secure: isProd,
      maxAge: 15 * 60 * 1000,
      path: '/',
    });

    res.cookie('refresh_token', result.refreshToken, {
      httpOnly: true,
      sameSite,
      secure: isProd,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/api/auth',
    });
  }

  private clearAuthCookies(res: Response) {
    const isProd = this.config.get<string>('NODE_ENV') === 'production';
    const sameSite: 'none' | 'lax' = isProd ? 'none' : 'lax';

    res.clearCookie('access_token', {
      httpOnly: true,
      sameSite,
      secure: isProd,
      path: '/',
    });
    res.clearCookie('refresh_token', {
      httpOnly: true,
      sameSite,
      secure: isProd,
      path: '/api/auth',
    });
  }
}

