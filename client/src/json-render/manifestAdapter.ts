import type { Spec } from '@json-render/core';
import type { ApplicationManifest } from './manifest';

type ManifestNode = ApplicationManifest['ui'];

export function validateManifestNode(node: ManifestNode, manifest: ApplicationManifest): void {
  const propertyNames = new Set(manifest.properties.map(property => property.name));
  if (node.property && !propertyNames.has(node.property)) {
    throw new Error(`Unknown data property: ${node.property}`);
  }
  if (node.action && !manifest.actions.some(action => action.name === node.action)) {
    throw new Error(`Unknown manifest action: ${node.action}`);
  }
  for (const child of node.children ?? []) validateManifestNode(child, manifest);
}

export function adaptManifest(
  manifest: ApplicationManifest,
  deviceId: string,
): Spec {
  validateManifestNode(manifest.ui, manifest);

  const propertyPaths: Record<string, string> = {
    name: '/device/name',
    type: '/device/type',
    temperature: '/device/temperature',
    status: '/device/status',
    sources: '/sources',
    devices: '/devices',
    events: '/events',
    editor: '/editor',
  };

  const elements: Spec['elements'] = {};
  let sequence = 0;

  const visit = (node: ManifestNode): string => {
    const key = `node-${sequence++}`;
    const type = node.component;
    let props: Record<string, unknown> = {};

    if (node.property) {
      const path = propertyPaths[node.property];
      if (!path) throw new Error(`No runtime binding for property: ${node.property}`);

      if (type === 'Text') props = { value: { $state: path }, variant: node.variant ?? 'body' };
      if (type === 'Value') props = { value: { $state: path }, unit: node.unit, format: 'number' };
      if (type === 'Status') props = { value: { $state: path } };
      if (type === 'Chart') props = { title: node.title, values: { $state: '/history' }, unit: node.unit };
    } else if (type === 'Chart') {
      props = { title: node.title, values: { $state: '/history' }, unit: node.unit };
    } else if (type === 'Text') {
      props = { value: node.value ?? '', variant: node.variant ?? 'body' };
    } else if (type === 'Value') {
      props = { value: node.value ?? null, unit: node.unit, format: 'number' };
    } else if (type === 'Container') {
      props = { variant: node.variant === 'card' ? 'card' : 'plain' };
    } else if (type === 'Row') {
      props = { variant: node.variant === 'space-between' ? 'space-between' : 'start' };
    } else if (type === 'Column') {
      props = {};
    } else if (type === 'Button') {
      props = { label: node.label, action: node.action };
    } else if (type === 'DeviceCard') {
      props = { title: { $state: '/device/name' }, status: { $state: '/device/status' } };
    } else if (type === 'Table') {
      props = {
        rows: { $state: '/devices' },
        columns: node.columns ?? [],
        stale: { $state: '/stale' },
      };
    } else if (type === 'SourceList') {
      props = { sources: { $state: '/sources' } };
    } else if (type === 'DeviceEditorForm') {
      props = { devices: { $state: '/devices' } };
    } else if (type === 'EventsJournal') {
      props = { events: { $state: '/events' } };
    } else if (type === 'ConnectionStatus') {
      props = {
        connected: { $state: '/connected' },
        lastSync: { $state: '/lastSync' },
      };
    }

    const element: Spec['elements'][string] = {
      type,
      props,
      children: (node.children ?? []).map(visit),
    };

    if (type === 'Button' && node.action) {
      element.on = {
        press: {
          action: node.action,
          params: { deviceId },
        },
      };
    }
    elements[key] = element;
    return key;
  };

  const root = visit(manifest.ui);
  return {
    root,
    elements,
    state: {
      device: { id: deviceId, name: '', temperature: null, status: 'unknown', type: '' },
      history: [],
      devices: [],
      sources: [],
      events: [],
      stale: false,
      connected: false,
      lastSync: 'never',
      editor: { id: '', temperature: '', status: 'online', message: '' },
    },
  };
}
