import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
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
    const fullName = dto.fullName?.trim();
    const phone = dto.phone?.trim();
    if (!fullName) {
      throw new BadRequestException('Full name is required');
    }
    if (!phone) {
      throw new BadRequestException('Phone number is required');
    }
    const result = await this.register({
      email: dto.email,
      password: dto.password,
      fullName,
      phone,
    });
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

    const intent = dto.intent === 'owner' ? 'owner' : 'seeker';
    const preferences = {
      intent,
      onboarding: {
        seekerWelcomeSeen: false,
        ownerWizardCompleted: false,
        ownerWizardStep: 0,
      },
    };

    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        passwordHash,
        fullName: dto.fullName,
        phone: dto.phone,
        isVerified: false,
        preferences,
      },
    });

    return this.issueAuthSession(user.id, user.id);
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

    void this.auditService
      .logAuth(AuditAction.LOGIN, user.id, user.email)
      .catch(() => {});

    return this.issueAuthSession(user.id, user.id);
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

    const sessionOwnerId = storedToken.userId;
    const effectiveUserId = storedToken.actingAsUserId ?? storedToken.userId;

    const effective = await this.prisma.user.findUnique({
      where: { id: effectiveUserId },
    });
    if (!effective || effective.deletedAt) {
      throw new UnauthorizedException('User not found or deactivated');
    }

    return this.issueAuthSession(sessionOwnerId, effectiveUserId);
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

  async changePassword(sessionOwnerId: string, effectiveUserId: string, dto: ChangePasswordDto) {
    if (sessionOwnerId !== effectiveUserId) {
      throw new BadRequestException('Exit impersonation before changing password');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: sessionOwnerId },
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
      where: { id: sessionOwnerId },
      data: { passwordHash: newPasswordHash },
    });

    await this.prisma.refreshToken.deleteMany({
      where: { userId: sessionOwnerId },
    });

    void this.auditService
      .logAuth(AuditAction.PASSWORD_CHANGE, sessionOwnerId, user.email)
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
            preferences: {
              intent: 'seeker',
              onboarding: {
                seekerWelcomeSeen: false,
                ownerWizardCompleted: false,
                ownerWizardStep: 0,
              },
            },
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

    void this.auditService
      .logAuth(AuditAction.LOGIN, user.id, user.email, { provider: 'google' })
      .catch(() => {});

    return this.issueAuthSession(user.id, user.id);
  }

  async getMe(effectiveUserId: string, sessionOwnerId: string) {
    return this.composeMeResponse(effectiveUserId, sessionOwnerId);
  }

  async startImpersonation(sessionOwnerId: string, targetUserId: string, refreshToken: string) {
    const owner = await this.prisma.user.findUnique({
      where: { id: sessionOwnerId },
      select: { isSuperAdmin: true, email: true, deletedAt: true },
    });
    if (!owner || owner.deletedAt || !owner.isSuperAdmin) {
      throw new ForbiddenException('Platform access required');
    }

    const stored = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
    });
    if (!stored || stored.userId !== sessionOwnerId) {
      throw new UnauthorizedException('Invalid refresh token for this session');
    }
    if (stored.actingAsUserId) {
      throw new BadRequestException('Stop impersonation before starting another session');
    }

    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target || target.deletedAt) {
      throw new BadRequestException('Target user not found');
    }
    if (target.isSuperAdmin) {
      throw new BadRequestException('Cannot impersonate another super admin');
    }
    if (targetUserId === sessionOwnerId) {
      throw new BadRequestException('Already signed in as this user');
    }

    await this.prisma.refreshToken.delete({ where: { id: stored.id } });

    void this.auditService
      .log({
        userId: sessionOwnerId,
        userEmail: owner.email,
        action: AuditAction.IMPERSONATE_START,
        entityType: 'user',
        entityId: targetUserId,
        metadata: { targetEmail: target.email },
      })
      .catch(() => {});

    return this.issueAuthSession(sessionOwnerId, targetUserId);
  }

  async stopImpersonation(sessionOwnerId: string, refreshToken: string) {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
    });
    if (!stored || stored.userId !== sessionOwnerId) {
      throw new UnauthorizedException('Invalid refresh token for this session');
    }
    if (!stored.actingAsUserId) {
      throw new BadRequestException('Not impersonating');
    }

    const owner = await this.prisma.user.findUnique({
      where: { id: sessionOwnerId },
      select: { email: true },
    });

    await this.prisma.refreshToken.delete({ where: { id: stored.id } });

    void this.auditService
      .log({
        userId: sessionOwnerId,
        userEmail: owner?.email ?? '',
        action: AuditAction.IMPERSONATE_END,
        entityType: 'user',
        entityId: stored.actingAsUserId,
      })
      .catch(() => {});

    return this.issueAuthSession(sessionOwnerId, sessionOwnerId);
  }

  private async issueAuthSession(sessionOwnerId: string, effectiveUserId: string) {
    const tokens = await this.signTokensAndCreateRefresh(sessionOwnerId, effectiveUserId);
    const user = await this.composeMeResponse(effectiveUserId, sessionOwnerId);
    return { user, ...tokens };
  }

  private async composeMeResponse(effectiveUserId: string, sessionOwnerId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: effectiveUserId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        avatarUrl: true,
        isVerified: true,
        isSuperAdmin: true,
        createdAt: true,
        preferences: true,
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

    const owner = await this.prisma.user.findUnique({
      where: { id: sessionOwnerId },
      select: { isSuperAdmin: true, email: true, deletedAt: true, passwordHash: true },
    });
    const canManagePlatform = Boolean(owner && !owner.deletedAt && owner.isSuperAdmin);
    const impersonation =
      effectiveUserId !== sessionOwnerId
        ? { sessionOwnerId, sessionOwnerEmail: owner?.email ?? '' }
        : null;

    return {
      ...user,
      canManagePlatform,
      hasPassword: Boolean(owner?.passwordHash),
    };
  }

  private async signTokensAndCreateRefresh(sessionOwnerId: string, effectiveUserId: string) {
    const effective = await this.prisma.user.findUnique({
      where: { id: effectiveUserId },
    });
    if (!effective || effective.deletedAt) {
      throw new UnauthorizedException('User not found or deactivated');
    }

    const sessionOwner = await this.prisma.user.findUnique({
      where: { id: sessionOwnerId },
    });
    if (!sessionOwner || sessionOwner.deletedAt) {
      throw new UnauthorizedException('Session owner not found or deactivated');
    }

    const actingAsUserId = sessionOwnerId === effectiveUserId ? null : effectiveUserId;
    if (actingAsUserId) {
      if (!sessionOwner.isSuperAdmin) {
        throw new ForbiddenException('Impersonation not permitted');
      }
      if (effective.isSuperAdmin) {
        throw new BadRequestException('Cannot impersonate another super admin');
      }
    }

    const payload: JwtPayload = {
      sub: effectiveUserId,
      sid: sessionOwnerId,
      email: effective.email,
      isSuperAdmin: effective.isSuperAdmin,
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
        userId: sessionOwnerId,
        actingAsUserId,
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
