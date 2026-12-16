import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { HomeroomController } from './homeroom.controller';
import { HomeroomService } from './homeroom.service';

@Module({
  imports: [NotificationsModule],
  controllers: [HomeroomController],
  providers: [HomeroomService],
})
export class HomeroomModule {}

