import { useEffect, useMemo, useState } from 'react';
import { JSONUIProvider, Renderer, createStateStore, type Spec } from '@json-render/react';
import { adaptManifest, collectManifestCollections } from '../json-render/manifestAdapter';
import { WidgetManifestSchema, type WidgetManifest } from '../json-render/widgetManifest';
import { iotActionHandlers, iotRegistry } from '../json-render/registry';
import { iotDataRuntime } from '../json-render/dataRuntime';
import { db } from '../db';

type DynamicWidgetProps = {
  manifestId: string;
};

export default function DynamicWidget({ manifestId }: DynamicWidgetProps) {
  const [manifest, setManifest] = useState<WidgetManifest | null>(null);
  const [spec, setSpec] = useState<Spec | null>(null);
  const [error, setError] = useState('');
  const store = useMemo(() => createStateStore({
    devices: [],
    sources: [],
    events: [],
    connections: [],
    counts: { devices: 0, sources: 0, events: 0 },
    lookups: {},
    filters: {
      deviceSearch: '',
      deviceType: 'all',
      deviceStatus: 'all',
      deviceSort: 'none',
      eventDevice: 'all',
      eventSeverity: 'all',
      eventType: 'all',
    },
    stale: false,
    connected: false,
    lastSync: 'never',
    editor: {
      deviceId: '',
      name: '',
      type: '',
      building: '',
      room: '',
      locationId: null,
      temperature: '',
      status: '',
      message: '',
      original: null,
    },
  }), []);
  const collections = useMemo(
    () => manifest ? collectManifestCollections(manifest) : [],
    [manifest],
  );
  const handlers = useMemo(() => {
    const baseHandlers = iotRegistry.handlers(
      () => updater => store.update(updater(store.getSnapshot())),
      () => store.getSnapshot(),
    );
    return {
      ...baseHandlers,
      save_device: async (params: Record<string, unknown>) => {
        try {
          await baseHandlers.save_device(params);
          await iotDataRuntime.refreshDevices();
          store.set('/editor/message', 'Saved');
        } catch (cause) {
          store.set('/editor/message', cause instanceof Error ? cause.message : 'Save failed');
          throw cause;
        }
      },
      cancel_device_edit: async () => {
        const original = store.get('/editor/original');
        if (!original || typeof original !== 'object') return;
        const device = original as Record<string, unknown>;
        store.update({
          '/editor/deviceId': device.id ?? '',
          '/editor/name': device.name ?? '',
          '/editor/type': device.type ?? '',
          '/editor/building': device.building ?? '',
          '/editor/room': device.room ?? '',
          '/editor/locationId': device.locationId ?? null,
          '/editor/temperature': device.temperature ?? '',
          '/editor/status': device.status ?? '',
          '/editor/message': '',
        });
      },
    };
  }, [store]);

  useEffect(() => {
    void iotDataRuntime.start();
  }, []);

  useEffect(() => {
    const unsubscribe = iotDataRuntime.subscribe(snapshot => {
      const devices = snapshot.devices;
      const deviceById = new Map(devices.map(device => [device.id, device]));
      const events = snapshot.events.map(event => {
        const device = deviceById.get(event.entityId);
        const data = event.data ?? {};
        const severity = data.severity ?? data.level;
        return {
          ...event,
          deviceName: device?.name ?? event.entityId,
          eventType: event.operation,
          severity: severity === undefined ? 'Not reported' : String(severity),
          severityFilterValue: severity === undefined ? '' : String(severity),
          description: data.description ?? data.message ??
            (Object.keys(data).length ? JSON.stringify(data) : 'No description reported'),
        };
      });
      const options = (values: Array<string | number>, includeAll = false) => {
        const unique = [...new Set(values.filter(value => String(value).length > 0))];
        return [
          ...(includeAll ? [{ value: 'all', label: 'All' }] : []),
          ...unique.map(value => ({ value: String(value), label: String(value) })),
        ];
      };
      const postgresStatuses = snapshot.sources
        .filter(source => String(source.type ?? '').toLowerCase() === 'postgresql')
        .map(source => String(source.status ?? ''));
      const postgresStatus = postgresStatuses.length
        ? postgresStatuses.every(status => status === 'online')
          ? 'online'
          : postgresStatuses.some(status => status === 'offline') ? 'offline' : 'unknown'
        : 'Not reported';
      const connections = [
        { name: 'Backend API', status: snapshot.apiStatus, info: 'Observed from live API requests' },
        { name: 'PostgreSQL', status: postgresStatus, info: 'Reported by PostgreSQL metadata sources' },
        { name: 'Trino', status: snapshot.queryStatus, info: 'Observed from the federated device query' },
        { name: 'Kafka', status: 'Not reported', info: 'No Kafka health signal is exposed to this runtime' },
        { name: 'Kafka Streams', status: 'Not reported', info: 'No Streams health signal is exposed to this runtime' },
        { name: 'Socket.IO', status: snapshot.connected ? 'online' : 'offline', info: 'Live Socket.IO connection state' },
      ];
      store.update({
        '/devices': devices,
        '/sources': snapshot.sources,
        '/events': events,
        '/connections': connections,
        '/counts/devices': devices.length,
        '/counts/sources': snapshot.sources.length,
        '/counts/events': events.length,
        '/lookups/deviceOptions': devices.map(device => ({ value: device.id, label: device.name })),
        '/lookups/deviceTypes': options(devices.map(device => device.type), true),
        '/lookups/editorDeviceTypes': options(devices.map(device => device.type)),
        '/lookups/deviceStatuses': options(devices.map(device => device.status)),
        '/lookups/statusFilters': options(devices.map(device => device.status), true),
        '/lookups/buildings': options(devices.map(device => device.building)),
        '/lookups/rooms': options(devices.map(device => device.room)),
        '/lookups/eventDeviceOptions': [
          { value: 'all', label: 'All devices' },
          ...[...new Set(events.map(event => event.entityId))].map(id => ({
            value: String(id),
            label: deviceById.get(String(id))?.name ?? String(id),
          })),
        ],
        '/lookups/eventTypes': options(events.map(event => event.eventType), true),
        '/lookups/eventSeverities': options(events.map(event => event.severityFilterValue), true),
        '/connected': snapshot.connected,
        '/lastSync': snapshot.lastSync,
      });
      void db.meta.get('lastSync').then(meta => {
        store.set('/stale', !meta);
      });
    });
    return unsubscribe;
  }, [store]);

  useEffect(() => {
    if (!manifest || collections.length === 0) return;
    const signatures = new Map<string, string>();
    const getPath = (state: Record<string, unknown>, path: string): unknown =>
      path.split('/').filter(Boolean).reduce<unknown>((value, segment) => {
        if (!value || typeof value !== 'object') return undefined;
        return (value as Record<string, unknown>)[segment.replace(/~1/g, '/').replace(/~0/g, '~')];
      }, state);
    const derive = () => {
      const state = store.getSnapshot();
      for (const collection of collections) {
        const source = getPath(state, collection.sourcePath);
        const filters = collection.filters ?? [];
        let rows = Array.isArray(source) ? [...source] : [];
        rows = rows.filter(item => {
          if (!item || typeof item !== 'object') return false;
          const record = item as Record<string, unknown>;
          return filters.every(filter => {
            const property = manifest.properties.find(candidate => candidate.name === filter.property);
            const field = property?.itemField ?? filter.property;
            const actual = record[field];
            const expected = getPath(state, filter.statePath);
            if (expected === undefined || expected === null || expected === '' || expected === 'all') return true;
            if (filter.operator === 'contains') {
              return String(actual ?? '').toLowerCase().includes(String(expected).toLowerCase());
            }
            return String(actual ?? '') === String(expected);
          });
        });
        if (collection.sort) {
          const direction = String(getPath(state, collection.sort.statePath) ?? 'none');
          const [field, order] = direction.split(':');
          if (collection.sort.fields.includes(field) && (order === 'asc' || order === 'desc')) {
            rows.sort((left, right) => {
              const a = (left as Record<string, unknown>)[field];
              const b = (right as Record<string, unknown>)[field];
              const comparison = typeof a === 'number' && typeof b === 'number'
                ? a - b
                : String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true });
              return order === 'asc' ? comparison : -comparison;
            });
          }
        }
        const signature = JSON.stringify(rows);
        if (signatures.get(collection.statePath) !== signature) {
          signatures.set(collection.statePath, signature);
          store.set(collection.statePath, rows);
        }
      }
    };
    derive();
    return store.subscribe(derive);
  }, [collections, manifest, store]);

  useEffect(() => {
    const api = (import.meta.env.PUBLIC_API_URL as string | undefined) ?? 'http://localhost:3000';
    fetch(`${api}/api/metadata/ui/${encodeURIComponent(manifestId)}`)
      .then(response => {
        if (!response.ok) throw new Error(`Manifest failed: ${response.status}`);
        return response.json();
      })
      .then(body => {
        const parsed = WidgetManifestSchema.safeParse(body.manifest);
        if (!parsed.success) {
          throw new Error(`Invalid UI manifest: ${parsed.error.issues.map(issue => issue.message).join(', ')}`);
        }
        setManifest(parsed.data);
        setSpec(adaptManifest(parsed.data, ''));
        setError('');
      })
      .catch((cause: unknown) => {
        setManifest(null);
        setSpec(null);
        setError(cause instanceof Error ? cause.message : 'UI manifest unavailable');
      });
  }, [manifestId]);

  if (error) return <section><p role="alert">{error}</p></section>;
  if (!manifest || !spec) return <section><p>Loading UI manifest…</p></section>;

  return (
    <JSONUIProvider
      registry={iotRegistry.registry}
      store={store}
      handlers={handlers}
    >
      <Renderer spec={spec} registry={iotRegistry.registry} />
    </JSONUIProvider>
  );
}
