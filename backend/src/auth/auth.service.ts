import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { AuthUser, UserRole } from '@scms/shared';
import * as bcrypt from 'bcrypt';
import { randomUUID, createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleProfilePayload } from './strategies/google.strategy';

export interface SessionMeta {
  ipAddress?: string;
  userAgent?: string;
}

export interface AuthTokensResult {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  sessionId: string;
}

interface RefreshTokenPayload {
  sub: string;
  jti: string;
  sid: string;
  type: 'refresh';
}

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async loginWithPassword(
    email: string,
    password: string,
    meta: SessionMeta,
  ): Promise<AuthTokensResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Tài khoản hoặc mật khẩu không chính xác.');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Tài khoản hoặc mật khẩu không chính xác.');
    }

    return this.createSessionAndTokens(user, meta);
  }

  async loginWithGoogleToken(
    googleAccessToken: string,
    meta: SessionMeta,
  ): Promise<AuthTokensResult> {
    if (!googleAccessToken) {
      throw new UnauthorizedException('Thiếu Google access token.');
    }

    const tokenInfoRes = (await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(googleAccessToken)}`,
    )) as unknown as { ok: boolean; json: () => Promise<unknown> };
    if (!tokenInfoRes.ok) {
      throw new UnauthorizedException('Token Google không hợp lệ hoặc đã hết hạn.');
    }

    const tokenInfo = (await tokenInfoRes.json()) as {
      aud?: string;
      azp?: string;
      email?: string;
      sub?: string;
    };

    const expectedClientId = this.config.get<string>('GOOGLE_CLIENT_ID');
    const tokenAudience = tokenInfo.aud || tokenInfo.azp;
    if (expectedClientId && tokenAudience && tokenAudience !== expectedClientId) {
      throw new UnauthorizedException('Token Google không thuộc ứng dụng này.');
    }

    const userInfoRes = (await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${googleAccessToken}` },
    })) as unknown as { ok: boolean; json: () => Promise<unknown> };
    if (!userInfoRes.ok) {
      throw new UnauthorizedException('Không thể lấy thông tin tài khoản từ Google.');
    }

    const profile = (await userInfoRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email) {
      throw new UnauthorizedException('Tài khoản Google không cung cấp đủ thông tin email.');
    }

    return this.loginWithGoogle(
      {
        googleId: profile.sub,
        email: profile.email,
        fullName: profile.name || profile.email.split('@')[0],
        avatarUrl: profile.picture || null,
      },
      meta,
    );
  }

  async loginWithGoogle(
    profile: GoogleProfilePayload,
    meta: SessionMeta,
  ): Promise<AuthTokensResult> {
    const normalizedEmail = profile.email.trim().toLowerCase();

    let user = await this.prisma.user.findFirst({
      where: {
        OR: [{ googleId: profile.googleId }, { email: normalizedEmail }],
      },
    });

    if (!user) {
      const userCount = await this.prisma.user.count();
      const assignedRole = userCount === 0 ? UserRole.SUPER_ADMIN : UserRole.CLUB_TEACHER;

      user = await this.prisma.user.create({
        data: {
          email: normalizedEmail,
          googleId: profile.googleId,
          fullName: profile.fullName,
          avatarUrl: profile.avatarUrl,
          role: assignedRole,
          isActive: true,
        },
      });
    } else {
      if (!user.isActive) {
        throw new UnauthorizedException('Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.');
      }

      if (!user.googleId || (profile.avatarUrl && user.avatarUrl !== profile.avatarUrl)) {
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: {
            googleId: user.googleId || profile.googleId,
            avatarUrl: profile.avatarUrl || user.avatarUrl,
          },
        });
      }
    }

    return this.createSessionAndTokens(user, meta);
  }

  async refreshTokens(refreshToken: string, meta: SessionMeta): Promise<AuthTokensResult> {
    if (!refreshToken) {
      throw new UnauthorizedException('Thiếu refresh token.');
    }

    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(refreshToken, {
        secret: this.config.get<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Refresh token không hợp lệ hoặc đã hết hạn.');
    }

    if (payload.type !== 'refresh' || !payload.jti || !payload.sid) {
      throw new UnauthorizedException('Refresh token sai định dạng.');
    }

    const session = await this.prisma.userSession.findUnique({
      where: { id: payload.sid },
      include: { user: true },
    });

    if (!session || !session.user || !session.user.isActive) {
      throw new UnauthorizedException('Phiên đăng nhập không tồn tại.');
    }

    // Replay attack detection: revoked session or mismatched jti revokes ALL user sessions
    if (session.revokedAt !== null || session.refreshJti !== payload.jti) {
      await this.prisma.userSession.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException(
        'Phát hiện bất thường phiên đăng nhập. Toàn bộ phiên đã bị thu hồi để bảo vệ tài khoản.',
      );
    }

    if (session.expiresAt <= new Date()) {
      await this.prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Phiên đăng nhập đã hết hạn.');
    }

    const isTokenMatched = await bcrypt.compare(refreshToken, session.refreshTokenHash);
    if (!isTokenMatched) {
      await this.prisma.userSession.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token không khớp.');
    }

    // Rotate both accessJti and refreshJti
    const newAccessJti = randomUUID();
    const newRefreshJti = randomUUID();

    const accessToken = await this.signAccessToken(
      session.user.id,
      session.user.email,
      session.user.role as UserRole,
      newAccessJti,
      session.id,
    );
    const newRefreshToken = await this.signRefreshToken(
      session.user.id,
      newRefreshJti,
      session.id,
    );
    const newRefreshHash = await bcrypt.hash(newRefreshToken, 10);

    await this.prisma.userSession.update({
      where: { id: session.id },
      data: {
        accessJti: newAccessJti,
        refreshJti: newRefreshJti,
        refreshTokenHash: newRefreshHash,
        ipAddress: meta.ipAddress || session.ipAddress,
        userAgent: meta.userAgent || session.userAgent,
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });

    return {
      user: this.toAuthUser(session.user),
      accessToken,
      refreshToken: newRefreshToken,
      sessionId: session.id,
    };
  }

  async logout(sessionId?: string): Promise<void> {
    if (!sessionId) return;
    await this.prisma.userSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async logoutByTokens(accessToken?: string, refreshToken?: string): Promise<void> {
    const tryDecodeSid = async (token: string | undefined, secretKey: string) => {
      if (!token) return null;
      try {
        const payload = await this.jwtService.verifyAsync<{ sid?: string }>(token, {
          secret: this.config.get<string>(secretKey),
          ignoreExpiration: true,
        });
        return payload?.sid || null;
      } catch {
        return null;
      }
    };

    const sid =
      (await tryDecodeSid(accessToken, 'JWT_ACCESS_SECRET')) ||
      (await tryDecodeSid(refreshToken, 'JWT_REFRESH_SECRET'));

    if (sid) {
      await this.logout(sid);
    }
  }

  async getMe(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Tài khoản không tồn tại hoặc đã bị khóa.');
    }

    return this.toAuthUser(user);
  }

  async updateMe(
    userId: string,
    data: { fullName?: string; homeroomClass?: string },
  ): Promise<AuthUser> {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(data.fullName !== undefined ? { fullName: data.fullName.trim() } : {}),
        ...(data.homeroomClass !== undefined
          ? { homeroomClass: data.homeroomClass.trim() || null }
          : {}),
      },
    });

    return this.toAuthUser(updated);
  }

  async uploadAvatar(
    userId: string,
    file: { buffer: Buffer; mimetype: string; originalname: string },
  ): Promise<AuthUser> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Vui lòng chọn tệp ảnh hợp lệ.');
    }
    if (!/^image\/(jpeg|png|webp|gif)$/i.test(file.mimetype)) {
      throw new BadRequestException(
        'Chỉ hỗ trợ định dạng ảnh JPG, PNG, WEBP hoặc GIF.',
      );
    }

    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.config.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = this.config.get<string>('CLOUDINARY_API_SECRET');
    const baseFolder =
      this.config.get<string>('CLOUDINARY_UPLOAD_FOLDER') || 'scms';

    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'Cloudinary chưa được cấu hình trên máy chủ.',
      );
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `${baseFolder}/avatars`;
    const signatureRaw = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash('sha1').update(signatureRaw).digest('hex');

    const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
    const formData = new FormData();
    formData.append('file', dataUri);
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('folder', folder);
    formData.append('signature', signature);

    const uploadRes = (await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      {
        method: 'POST',
        body: formData,
      },
    )) as unknown as {
      ok: boolean;
      json: () => Promise<unknown>;
    };

    const uploadPayload = (await uploadRes.json().catch(() => ({}))) as {
      secure_url?: string;
      error?: { message?: string };
    };

    if (!uploadRes.ok || !uploadPayload.secure_url) {
      throw new BadRequestException(
        uploadPayload.error?.message || 'Tải ảnh lên Cloudinary thất bại.',
      );
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: uploadPayload.secure_url },
    });

    return this.toAuthUser(updated);
  }

  async changePassword(
    userId: string,
    currentPassword: string | undefined,
    newPassword: string,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Tài khoản không tồn tại.');
    }

    if (user.passwordHash) {
      if (!currentPassword) {
        throw new BadRequestException('Vui lòng nhập mật khẩu hiện tại.');
      }
      const matched = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!matched) {
        throw new BadRequestException('Mật khẩu hiện tại không chính xác.');
      }
    }

    const nextHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: nextHash,
        mustChangePassword: false,
      },
    });

    return { message: 'Đổi mật khẩu thành công.' };
  }

  private async createSessionAndTokens(
    user: {
      id: string;
      email: string;
      fullName: string;
      avatarUrl: string | null;
      role: string;
      isActive: boolean;
    },
    meta: SessionMeta,
  ): Promise<AuthTokensResult> {
    const sessionId = randomUUID();
    const accessJti = randomUUID();
    const refreshJti = randomUUID();

    const accessToken = await this.signAccessToken(
      user.id,
      user.email,
      user.role as UserRole,
      accessJti,
      sessionId,
    );
    const refreshToken = await this.signRefreshToken(user.id, refreshJti, sessionId);
    const refreshTokenHash = await bcrypt.hash(refreshToken, 10);

    await this.prisma.userSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        accessJti,
        refreshJti,
        refreshTokenHash,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });

    return {
      user: this.toAuthUser(user),
      accessToken,
      refreshToken,
      sessionId,
    };
  }

  private signAccessToken(
    userId: string,
    email: string,
    role: UserRole,
    jti: string,
    sessionId: string,
  ): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: userId,
        email,
        role,
        jti,
        sid: sessionId,
        type: 'access',
      },
      {
        secret: this.config.get<string>('JWT_ACCESS_SECRET'),
        expiresIn: (this.config.get<string>('JWT_ACCESS_EXPIRES_IN') ||
          '15m') as JwtSignOptions['expiresIn'],
      },
    );
  }

  private signRefreshToken(userId: string, jti: string, sessionId: string): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: userId,
        jti,
        sid: sessionId,
        type: 'refresh',
      },
      {
        secret: this.config.get<string>('JWT_REFRESH_SECRET'),
        expiresIn: (this.config.get<string>('JWT_REFRESH_EXPIRES_IN') ||
          '7d') as JwtSignOptions['expiresIn'],
      },
    );
  }

  private toAuthUser(user: {
    id: string;
    email: string;
    fullName: string;
    avatarUrl: string | null;
    role: string;
    isActive: boolean;
  }): AuthUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      role: user.role as UserRole,
      isActive: user.isActive,
    };
  }
}
