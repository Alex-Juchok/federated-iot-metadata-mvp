export const applicationManifestSchema = {
  type: 'object',
  required: ['application', 'settings', 'layouts', 'navigation', 'pages'],
  additionalProperties: false,
  properties: {
    application: {
      type: 'object',
      required: ['id', 'name', 'version', 'title'],
      additionalProperties: false,
      properties: {
        id: { type: 'string', minLength: 1 },
        name: { type: 'string', minLength: 1 },
        version: { type: 'string', minLength: 1 },
        title: { type: 'string', minLength: 1 },
      },
    },
    settings: {
      type: 'object',
      required: ['theme', 'language'],
      properties: {
        theme: { type: 'string', minLength: 1 },
        language: { type: 'string', minLength: 1 },
      },
    },
    layouts: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['id', 'header', 'sidebar', 'footer', 'main'],
        additionalProperties: false,
        properties: {
          id: { type: 'string', minLength: 1 },
          header: {
            type: 'object',
            required: ['title'],
            additionalProperties: false,
            properties: {
              title: { type: 'string', minLength: 1 },
              subtitle: { type: 'string' },
            },
          },
          sidebar: {
            type: 'object',
            required: ['enabled'],
            additionalProperties: false,
            properties: {
              enabled: { type: 'boolean' },
              title: { type: 'string' },
            },
          },
          footer: {
            type: 'object',
            additionalProperties: false,
            properties: { text: { type: 'string' } },
          },
          main: {
            type: 'object',
            additionalProperties: false,
            properties: { className: { type: 'string' } },
          },
        },
      },
    },
    navigation: {
      type: 'array',
      items: {
        type: 'object',
        required: ['label', 'path', 'order'],
        additionalProperties: false,
        properties: {
          label: { type: 'string', minLength: 1 },
          path: { type: 'string', minLength: 1 },
          icon: { type: 'string' },
          order: { type: 'integer' },
        },
      },
    },
    pages: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['id', 'title', 'path', 'layout', 'sections'],
        additionalProperties: false,
        properties: {
          id: { type: 'string', minLength: 1 },
          title: { type: 'string', minLength: 1 },
          path: { type: 'string', minLength: 1 },
          layout: { type: 'string', minLength: 1 },
          sections: {
            type: 'array',
            minItems: 1,
            items: {
              type: 'object',
              required: ['id', 'component', 'renderer', 'renderMode', 'region', 'order', 'config'],
              additionalProperties: false,
              properties: {
                id: { type: 'string', minLength: 1 },
                component: {
                  enum: [
                    'StaticText',
                    'SourcesPanel',
                    'DevicesTable',
                    'DeviceEditor',
                    'DynamicDeviceCard',
                    'EventsJournal',
                    'ConnectionStatus',
                  ],
                },
                renderer: { enum: ['astro', 'react', 'vue', 'svelte', 'web-component'] },
                renderMode: { enum: ['static', 'server', 'island'] },
                hydrate: { enum: ['load', 'idle', 'visible', 'media'] },
                hydrateMedia: { type: 'string' },
                manifestRef: { type: 'string' },
                region: { enum: ['header', 'sidebar', 'main', 'footer'] },
                group: { type: 'string' },
                order: { type: 'integer' },
                config: { type: 'object' },
              },
              allOf: [
                {
                  if: {
                    properties: { renderMode: { const: 'island' } },
                    required: ['renderMode'],
                  },
                  then: { required: ['hydrate'] },
                },
                {
                  if: {
                    properties: { renderMode: { enum: ['static', 'server'] } },
                    required: ['renderMode'],
                  },
                  then: { not: { required: ['hydrate'] } },
                },
                {
                  if: {
                    properties: { hydrate: { const: 'media' } },
                    required: ['hydrate'],
                  },
                  then: { required: ['hydrateMedia'] },
                },
              ],
            },
          },
        },
      },
    },
  },
} as const;
