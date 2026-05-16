import { HttpException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { UnlocksService } from './unlocks.service';
import { PrismaService } from '../prisma/prisma.service';
import { TokensService } from '../tokens/tokens.service';

describe('UnlocksService', () => {
  let service: UnlocksService;
  const prisma = {
    room: { findFirst: jest.fn() },
    contactUnlock: { findUnique: jest.fn(), count: jest.fn(), upsert: jest.fn() },
    organizationMember: { findMany: jest.fn() },
    propertyManager: { findMany: jest.fn() },
  };
  const tokens = {
    hasEnoughTokens: jest.fn(),
    deductTokens: jest.fn(),
  };
  const config = { get: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        UnlocksService,
        { provide: PrismaService, useValue: prisma },
        { provide: TokensService, useValue: tokens },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();
    service = moduleRef.get(UnlocksService);
  });

  it('returns not unlocked when no row', async () => {
    prisma.contactUnlock.findUnique.mockResolvedValue(null);
    const r = await service.checkUnlock('user-1', 'room-1');
    expect(r).toEqual({ unlocked: false });
  });

  it('blocks unlock when 24h distinct-listing cap is reached', async () => {
    config.get.mockImplementation((key: string) => (key === 'MARKETPLACE_MAX_UNLOCKS_PER_24H' ? '2' : undefined));
    prisma.room.findFirst.mockResolvedValue({
      id: 'room-1',
      listedForRent: true,
      readyToRent: false,
      deletedAt: null,
      property: { id: 'p1', organizationId: 'o1' },
    });
    prisma.contactUnlock.findUnique.mockResolvedValue(null);
    prisma.contactUnlock.count.mockResolvedValue(2);

    await expect(service.unlockContact('user-1', 'room-1')).rejects.toThrow(HttpException);
    expect(tokens.hasEnoughTokens).not.toHaveBeenCalled();
  });
});
