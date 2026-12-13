import { useEffect, useMemo, useState } from 'react';
import { JSONUIProvider, Renderer, createStateStore, type Spec } from '@json-render/react';
import { adaptManifest } from '../json-render/manifestAdapter';
import { WidgetManifestSchema, type WidgetManifest } from '../json-render/widgetManifest';
import { iotActionHandlers, iotRegistry } from '../json-render/registry';
import { iotDataRuntime } from '../json-render/dataRuntime';

export default function DynamicDeviceCard({ manifestId = 'temperature-card' }: { manifestId?: string }) {
  const [manifest, setManifest] = useState<WidgetManifest | null>(null);
  const [deviceId, setDeviceId] = useState('');
  const [error, setError] = useState('');
  const [spec, setSpec] = useState<Spec | null>(null);

  useEffect(() => {
    void iotDataRuntime.start();
    return () => iotDataRuntime.stop();
  }, []);

  useEffect(() => {
    return iotDataRuntime.subscribe(snapshot => {
      const first = snapshot.devices[0];
      if (first) setDeviceId(current => current || first.id);
    });
  }, []);

  useEffect(() => {
    if (!deviceId) return;
    const api = (import.meta.env.PUBLIC_API_URL as string | undefined) ?? 'http://localhost:3000';
    fetch(`${api}/api/metadata/ui/${encodeURIComponent(manifestId)}`)
      .then(response => {
        if (!response.ok) throw new Error(`Manifest failed: ${response.status}`);
        return response.json();
      })
      .then(async body => {
        const parsed = WidgetManifestSchema.safeParse(body.manifest);
        if (!parsed.success) {
          throw new Error(`Invalid UI manifest: ${parsed.error.issues.map(issue => issue.message).join(', ')}`);
        }
        setManifest(parsed.data);
        setSpec(adaptManifest(parsed.data, deviceId));
        setError('');
      })
      .catch((cause: unknown) => {
        setManifest(null);
        setSpec(null);
        setError(cause instanceof Error ? cause.message : 'UI manifest unavailable');
      });
  }, [deviceId, manifestId]);

  const store = useMemo(() => createStateStore({
    device: { id: deviceId, name: '', temperature: null, status: 'unknown', type: '' },
    history: [],
  }), [deviceId]);

  useEffect(() => {
    if (!deviceId) return;
    return iotDataRuntime.subscribe(snapshot => {
      const device = snapshot.devices.find(item => item.id === deviceId);
      if (device) {
        store.set('/device', {
          id: device.id,
          name: device.name,
          temperature: device.temperature,
          status: device.status,
          type: device.type,
        });
      }

      const history = snapshot.events
        .filter(event =>
          event.entity === 'Device' &&
          event.entityId === deviceId &&
          event.data.temperature !== undefined,
        )
        .slice(0, 30)
        .reverse()
        .map(event => Number(event.data.temperature))
        .filter(Number.isFinite);
      if (history.length) store.set('/history', history);
    });
  }, [deviceId, store]);

  if (error) return <section><h2>Dynamic temperature card</h2><p role="alert">{error}</p></section>;
  if (!manifest || !spec) return <section><h2>Dynamic temperature card</h2><p>Loading UI manifest…</p></section>;

  return (
    <section>
      <h2>Dynamic temperature card</h2>
      <JSONUIProvider
        registry={iotRegistry.registry}
        store={store}
        handlers={iotActionHandlers}
      >
        <Renderer spec={spec} registry={iotRegistry.registry} />
      </JSONUIProvider>
    </section>
  );
}
