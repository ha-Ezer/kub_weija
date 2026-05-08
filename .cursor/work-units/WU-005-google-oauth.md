# WU-005: Google OAuth Integration

## Objective
Add Google OAuth login for users (especially real estate agents who sign up via Google).

## Prerequisites
- WU-004 completed (Auth module working)
- Google Cloud Console account

## Context
Real estate agents primarily use Google OAuth to sign up. Property owners/tenants typically use email/password. We support both methods.

---

## Step-by-Step Instructions

### Step 1: Set up Google Cloud Console

1. Go to https://console.cloud.google.com/
2. Create a new project or select existing one
3. Navigate to "APIs & Services" → "Credentials"
4. Click "Create Credentials" → "OAuth client ID"
5. Application type: "Web application"
6. Name: "Tenancy 360"
7. Authorized JavaScript origins:
   - `http://localhost:3000`
   - `http://localhost:5173`
8. Authorized redirect URIs:
   - `http://localhost:3000/api/auth/google/callback`
9. Copy the Client ID and Client Secret

### Step 2: Update .env.local

Add to `backend/.env.local`:

```env
GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="your-client-secret"
GOOGLE_CALLBACK_URL="http://localhost:3000/api/auth/google/callback"
```

### Step 3: Install Google OAuth dependencies

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
npm install passport-google-oauth20
npm install --save-dev @types/passport-google-oauth20
```

### Step 4: Create Google strategy

Create file: `backend/src/auth/strategies/google.strategy.ts`

```typescript
import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, VerifyCallback, Profile } from 'passport-google-oauth20';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(private configService: ConfigService) {
    super({
      clientID: configService.get<string>('GOOGLE_CLIENT_ID'),
      clientSecret: configService.get<string>('GOOGLE_CLIENT_SECRET'),
      callbackURL: configService.get<string>('GOOGLE_CALLBACK_URL'),
      scope: ['email', 'profile'],
    });
  }

  async validate(
    accessToken: string,
    refreshToken: string,
    profile: Profile,
    done: VerifyCallback,
  ) {
    const { id, emails, displayName, photos } = profile;

    const user = {
      googleId: id,
      email: emails?.[0]?.value,
      fullName: displayName,
      avatarUrl: photos?.[0]?.value,
    };

    done(null, user);
  }
}
```

### Step 5: Create Google auth guard

Create file: `backend/src/auth/guards/google-auth.guard.ts`

```typescript
import { Injectable, ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const activate = (await super.canActivate(context)) as boolean;
    return activate;
  }
}
```

### Step 6: Update auth service with Google methods

Add these methods to `backend/src/auth/auth.service.ts`:

```typescript
// Add this interface at the top of the file
export interface GoogleUserPayload {
  googleId: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
}

// Add these methods to AuthService class

/**
 * Handle Google OAuth login/registration
 */
async googleLogin(googleUser: GoogleUserPayload) {
  if (!googleUser.email) {
    throw new BadRequestException('Google account must have an email');
  }

  // Check if user exists by Google ID
  let user = await this.prisma.user.findUnique({
    where: { googleId: googleUser.googleId },
  });

  if (!user) {
    // Check if user exists by email (might have registered with email/password)
    user = await this.prisma.user.findUnique({
      where: { email: googleUser.email.toLowerCase() },
    });

    if (user) {
      // Link Google account to existing user
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: googleUser.googleId,
          avatarUrl: user.avatarUrl || googleUser.avatarUrl,
          fullName: user.fullName || googleUser.fullName,
          isVerified: true, // Google accounts are verified
        },
      });
    } else {
      // Create new user
      user = await this.prisma.user.create({
        data: {
          email: googleUser.email.toLowerCase(),
          googleId: googleUser.googleId,
          fullName: googleUser.fullName,
          avatarUrl: googleUser.avatarUrl,
          isVerified: true, // Google accounts are verified
        },
      });
    }
  }

  if (user.deletedAt) {
    throw new UnauthorizedException('Account has been deactivated');
  }

  // Generate tokens
  const tokens = await this.generateTokens(user.id, user.email, user.isSuperAdmin);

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
```

### Step 7: Add Google endpoints to auth controller

Add these methods to `backend/src/auth/auth.controller.ts`:

```typescript
// Add imports at top
import { UseGuards, Req, Res, Get } from '@nestjs/common';
import { Response } from 'express';
import { GoogleAuthGuard } from './guards/google-auth.guard';
import { GoogleUserPayload } from './auth.service';

