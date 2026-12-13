import { useEffect, useMemo, useState } from 'react';
import { JSONUIProvider, Renderer, createStateStore, type Spec } from '@json-render/react';
import { adaptManifest } from '../json-render/manifestAdapter';
import { ApplicationManifestSchema, type ApplicationManifest } from '../json-render/manifest';
import { iotRegistry } from '../json-render/registry';
import { iotDataRuntime } from '../json-render/dataRuntime';
import { db } from '../db';

type DynamicWidgetProps = {
  manifestId: string;
};

export default function DynamicWidget({ manifestId }: DynamicWidgetProps) {
  const [manifest, setManifest] = useState<ApplicationManifest | null>(null);
  const [spec, setSpec] = useState<Spec | null>(null);
  const [error, setError] = useState('');
  const store = useMemo(() => createStateStore({
    devices: [],
    sources: [],
    events: [],
    stale: false,
    connected: false,
    lastSync: 'never',
    editor: { id: '', temperature: '', status: 'online', message: '' },
  }), []);

  useEffect(() => {
    void iotDataRuntime.start();
  }, []);

  useEffect(() => {
    const unsubscribe = iotDataRuntime.subscribe(snapshot => {
      store.update({
        '/devices': snapshot.devices,
        '/sources': snapshot.sources,
        '/events': snapshot.events,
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
    const api = (import.meta.env.PUBLIC_API_URL as string | undefined) ?? 'http://localhost:3000';
    fetch(`${api}/api/metadata/ui/${encodeURIComponent(manifestId)}`)
      .then(response => {
        if (!response.ok) throw new Error(`Manifest failed: ${response.status}`);
        return response.json();
      })
      .then(body => {
        const parsed = ApplicationManifestSchema.safeParse(body.manifest);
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
      spec={spec}
      registry={iotRegistry.registry}
      store={store}
      handlers={iotRegistry.handlers}
    >
      <Renderer spec={spec} registry={iotRegistry.registry} />
    </JSONUIProvider>
  );
}
