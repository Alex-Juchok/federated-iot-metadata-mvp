import type { Spec } from '@json-render/core';
import type { WidgetManifest } from './widgetManifest';

type ManifestNode = WidgetManifest['ui'];
type CollectionBinding = {
  statePath: string;
  sourcePath: string;
  filters?: NonNullable<NonNullable<ManifestNode['repeat']>['filters']>;
  sort?: NonNullable<ManifestNode['repeat']>['sort'];
};

function propertyPath(manifest: WidgetManifest, name: string | undefined): string | undefined {
  if (!name) return undefined;
  const property = manifest.properties.find(item => item.name === name);
  if (property?.path) return property.path;
  const legacyPaths: Record<string, string> = {
    name: '/device/name',
    type: '/device/type',
    temperature: '/device/temperature',
    status: '/device/status',
    sources: '/sources',
    devices: '/devices',
    events: '/events',
    editor: '/editor',
  };
  return legacyPaths[name];
}

function propertyExpression(
  manifest: WidgetManifest,
  name: string | undefined,
  bind = false,
): Record<string, string> | undefined {
  if (!name) return undefined;
  const property = manifest.properties.find(item => item.name === name);
  if (!property) return undefined;
  if (property.itemField) return { $item: property.itemField };
  const path = property.path ?? propertyPath(manifest, name);
  if (path) return bind ? { $bindState: path } : { $state: path };
  return undefined;
}

export function validateManifestNode(node: ManifestNode, manifest: WidgetManifest): void {
  const propertyNames = new Set(manifest.properties.map(property => property.name));
  const actionNames = new Set<string>(manifest.actions.map(action => action.name));
  const visit = (current: ManifestNode) => {
    if (current.property && !propertyNames.has(current.property)) {
      throw new Error(`Unknown data property: ${current.property}`);
    }
    if (current.action && !actionNames.has(current.action)) {
      throw new Error(`Unknown manifest action: ${current.action}`);
    }
    if (current.optionsProperty && !propertyNames.has(current.optionsProperty)) {
      throw new Error(`Unknown options property: ${current.optionsProperty}`);
    }
    if (current.repeat && !propertyNames.has(current.repeat.property)) {
      throw new Error(`Unknown repeat property: ${current.repeat.property}`);
    }
    for (const child of current.children ?? []) visit(child);
  };
  visit(node);
}

export function collectManifestCollections(manifest: WidgetManifest): CollectionBinding[] {
  const result: CollectionBinding[] = [];
  let sequence = 0;
  const visit = (node: ManifestNode) => {
    const key = `node-${sequence++}`;
    if (node.repeat) {
      const sourcePath = propertyPath(manifest, node.repeat.property);
      if (!sourcePath) throw new Error(`Repeat property must have a data path: ${node.repeat.property}`);
      result.push({
        statePath: `/collections/${key}`,
        sourcePath,
        filters: node.repeat.filters,
        sort: node.repeat.sort,
      });
    }
    for (const child of node.children ?? []) visit(child);
  };
  visit(manifest.ui);
  return result;
}

export function adaptManifest(manifest: WidgetManifest, deviceId: string): Spec {
  validateManifestNode(manifest.ui, manifest);

  const elements: Spec['elements'] = {};
  let sequence = 0;

  const visit = (node: ManifestNode): string => {
    const key = `node-${sequence++}`;
    const type = node.component;
    const value = propertyExpression(manifest, node.property, ['Input', 'NumberInput', 'Select', 'Checkbox'].includes(type));
    const props: Record<string, unknown> = {
      variant: node.variant,
      label: node.label,
      header: node.header,
      placeholder: node.placeholder,
      required: node.required,
      min: node.min,
      max: node.max,
      step: node.step,
    };

    if (type === 'Text') {
      props.value = value ?? node.value ?? '';
    } else if (type === 'Value' || type === 'Status' || type === 'Input' || type === 'NumberInput' || type === 'Select' || type === 'Checkbox') {
      props.value = value ?? node.value;
      if (type === 'Value') {
        props.unit = node.unit;
        props.format = 'number';
      }
      if (node.options) props.options = node.options;
      if (node.optionsProperty) {
        props.options = propertyExpression(manifest, node.optionsProperty) ?? [];
        props.optionsValue = node.optionsValue ?? 'value';
        props.optionsLabel = node.optionsLabel ?? 'label';
      }
      if (node.populate) props.populate = node.populate;
      if (node.derive) {
        const source = propertyPath(manifest, node.derive.property);
        if (!source) throw new Error(`Derived select property must have a data path: ${node.derive.property}`);
        props.derive = { ...node.derive, sourcePath: source };
      }
    } else if (type === 'Chart') {
      props.title = node.title;
      props.values = propertyExpression(manifest, node.property) ?? { $state: '/history' };
      props.unit = node.unit;
    } else if (type === 'Button') {
      props.label = node.label;
      props.variant = node.variant;
      props.type = node.variant === 'submit' ? 'submit' : 'button';
    } else if (type === 'Field' || type === 'Form') {
      props.label = node.label;
      props.variant = node.variant;
      if (type === 'Form' && node.property) {
        props.errorPath = propertyPath(manifest, node.property);
      }
    } else if (type === 'Table' && node.columns) {
      props.columns = node.columns ?? [];
      props.rows = propertyExpression(manifest, 'devices') ?? [];
      props.stale = { $state: '/stale' };
    } else if (type === 'Table') {
      props.variant = node.variant;
    } else if (type === 'SourceList') {
      props.sources = propertyExpression(manifest, 'sources') ?? [];
    } else if (type === 'DeviceEditorForm') {
      props.devices = propertyExpression(manifest, 'devices') ?? [];
    } else if (type === 'EventsJournal') {
      props.events = propertyExpression(manifest, 'events') ?? [];
    } else if (type === 'ConnectionStatus') {
      props.connected = { $state: '/connected' };
      props.lastSync = { $state: '/lastSync' };
    } else if (type === 'DeviceCard') {
      props.title = { $state: '/device/name' };
      props.status = { $state: '/device/status' };
    }

    for (const [name, propValue] of Object.entries(props)) {
      if (propValue === undefined) delete props[name];
    }

    const element: Spec['elements'][string] = {
      type,
      props,
      children: (node.children ?? []).map(visit),
    };

    if (node.repeat) {
      const path = propertyPath(manifest, node.repeat.property);
      if (!path) throw new Error(`Repeat property must have a data path: ${node.repeat.property}`);
      element.repeat = { statePath: `/collections/${key}`, key: node.repeat.key };
    }

    if (type === 'Button' && node.action) {
      const params = node.params ?? (
        ['increase_temperature', 'decrease_temperature'].includes(node.action)
          ? { deviceId }
          : {}
      );
      element.on = {
        press: {
          action: node.action,
          params,
        },
      };
    }
    elements[key] = element;
    return key;
  };

  const root = visit(manifest.ui);
  const initialCollections = Object.fromEntries(
    collectManifestCollections(manifest).map(collection => [collection.statePath, []]),
  );
  return {
    root,
    elements,
    state: {
      ...initialCollections,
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
