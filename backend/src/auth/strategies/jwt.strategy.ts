import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma';

/** `sub` = effective user (data scope). `sid` = session owner (refresh row `userId`). */
export interface JwtPayload {
  sub: string;
  sid?: string;
  email: string;
  isSuperAdmin: boolean;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload) {
    const sessionOwnerId = payload.sid ?? payload.sub;

    const sessionOwner = await this.prisma.user.findUnique({
      where: { id: sessionOwnerId },
      select: {
        id: true,
        email: true,
        fullName: true,
        isSuperAdmin: true,
        isVerified: true,
        deletedAt: true,
      },
    });

    if (!sessionOwner || sessionOwner.deletedAt) {
      throw new UnauthorizedException('Session owner not found or deactivated');
    }

    const effective = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        isSuperAdmin: true,
        isVerified: true,
        deletedAt: true,
      },
    });

    if (!effective || effective.deletedAt) {
      throw new UnauthorizedException('User not found or deleted');
    }

    if (payload.sub !== sessionOwnerId) {
      if (!sessionOwner.isSuperAdmin) {
        throw new UnauthorizedException('Invalid impersonation session');
      }
    }

    const canManagePlatform = Boolean(sessionOwner.isSuperAdmin);

    return {
      id: effective.id,
      email: effective.email,
      fullName: effective.fullName,
      isSuperAdmin: effective.isSuperAdmin,
      isVerified: effective.isVerified,
      sessionOwnerId: sessionOwner.id,
      canManagePlatform,
    };
  }
}
