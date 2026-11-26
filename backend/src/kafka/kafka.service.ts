import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Kafka, Consumer } from 'kafkajs';
import Ajv from 'ajv';
import { RealtimeGateway } from '../realtime/realtime.gateway';

@Injectable()
export class KafkaService implements OnModuleInit, OnModuleDestroy {
  private consumer!: Consumer;
  private ajv = new Ajv();
  private validate = this.ajv.compile({
    type: 'object',
    required: ['eventId','source','entity','operation','entityId','timestamp','data'],
    properties: {
      eventId:{type:'string'}, source:{type:'string'}, entity:{type:'string'},
      operation:{enum:['CREATE','UPDATE','DELETE','READ']}, entityId:{type:'string'},
      timestamp:{type:'string'}, data:{type:'object'}
    }
  });

  constructor(private realtime: RealtimeGateway) {}

  async onModuleInit() {
    const kafka = new Kafka({ clientId: 'metadata-gateway', brokers: [process.env.KAFKA_BROKER || 'kafka:29092'] });
    this.consumer = kafka.consumer({ groupId: 'metadata-gateway-events' });
    await this.consumer.connect();
    await this.consumer.subscribe({ topic: 'metadata.events', fromBeginning: true });
    await this.consumer.run({
      eachMessage: async ({ message }) => {
        try {
          const event = JSON.parse(message.value?.toString() || '{}');
          if (!this.validate(event)) return;
          this.realtime.publish(event);
        } catch {}
      },
    });
  }

  async onModuleDestroy() { if (this.consumer) await this.consumer.disconnect(); }
}
