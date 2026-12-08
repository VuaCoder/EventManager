import { ConfigService } from '@nestjs/config';
import { HealthController } from './health.controller';
import { PrismaService } from '../prisma/prisma.service';

describe('HealthController', () => {
  it('returns ok when database is connected and reports integration statuses', async () => {
    const prismaMock = {
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    } as unknown as PrismaService;

    const envMap: Record<string, string> = {
      DATABASE_URL: 'postgresql://user:pass@ep-demo.neon.tech/neondb',
      REDIS_URL: 'rediss://default:pass@demo.upstash.io:6379',
      GEMINI_API_KEY: 'test-gemini-key',
    };
    const configMock = {
      get: jest.fn((key: string) => envMap[key]),
    } as unknown as ConfigService;

    const controller = new HealthController(prismaMock, configMock);
    const result = await controller.check();

    expect(result.status).toBe('ok');
    expect(result.database).toBe('connected');
    expect(result.redis).toBe('configured');
    expect(result.mailProvider).toBe('unconfigured');
    expect(result.geminiAi).toBe('configured');
  });

  it('returns degraded when database is not configured', async () => {
    const prismaMock = {
      $queryRaw: jest.fn(),
    } as unknown as PrismaService;

    const configMock = {
      get: jest.fn(() => undefined),
    } as unknown as ConfigService;

    const controller = new HealthController(prismaMock, configMock);
    const result = await controller.check();

    expect(result.status).toBe('degraded');
    expect(result.database).toBe('disconnected');
    expect(result.mailProvider).toBe('unconfigured');
  });
});

