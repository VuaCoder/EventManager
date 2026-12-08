import { Injectable, OnModuleDestroy, OnModuleInit, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    if (!process.env.DATABASE_URL) {
      this.logger.warn('DATABASE_URL is not configured. Skipping eager Prisma connection.');
      return;
    }

    try {
      await this.$connect();
      this.logger.log('Connected to Neon PostgreSQL via Prisma.');
    } catch (error) {
      this.logger.error('Failed to connect to PostgreSQL on startup.', error);
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

