import { Module } from '@nestjs/common';
import { MetadataController } from './metadata/metadata.controller';
import { MetadataService } from './metadata/metadata.service';
import { DemoController } from './demo/demo.controller';
import { EventsController } from './events/events.controller';
import { RealtimeGateway } from './realtime/realtime.gateway';
import { KafkaService } from './kafka/kafka.service';

@Module({
  controllers: [MetadataController, DemoController, EventsController],
  providers: [MetadataService, RealtimeGateway, KafkaService],
})
export class AppModule {}
