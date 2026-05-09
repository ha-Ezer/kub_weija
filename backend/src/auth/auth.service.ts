import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma';
import { InvitesService } from '../invites/invites.service';
import { AuditService } from '../audit';
import { RegisterDto, LoginDto, ChangePasswordDto, RegisterTenantDto } from './dto';
import { JwtPayload } from './strategies/jwt.strategy';
import { Role, AuditAction } from '@prisma/client';

const SALT_ROUNDS = 12;

export interface GoogleUserPayload {
  googleId: string;
  email: string | undefined;
  fullName: string | undefined;
  avatarUrl?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private invitesService: InvitesService,
    private auditService: AuditService,
  ) {}

  async registerWithInvite(dto: RegisterDto, inviteToken: string) {
    const invite = await this.invitesService.findByToken(inviteToken);
    if (invite.email.toLowerCase() !== dto.email.toLowerCase()) {
      throw new BadRequestException('Email does not match invitation');
    }
    const result = await this.register(dto);
    await this.invitesService.accept(inviteToken, result.user.id);
    return result;
  }

  async registerTenant(dto: RegisterTenantDto) {
    const invite = await this.invitesService.findByToken(dto.inviteToken);
    if (invite.role !== Role.TENANT || !invite.roomId) {
      throw new BadRequestException('Invalid tenant invitation');
    }
    const { inviteToken, ...register } = dto;
    return this.registerWithInvite(register, inviteToken);
  }

  async register(dto: RegisterDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        passwordHash,
        fullName: dto.fullName,
        phone: dto.phone,
        isVerified: false,
      },
    });

    const tokens = await this.generateTokens(user.id, user.email, user.isSuperAdmin);

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        isVerified: user.isVerified,
        isSuperAdmin: user.isSuperAdmin,
      },
      ...tokens,
    };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user || !user.passwordHash) {
      void this.auditService
        .logAuth(AuditAction.FAILED_LOGIN, undefined, dto.email.toLowerCase())
        .catch(() => {});
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.deletedAt) {
      void this.auditService
        .logAuth(AuditAction.FAILED_LOGIN, user.id, user.email)
        .catch(() => {});
      throw new UnauthorizedException('Account has been deactivated');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);

    if (!isPasswordValid) {
      void this.auditService
        .logAuth(AuditAction.FAILED_LOGIN, user.id, user.email)
        .catch(() => {});
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.generateTokens(user.id, user.email, user.isSuperAdmin);

    void this.auditService
      .logAuth(AuditAction.LOGIN, user.id, user.email)
      .catch(() => {});

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        isVerified: user.isVerified,
        isSuperAdmin: user.isSuperAdmin,
      },
      ...tokens,
    };
  }

  async refreshToken(refreshToken: string) {
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true },
    });

    if (!storedToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (storedToken.expiresAt < new Date()) {
      await this.prisma.refreshToken.delete({ where: { id: storedToken.id } });
      throw new UnauthorizedException('Refresh token expired');
    }

    if (storedToken.user.deletedAt) {
      throw new UnauthorizedException('Account has been deactivated');
    }

    await this.prisma.refreshToken.delete({ where: { id: storedToken.id } });

    const tokens = await this.generateTokens(
      storedToken.user.id,
      storedToken.user.email,
      storedToken.user.isSuperAdmin,
    );

    return {
      user: {
        id: storedToken.user.id,
        email: storedToken.user.email,
        fullName: storedToken.user.fullName,
        isVerified: storedToken.user.isVerified,
        isSuperAdmin: storedToken.user.isSuperAdmin,
      },
      ...tokens,
    };
  }

  async logout(refreshToken: string) {
    await this.prisma.refreshToken.deleteMany({
      where: { token: refreshToken },
    });

    return { message: 'Logged out successfully' };
  }

  async logoutAll(userId: string) {
    await this.prisma.refreshToken.deleteMany({
      where: { userId },
    });

    return { message: 'Logged out from all devices' };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.passwordHash) {
      throw new BadRequestException('Cannot change password for this account');
    }

    const isCurrentPasswordValid = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );

    if (!isCurrentPasswordValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const newPasswordHash = await bcrypt.hash(dto.newPassword, SALT_ROUNDS);

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newPasswordHash },
    });

    await this.prisma.refreshToken.deleteMany({
      where: { userId },
    });

    void this.auditService
      .logAuth(AuditAction.PASSWORD_CHANGE, userId, user.email)
      .catch(() => {});

    return { message: 'Password changed successfully' };
  }

  async googleLogin(googleUser: GoogleUserPayload) {
    if (!googleUser.email) {
      throw new BadRequestException('Google account must have an email');
    }

    let user = await this.prisma.user.findUnique({
      where: { googleId: googleUser.googleId },
    });

    if (!user) {
      user = await this.prisma.user.findUnique({
        where: { email: googleUser.email.toLowerCase() },
      });

      if (user) {
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: {
            googleId: googleUser.googleId,
            avatarUrl: user.avatarUrl || googleUser.avatarUrl,
            fullName: user.fullName || googleUser.fullName,
            isVerified: true,
          },
        });
      } else {
        user = await this.prisma.user.create({
          data: {
            email: googleUser.email.toLowerCase(),
            googleId: googleUser.googleId,
            fullName: googleUser.fullName,
            avatarUrl: googleUser.avatarUrl,
            isVerified: true,
          },
        });
      }
    }

    if (user.deletedAt) {
      void this.auditService
        .logAuth(AuditAction.FAILED_LOGIN, user.id, user.email)
        .catch(() => {});
      throw new UnauthorizedException('Account has been deactivated');
    }

    const tokens = await this.generateTokens(user.id, user.email, user.isSuperAdmin);

    void this.auditService
      .logAuth(AuditAction.LOGIN, user.id, user.email, { provider: 'google' })
      .catch(() => {});

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        isVerified: user.isVerified,
        isSuperAdmin: user.isSuperAdmin,
      },
      ...tokens,
    };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        avatarUrl: true,
        isVerified: true,
        isSuperAdmin: true,
        createdAt: true,
        memberships: {
          select: {
            role: true,
            organization: {
              select: {
                id: true,
                name: true,
                slug: true,
                currency: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return user;
  }

  private async generateTokens(userId: string, email: string, isSuperAdmin: boolean) {
    const payload: JwtPayload = {
      sub: userId,
      email,
      isSuperAdmin,
    };

    const accessToken = this.jwtService.sign(payload, {
      secret: this.configService.get<string>('JWT_SECRET'),
      expiresIn: this.configService.get<string>('JWT_EXPIRY', '15m'),
    });

    const refreshToken = randomBytes(64).toString('hex');
    const refreshExpiry = this.configService.get<string>('JWT_REFRESH_EXPIRY', '7d');
    const expiresAt = new Date();

    const match = refreshExpiry.match(/^(\d+)([dhms])$/);
    if (match) {
      const value = parseInt(match[1], 10);
      const unit = match[2];
      switch (unit) {
        case 'd':
          expiresAt.setDate(expiresAt.getDate() + value);
          break;
        case 'h':
          expiresAt.setHours(expiresAt.getHours() + value);
          break;
        case 'm':
          expiresAt.setMinutes(expiresAt.getMinutes() + value);
          break;
        case 's':
          expiresAt.setSeconds(expiresAt.getSeconds() + value);
          break;
      }
    } else {
      expiresAt.setDate(expiresAt.getDate() + 7);
    }

    await this.prisma.refreshToken.create({
      data: {
        userId,
        token: refreshToken,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: this.configService.get<string>('JWT_EXPIRY', '15m'),
    };
  }
}
