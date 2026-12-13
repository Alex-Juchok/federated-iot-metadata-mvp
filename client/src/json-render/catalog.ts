import { defineCatalog } from '@json-render/core';
import { schema } from '@json-render/react/schema';
import { z } from 'zod';

export const iotCatalog = defineCatalog(schema, {
  components: {
    Container: {
      props: z.object({
        variant: z.enum(['card', 'plain']).optional(),
      }),
      slots: ['default'],
      description: 'Groups IoT components',
    },
    Row: {
      props: z.object({
        variant: z.enum(['start', 'space-between']).optional(),
        gap: z.number().optional(),
      }),
      slots: ['default'],
      description: 'Horizontal component layout',
    },
    Column: {
      props: z.object({
        gap: z.number().optional(),
      }),
      slots: ['default'],
      description: 'Vertical component layout',
    },
    Text: {
      props: z.object({
        value: z.unknown(),
        variant: z.enum(['body', 'title', 'label']).optional(),
      }),
      description: 'Displays text',
    },
    Value: {
      props: z.object({
        value: z.unknown(),
        unit: z.string().optional(),
        format: z.enum(['number', 'text']).optional(),
      }),
      description: 'Displays a data value and unit',
    },
    Status: {
      props: z.object({
        value: z.unknown(),
      }),
      description: 'Displays a device network status',
    },
    Button: {
      props: z.object({
        label: z.string(),
        action: z.string().optional(),
      }),
      description: 'Triggers a registered IoT action',
    },
    DeviceCard: {
      props: z.object({
        title: z.unknown(),
        status: z.unknown(),
      }),
      slots: ['default'],
      description: 'Displays a device summary',
    },
    Chart: {
      props: z.object({
        title: z.string().optional(),
        values: z.unknown(),
        unit: z.string().optional(),
      }),
      description: 'Displays temperature history',
    },
    Table: {
      props: z.object({
        rows: z.unknown(),
        columns: z.array(z.object({
          key: z.string(),
          title: z.string(),
          unit: z.string().optional(),
        })),
        stale: z.boolean().optional(),
      }),
      description: 'Displays a live devices table',
    },
    SourceList: {
      props: z.object({
        sources: z.unknown(),
      }),
      description: 'Displays metadata sources',
    },
    DeviceEditorForm: {
      props: z.object({
        devices: z.unknown(),
      }),
      description: 'Edits selected device values',
    },
    EventsJournal: {
      props: z.object({
        events: z.unknown(),
      }),
      description: 'Displays normalized metadata events',
    },
    ConnectionStatus: {
      props: z.object({
        connected: z.boolean(),
        lastSync: z.string(),
      }),
      description: 'Displays realtime connection status',
    },
  },
  actions: {
    increase_temperature: {
      params: z.object({ deviceId: z.string() }),
      description: 'Increase a device temperature by one degree',
    },
    decrease_temperature: {
      params: z.object({ deviceId: z.string() }),
      description: 'Decrease a device temperature by one degree',
    },
    change_mode: {
      params: z.object({ deviceId: z.string() }),
      description: 'Change the registered device mode',
    },
    refresh_device: {
      params: z.object({ deviceId: z.string() }),
      description: 'Refresh device data',
    },
    enable_device: {
      params: z.object({ deviceId: z.string() }),
      description: 'Set a device to online',
    },
    disable_device: {
      params: z.object({ deviceId: z.string() }),
      description: 'Set a device to offline',
    },
    save_device: {
      params: z.object({
        deviceId: z.string(),
        temperature: z.number(),
        status: z.enum(['online', 'offline', 'maintenance']),
      }),
      description: 'Save temperature and status for a device',
    },
  },
});
