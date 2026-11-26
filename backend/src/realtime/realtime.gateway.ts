import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

@WebSocketGateway({ cors: { origin: '*' } })
@Injectable()
export class RealtimeGateway implements OnModuleInit, OnModuleDestroy {
  @WebSocketServer() server!: Server;
  private lastEvents: any[] = [];
  private seen = new Set<string>();

  onModuleInit() {}
  onModuleDestroy() {}

  publish(event: any) {
    if (!event?.eventId || this.seen.has(event.eventId)) return;
    this.seen.add(event.eventId);
    if (this.seen.size > 1000) this.seen.clear();
    this.lastEvents = [event, ...this.lastEvents].slice(0, 100);
    this.server?.emit('metadata.event', event);
  }

  getEvents() { return this.lastEvents; }
}
