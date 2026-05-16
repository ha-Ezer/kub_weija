import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  Res,
  ParseUUIDPipe,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService, GoogleUserPayload } from './auth.service';
import { RegisterDto, LoginDto, RefreshTokenDto, ChangePasswordDto, RegisterTenantDto } from './dto';
import { Public, CurrentUser, type CurrentUserPayload } from '../common/decorators';
import { GoogleAuthGuard } from './guards/google-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('register/invite/:token')
  async registerWithInvite(@Param('token') token: string, @Body() dto: RegisterDto) {
    return this.authService.registerWithInvite(dto, token);
  }

  @Public()
  @Post('register/tenant')
  async registerTenant(@Body() dto: RegisterTenantDto) {
    return this.authService.registerTenant(dto);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refreshToken(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshToken(dto.refreshToken);
  }

  @Public()
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  googleAuth() {
    return;
  }

  @Public()
  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  async googleAuthCallback(@Req() req: Request, @Res() res: Response) {
    const googleUser = req.user as GoogleUserPayload;
    const result = await this.authService.googleLogin(googleUser);

    const frontendUrl = process.env.CORS_ORIGIN || 'http://localhost:5173';
    const params = new URLSearchParams({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });

    res.redirect(`${frontendUrl}/auth/callback?${params.toString()}`);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto.refreshToken);
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  async logoutAll(@CurrentUser() user: CurrentUserPayload) {
    return this.authService.logoutAll(user.sessionOwnerId);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(@CurrentUser() user: CurrentUserPayload, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(user.sessionOwnerId, user.id, dto);
  }

  @Post('impersonate/:userId')
  @HttpCode(HttpStatus.OK)
  async impersonate(
    @CurrentUser() user: CurrentUserPayload,
    @Param('userId', ParseUUIDPipe) targetUserId: string,
    @Body() dto: RefreshTokenDto,
  ) {
    if (!user.canManagePlatform) {
      throw new ForbiddenException('Platform access required');
    }
    if (user.id !== user.sessionOwnerId) {
      throw new BadRequestException('Stop impersonation before starting another session');
    }
    return this.authService.startImpersonation(user.sessionOwnerId, targetUserId, dto.refreshToken);
  }

  @Post('impersonate/stop')
  @HttpCode(HttpStatus.OK)
  async stopImpersonate(@CurrentUser() user: CurrentUserPayload, @Body() dto: RefreshTokenDto) {
    if (user.id === user.sessionOwnerId) {
      throw new BadRequestException('Not impersonating');
    }
    return this.authService.stopImpersonation(user.sessionOwnerId, dto.refreshToken);
  }

  @Get('me')
  async getMe(@CurrentUser() user: CurrentUserPayload) {
    return this.authService.getMe(user.id, user.sessionOwnerId);
  }
}
