import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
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
import { AppController } from './app.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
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
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule {}
