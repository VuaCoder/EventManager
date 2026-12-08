import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { HealthStatus } from '@scms/shared';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Kiểm tra trạng thái kết nối API, Neon DB và các dịch vụ tích hợp' })
  @ApiOkResponse({ description: 'Trạng thái hệ thống hiện tại' })
  async check(): Promise<HealthStatus> {
    let database: 'connected' | 'disconnected' = 'disconnected';
    if (this.config.get<string>('DATABASE_URL')) {
      try {
        await this.prisma.$queryRaw`SELECT 1`;
        database = 'connected';
      } catch {
        database = 'disconnected';
      }
    }

    const redis = this.config.get<string>('REDIS_URL') ? 'configured' : 'unconfigured';
    const mailProvider = this.config.get<string>('BREVO_API_KEY') ? 'brevo' : 'unconfigured';
    const geminiAi = this.config.get<string>('GEMINI_API_KEY') ? 'configured' : 'unconfigured';

    return {
      status: database === 'connected' ? 'ok' : 'degraded',
      service: 'scms-api',
      timestamp: new Date().toISOString(),
      database,
      redis,
      mailProvider,
      geminiAi,
    };
  }
}

