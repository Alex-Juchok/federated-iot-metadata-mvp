import type { ApplicationSection } from './manifest';

export type RegisteredFramework = 'astro' | 'react' | 'vue' | 'svelte' | 'web-component';
export type RenderMode = 'static' | 'server' | 'island';
export type HydrationStrategy = 'load' | 'idle' | 'visible' | 'media';

export type RegistryEntry = {
  id: string;
  framework: RegisteredFramework;
  renderModes: readonly RenderMode[];
  hydration: readonly HydrationStrategy[];
  description: string;
  props: Readonly<Record<string, string>>;
};

export const componentRegistry: Record<string, RegistryEntry> = {
  StaticText: {
    id: 'StaticText',
    framework: 'astro',
    renderModes: ['static', 'server'],
    hydration: [],
    description: 'Server-rendered static text',
    props: { text: 'string', variant: 'title | body' },
  },
  SourcesPanel: {
    id: 'SourcesPanel',
    framework: 'react',
    renderModes: ['island'],
    hydration: ['visible', 'idle', 'load', 'media'],
    description: 'Metadata source list widget',
    props: { manifestId: 'string' },
  },
  DevicesTable: {
    id: 'DevicesTable',
    framework: 'react',
    renderModes: ['island'],
    hydration: ['visible', 'idle', 'load', 'media'],
    description: 'Federated device table',
    props: { manifestId: 'string' },
  },
  DeviceEditor: {
    id: 'DeviceEditor',
    framework: 'react',
    renderModes: ['island'],
    hydration: ['visible', 'idle', 'load', 'media'],
    description: 'Device value editor',
    props: { manifestId: 'string' },
  },
  DynamicDeviceCard: {
    id: 'DynamicDeviceCard',
    framework: 'react',
    renderModes: ['island'],
    hydration: ['visible', 'idle', 'load', 'media'],
    description: 'json-render device card',
    props: { manifestId: 'string' },
  },
  EventsJournal: {
    id: 'EventsJournal',
    framework: 'react',
    renderModes: ['island'],
    hydration: ['visible', 'idle', 'load', 'media'],
    description: 'Live metadata event journal',
    props: { manifestId: 'string' },
  },
  ConnectionStatus: {
    id: 'ConnectionStatus',
    framework: 'react',
    renderModes: ['island'],
    hydration: ['visible', 'idle', 'load', 'media'],
    description: 'Socket.IO connection indicator',
    props: { manifestId: 'string' },
  },
};

export function registerComponent(entry: RegistryEntry): void {
  if (Object.prototype.hasOwnProperty.call(componentRegistry, entry.id)) {
    throw new Error(`Application component is already registered: ${entry.id}`);
  }
  componentRegistry[entry.id] = entry;
}

export function resolveSectionComponent(section: ApplicationSection): RegistryEntry | undefined {
  const entry = componentRegistry[section.component];
  if (!entry || entry.framework !== section.renderer) return undefined;
  if (!entry.renderModes.includes(section.renderMode)) return undefined;
  if (section.renderMode === 'island' && section.hydrate && !entry.hydration.includes(section.hydrate)) {
    return undefined;
  }
  return entry;
}
