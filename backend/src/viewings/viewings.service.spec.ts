import { ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { ViewingsService } from './viewings.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

describe('ViewingsService', () => {
  let service: ViewingsService;
  const prisma = {
    contactUnlock: { findUnique: jest.fn() },
  };
  const notifications = { notifyInApp: jest.fn() };
  const config = { get: jest.fn().mockReturnValue('30') };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        ViewingsService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: notifications },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();
    service = moduleRef.get(ViewingsService);
  });

  it('rejects create when seeker has no active unlock', async () => {
    prisma.contactUnlock.findUnique.mockResolvedValue(null);
    await expect(
      service.createViewingRequest('user-1', 'room-1', new Date('2030-01-15T10:00:00Z'), 'Hello'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(notifications.notifyInApp).not.toHaveBeenCalled();
  });
});