// Add these endpoints to the controller class

@Public()
@Get('google')
@UseGuards(GoogleAuthGuard)
async googleAuth() {
  // Guard redirects to Google
}

@Public()
@Get('google/callback')
@UseGuards(GoogleAuthGuard)
async googleAuthCallback(@Req() req: any, @Res() res: Response) {
  const googleUser = req.user as GoogleUserPayload;
  const result = await this.authService.googleLogin(googleUser);

  // Redirect to frontend with tokens in URL params
  // In production, use a more secure method (httpOnly cookies, etc.)
  const frontendUrl = process.env.CORS_ORIGIN || 'http://localhost:5173';
  const params = new URLSearchParams({
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
  });

  res.redirect(`${frontendUrl}/auth/callback?${params.toString()}`);
}
```

### Step 8: Update auth module to include Google strategy

Update `backend/src/auth/auth.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { GoogleStrategy } from './strategies/google.strategy';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: configService.get<string>('JWT_EXPIRY', '15m'),
        },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, GoogleStrategy],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
```

### Step 9: Export Google guard

Update `backend/src/auth/index.ts`:

```typescript
export * from './auth.module';
export * from './auth.service';
export * from './guards/jwt-auth.guard';
export * from './guards/google-auth.guard';
```

### Step 10: Test Google OAuth

1. Start the server: `npm run start:dev`
2. Open browser: http://localhost:3000/api/auth/google
3. You should be redirected to Google login
4. After login, you'll be redirected to frontend with tokens

---

## Files Created/Modified

| Path | Purpose |
|------|---------|
| `src/auth/strategies/google.strategy.ts` | Google OAuth strategy |
| `src/auth/guards/google-auth.guard.ts` | Google auth guard |
| `src/auth/auth.service.ts` | Added googleLogin method |
| `src/auth/auth.controller.ts` | Added Google endpoints |
| `src/auth/auth.module.ts` | Registered GoogleStrategy |

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/auth/google` | Initiate Google OAuth flow |
| GET | `/api/auth/google/callback` | Google OAuth callback |

---

## Frontend Integration

The frontend should:
1. Have a "Sign in with Google" button that links to `/api/auth/google`
2. Have a route `/auth/callback` that:
   - Extracts tokens from URL params
   - Stores them (localStorage or state)
   - Redirects to dashboard

Example React handler:
```typescript
// pages/auth/callback.tsx
useEffect(() => {
  const params = new URLSearchParams(window.location.search);
  const accessToken = params.get('accessToken');
  const refreshToken = params.get('refreshToken');
  
  if (accessToken && refreshToken) {
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    navigate('/dashboard');
  }
}, []);
```

---

## Acceptance Criteria

- [ ] Google OAuth credentials configured
- [ ] `/api/auth/google` redirects to Google login
- [ ] After Google login, callback creates/links user
- [ ] Tokens returned and user can access protected routes
- [ ] Existing users can link Google account
- [ ] New users are created with `isVerified: true`

---

## Common Pitfalls

1. **Wrong callback URL** - Must match exactly what's in Google Console
2. **Missing scopes** - Need `email` and `profile` scopes
3. **CORS on redirect** - Callback redirects to frontend, not API response
4. **Missing env vars** - Strategy will fail silently without credentials

---

## Next Work Unit

After completing this unit, proceed to **WU-006: Users & Organizations Module**
