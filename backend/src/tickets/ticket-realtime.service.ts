import { Injectable, Logger } from '@nestjs/common';
import { TicketsGateway } from './tickets.gateway';

@Injectable()
export class TicketRealtimeService {
  private readonly logger = new Logger(TicketRealtimeService.name);

  constructor(private readonly gateway: TicketsGateway) {}

  emitPropertyTicketBoardChanged(propertyId: string | null | undefined) {
    if (!propertyId) return;
    try {
      this.gateway.emitPropertyTicketBoardChanged(propertyId);
    } catch (e) {
      this.logger.warn(`ticketBoard emit failed: ${String(e)}`);
    }
  }
}
