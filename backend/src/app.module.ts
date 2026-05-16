import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { PrismaModule } from './prisma';
import { AuditModule } from './audit';
import { AuthModule, JwtAuthGuard } from './auth';
import { UsersModule } from './users';
import { OrganizationsModule } from './organizations';
import { InvitesModule } from './invites';
import { PropertiesModule } from './properties';
import { RoomsModule } from './rooms';
import { TenanciesModule } from './tenancies';
import { TicketsModule } from './tickets';
import { UploadsModule } from './uploads';
import { NotificationsModule } from './notifications';
import { AnnouncementsModule } from './announcements';
import { VacanciesModule } from './vacancies';
import { BidsModule } from './bids';
import { PublicModule } from './public';
import { AgentModule } from './agent';
import { JobsModule } from './jobs';
import { AdminPlatformModule } from './admin-platform';
import { TokensModule } from './tokens';
import { UnlocksModule } from './unlocks';
import { ViewingsModule } from './viewings';
import { AppController } from './app.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: 'default',
          ttl: 60_000,
          limit: 200,
        },
      ],
      getTracker: (req: Record<string, unknown>) => {
        const user = req.user as { id?: string } | undefined;
        if (user?.id && typeof user.id === 'string') {
          return `user:${user.id}`;
        }
        const ip = typeof req.ip === 'string' && req.ip.length > 0 ? req.ip : 'unknown';
        return `ip:${ip}`;
      },
    }),
    PrismaModule,
    AuditModule,
    AuthModule,
    UsersModule,
    OrganizationsModule,
    InvitesModule,
    PropertiesModule,
    RoomsModule,
    TenanciesModule,
    TicketsModule,
    UploadsModule,
    NotificationsModule,
    AnnouncementsModule,
    VacanciesModule,
    BidsModule,
    PublicModule,
    AgentModule,
    JobsModule,
    AdminPlatformModule,
    TokensModule,
    UnlocksModule,
    ViewingsModule,
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
