import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface CurrentUserPayload {
  id: string;
  email: string;
  fullName: string | null;
  isSuperAdmin: boolean;
  isVerified: boolean;
  /** Account that authenticated (owns refresh token). */
  sessionOwnerId: string;
  /** Session owner is a super admin (platform routes, impersonation). */
  canManagePlatform: boolean;
}

export const CurrentUser = createParamDecorator(
  (data: keyof CurrentUserPayload | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as CurrentUserPayload;

    if (data) {
      return user?.[data];
    }

    return user;
  },
);
