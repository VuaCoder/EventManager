import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { InAppNotificationItem } from '@scms/shared';
import { Server, Socket } from 'socket.io';
import { AccessTokenPayload } from '../common/guards/jwt-auth.guard';

@WebSocketGateway({
  namespace: '/notifications',
  cors: {
    origin: true,
    credentials: true,
  },
})
export class NotificationsGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(NotificationsGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  private extractCookieToken(cookieHeader?: string): string | null {
    if (!cookieHeader) return null;
    const parts = cookieHeader.split(';');
    for (const part of parts) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const name = part.slice(0, idx).trim();
      if (name === 'access_token') {
        return decodeURIComponent(part.slice(idx + 1).trim());
      }
    }
    return null;
  }

  async handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ||
        this.extractCookieToken(client.handshake.headers.cookie);

      if (!token) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(
        token,
        {
          secret: this.config.get<string>('JWT_ACCESS_SECRET'),
        },
      );

      if (!payload?.sub) {
        client.disconnect(true);
        return;
      }

      await client.join(`user:${payload.sub}`);
    } catch {
      this.logger.debug('Socket connection rejected: invalid token');
      client.disconnect(true);
    }
  }

  emitToUser(userId: string, item: InAppNotificationItem) {
    if (!this.server) return;
    this.server.to(`user:${userId}`).emit('notification:new', item);
  }
}

