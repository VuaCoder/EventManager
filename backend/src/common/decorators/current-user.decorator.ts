import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { UserRole } from '@scms/shared';

export interface RequestUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  sessionId: string;
  jti: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);

