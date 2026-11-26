import { Controller, Get } from '@nestjs/common';
import { RealtimeGateway } from '../realtime/realtime.gateway';

@Controller('events')
export class EventsController {
  constructor(private realtime: RealtimeGateway) {}
  @Get()
  events() { return this.realtime.getEvents(); }
}
