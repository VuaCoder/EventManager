jest.mock('@nestjs/jwt', () => ({
  JwtService: jest.fn(),
}));

import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@scms/shared';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const createMockService = () => {
    const prismaMock = {
      user: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      userSession: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    } as unknown as PrismaService;

    const jwtMock = {
      signAsync: jest.fn().mockResolvedValue('signed-jwt-token'),
      verifyAsync: jest.fn(),
    } as unknown as JwtService;

    const envMap: Record<string, string> = {
      JWT_ACCESS_SECRET: 'test-access-secret',
      JWT_REFRESH_SECRET: 'test-refresh-secret',
      JWT_ACCESS_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '7d',
    };
    const configMock = {
      get: jest.fn((key: string) => envMap[key]),
    } as unknown as ConfigService;

    const service = new AuthService(prismaMock, jwtMock, configMock);
    return { service, prismaMock, jwtMock };
  };

  it('logs in with valid bcrypt password and creates UserSession with jti', async () => {
    const { service, prismaMock } = createMockService();
    const sampleCredential = randomBytes(16).toString('hex');
    const passwordHash = await bcrypt.hash(sampleCredential, 10);

    (prismaMock.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'user-1',
      email: 'admin@example.com',
      fullName: 'Nguyễn Quản Trị',
      avatarUrl: null,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
      passwordHash,
    });

    const result = await service.loginWithPassword('admin@example.com', sampleCredential, {
      ipAddress: '127.0.0.1',
    });

    expect(result.user.email).toBe('admin@example.com');
    expect(result.user.role).toBe(UserRole.SUPER_ADMIN);
    expect(prismaMock.userSession.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-1',
          accessJti: expect.any(String),
          refreshJti: expect.any(String),
        }),
      }),
    );
  });

  it('rejects invalid password', async () => {
    const { service, prismaMock } = createMockService();
    const sampleCredential = randomBytes(16).toString('hex');
    const passwordHash = await bcrypt.hash(sampleCredential, 10);

    (prismaMock.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'user-1',
      email: 'admin@example.com',
      fullName: 'Nguyễn Quản Trị',
      avatarUrl: null,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
      passwordHash,
    });

    const invalidCredential = randomBytes(16).toString('hex');
    await expect(
      service.loginWithPassword('admin@example.com', invalidCredential, {}),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('bootstraps first Google user as SUPER_ADMIN when users table is empty', async () => {
    const { service, prismaMock } = createMockService();

    (prismaMock.user.findFirst as jest.Mock).mockResolvedValue(null);
    (prismaMock.user.count as jest.Mock).mockResolvedValue(0);
    (prismaMock.user.create as jest.Mock).mockResolvedValue({
      id: 'first-user',
      email: 'first@example.com',
      fullName: 'First Admin',
      avatarUrl: null,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
    });

    const result = await service.loginWithGoogle(
      {
        googleId: 'google-123',
        email: 'first@example.com',
        fullName: 'First Admin',
        avatarUrl: null,
      },
      {},
    );

    expect(result.user.role).toBe(UserRole.SUPER_ADMIN);
    expect(prismaMock.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          role: UserRole.SUPER_ADMIN,
        }),
      }),
    );
  });

  it('revokes ALL user sessions when refresh token jti replay is detected', async () => {
    const { service, prismaMock, jwtMock } = createMockService();

    (jwtMock.verifyAsync as jest.Mock).mockResolvedValue({
      sub: 'user-1',
      jti: 'old-replayed-jti',
      sid: 'session-1',
      type: 'refresh',
    });

    (prismaMock.userSession.findUnique as jest.Mock).mockResolvedValue({
      id: 'session-1',
      userId: 'user-1',
      accessJti: 'current-access-jti',
      refreshJti: 'current-refresh-jti',
      refreshTokenHash: 'hashed',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      user: {
        id: 'user-1',
        email: 'admin@example.com',
        fullName: 'Nguyễn Quản Trị',
        avatarUrl: null,
        role: UserRole.SUPER_ADMIN,
        isActive: true,
      },
    });

    await expect(service.refreshTokens('replayed-token', {})).rejects.toThrow(
      UnauthorizedException,
    );

    expect(prismaMock.userSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });
});
