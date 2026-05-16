import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TokenPurchaseStatus } from '@prisma/client';

@Injectable()
export class TokensService {
  constructor(private readonly prisma: PrismaService) {}

  async getActivePacks() {
    return this.prisma.tokenPack.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async getPackById(packId: string) {
    const pack = await this.prisma.tokenPack.findUnique({ where: { id: packId } });
    if (!pack) throw new NotFoundException('Token pack not found');
    return pack;
  }

  async getOrCreateBalance(userId: string) {
    let balance = await this.prisma.userTokenBalance.findUnique({ where: { userId } });
    if (!balance) {
      balance = await this.prisma.userTokenBalance.create({
        data: { userId, balance: 0, totalPurchased: 0, totalSpent: 0 },
      });
    }
    return balance;
  }

  async getBalance(userId: string) {
    const record = await this.getOrCreateBalance(userId);
    return {
      balance: record.balance,
      totalPurchased: record.totalPurchased,
      totalSpent: record.totalSpent,
    };
  }

  async purchaseTokens(userId: string, packId: string, paymentReference?: string) {
    const pack = await this.getPackById(packId);
    if (!pack.isActive) {
      throw new BadRequestException('This token pack is no longer available');
    }

    return this.prisma.$transaction(async (tx) => {
      const purchase = await tx.tokenPurchase.create({
        data: {
          userId,
          packId,
          tokenCount: pack.tokenCount,
          amountPaid: pack.priceAmount,
          currency: pack.priceCurrency,
          paymentReference,
          paymentProvider: 'mock',
          status: TokenPurchaseStatus.COMPLETED,
          completedAt: new Date(),
        },
      });

      const balanceRecord = await tx.userTokenBalance.upsert({
        where: { userId },
        create: {
          userId,
          balance: pack.tokenCount,
          totalPurchased: pack.tokenCount,
          totalSpent: 0,
        },
        update: {
          balance: { increment: pack.tokenCount },
          totalPurchased: { increment: pack.tokenCount },
        },
      });

      return { purchase, newBalance: balanceRecord.balance };
    });
  }

  async getPurchaseHistory(userId: string) {
    return this.prisma.tokenPurchase.findMany({
      where: { userId },
      include: { pack: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async deductTokens(userId: string, amount: number): Promise<boolean> {
    await this.getOrCreateBalance(userId);
    const balance = await this.prisma.userTokenBalance.findUnique({ where: { userId } });
    if (!balance || balance.balance < amount) {
      return false;
    }

    await this.prisma.userTokenBalance.update({
      where: { userId },
      data: {
        balance: { decrement: amount },
        totalSpent: { increment: amount },
      },
    });

    return true;
  }

  async hasEnoughTokens(userId: string, amount: number): Promise<boolean> {
    const balance = await this.getOrCreateBalance(userId);
    return balance.balance >= amount;
  }
}
