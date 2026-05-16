import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../prisma';
import { Role } from '@prisma/client';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';

function roomName(propertyId: string) {
  return `propertyTickets:${propertyId}`;
}

@WebSocketGateway({
  namespace: '/issues',
  transports: ['websocket', 'polling'],
})
export class TicketsGateway implements OnGatewayConnection {
  private readonly logger = new Logger(TicketsGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  emitPropertyTicketBoardChanged(propertyId: string) {
    if (!this.server) return;
    this.server.to(roomName(propertyId)).emit('ticketBoard:changed', { propertyId });
  }

  async handleConnection(client: Socket) {
    try {
      const user = await this.authenticateSocket(client);
      (client.data as { userId?: string }).userId = user.id;
    } catch (e) {
      this.logger.warn(`WS connection rejected: ${e}`);
      client.disconnect(true);
    }
  }

  @SubscribeMessage('joinPropertyTickets')
  async joinPropertyTickets(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { propertyId?: string },
  ) {
    const userId = (client.data as { userId?: string }).userId;
    if (!userId) {
      throw new WsException('Unauthorized');
    }
    const propertyId = typeof body?.propertyId === 'string' ? body.propertyId.trim() : '';
    if (!propertyId) {
      throw new WsException('propertyId required');
    }
    await this.assertCanJoinPropertyTicketsBoard(userId, propertyId);
    await client.join(roomName(propertyId));
    return { ok: true, propertyId };
  }

  @SubscribeMessage('leavePropertyTickets')
  async leavePropertyTickets(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { propertyId?: string },
  ) {
    const propertyId = typeof body?.propertyId === 'string' ? body.propertyId.trim() : '';
    if (propertyId) {
      await client.leave(roomName(propertyId));
    }
    return { ok: true };
  }

  private async authenticateSocket(client: Socket) {
    const rawAuth = client.handshake.auth as { token?: string } | undefined;
    const header = client.handshake.headers.authorization;
    const token =
      (typeof rawAuth?.token === 'string' && rawAuth.token) ||
      (typeof header === 'string' && header.replace(/^Bearer\s+/i, '').trim()) ||
      '';
    if (!token) {
      throw new UnauthorizedException('Missing token');
    }
    let payload: JwtPayload;
    try {
      payload = this.jwt.verify<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid token');
    }

    const sessionOwnerId = payload.sid ?? payload.sub;
    const sessionOwner = await this.prisma.user.findUnique({
      where: { id: sessionOwnerId },
      select: { id: true, isSuperAdmin: true, deletedAt: true },
    });
    if (!sessionOwner || sessionOwner.deletedAt) {
      throw new UnauthorizedException('Session invalid');
    }

    const effective = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, deletedAt: true },
    });
    if (!effective || effective.deletedAt) {
      throw new UnauthorizedException('User invalid');
    }

    if (payload.sub !== sessionOwnerId && !sessionOwner.isSuperAdmin) {
      throw new UnauthorizedException('Invalid impersonation');
    }

    return { id: effective.id, email: effective.email };
  }

  private async assertCanJoinPropertyTicketsBoard(userId: string, propertyId: string) {
    const property = await this.prisma.property.findFirst({
      where: { id: propertyId, deletedAt: null },
      select: { organizationId: true },
    });
    if (!property) {
      throw new WsException('Property not found');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      return;
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: property.organizationId,
          userId,
        },
      },
    });

    if (membership?.role === Role.PROPERTY_OWNER) {
      return;
    }

    if (membership?.role === Role.PROPERTY_MANAGER) {
      const assignment = await this.prisma.propertyManager.findFirst({
        where: { propertyId, userId },
      });
      if (assignment) {
        return;
      }
    }

    throw new WsException('Forbidden');
  }
}
