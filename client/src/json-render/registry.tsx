import type { FormEvent } from 'react';
import { defineRegistry, useActions, useStateStore } from '@json-render/react';
import { iotCatalog } from './catalog';

const api = (import.meta.env.PUBLIC_API_URL as string | undefined) ?? 'http://localhost:3000';

async function executeAction(action: string, params?: { deviceId: string }) {
  const deviceId = params?.deviceId ?? '';
  if (!deviceId) throw new Error('Device id is required');
  const response = await fetch(`${api}/api/demo/devices/${encodeURIComponent(deviceId)}/actions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  });
  if (!response.ok) {
    let message = `Action failed: ${response.status}`;
    try {
      const body = await response.json();
      message = body.message ? `Action failed: ${body.message}` : message;
    } catch {}
    throw new Error(message);
  }
}

export const iotRegistry = defineRegistry(iotCatalog, {
  components: {
    Container: ({ props, children }) => (
      <section className={props.variant === 'card' ? 'iot-card' : 'iot-container'}>
        {children}
      </section>
    ),
    Row: ({ props, children }) => (
      <div className="iot-row" style={{
        justifyContent: props.variant === 'space-between' ? 'space-between' : 'flex-start',
        gap: props.gap ?? 10,
      }}>
        {children}
      </div>
    ),
    Column: ({ props, children }) => (
      <div className="iot-column" style={{ gap: props.gap ?? 10 }}>
        {children}
      </div>
    ),
    Text: ({ props }) => (
      <span className={props.variant === 'title' ? 'iot-title' : 'iot-text'}>
        {props.value === null || props.value === undefined ? 'Unavailable' : String(props.value)}
      </span>
    ),
    Value: ({ props }) => (
      <strong className="iot-value">
        {props.value === null || props.value === undefined
          ? '—'
          : Number(props.value).toFixed(Number.isInteger(Number(props.value)) ? 0 : 1)}
        {props.unit ? ` ${props.unit}` : ''}
      </strong>
    ),
    Status: ({ props }) => {
      const status = String(props.value ?? 'unknown');
      const isOnline = status === 'online';
      return (
        <span className="iot-status">
          <span className={`dot ${isOnline ? 'ok' : 'bad'}`} />
          {status}
        </span>
      );
    },
    Button: ({ props, emit }) => (
      <button type="button" onClick={() => emit('press')}>
        {props.label}
      </button>
    ),
    DeviceCard: ({ props, children }) => (
      <article className="iot-device-card">
        <h3>{props.title === null || props.title === undefined ? 'Device' : String(props.title)}</h3>
        <div>{props.status === null || props.status === undefined ? 'unknown' : String(props.status)}</div>
        {children}
      </article>
    ),
    Chart: ({ props }) => {
      const values = Array.isArray(props.values)
        ? props.values.filter((value): value is number => typeof value === 'number')
        : [];
      const width = 280;
      const height = 90;
      const min = values.length ? Math.min(...values) : 0;
      const max = values.length ? Math.max(...values) : 1;
      const range = max - min || 1;
      const points = values.map((value, index) => {
        const x = values.length === 1 ? width / 2 : (index / (values.length - 1)) * width;
        const y = height - ((value - min) / range) * (height - 16) - 8;
        return `${x},${y}`;
      }).join(' ');

      return (
        <div className="iot-chart">
          {props.title && <small>{props.title}</small>}
          {values.length > 1
            ? <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={props.title ?? 'Device history'}>
                <polyline points={points} fill="none" stroke="#1769aa" strokeWidth="3" />
              </svg>
            : <div className="iot-chart-empty">Waiting for history</div>}
        </div>
      );
    },
    Table: ({ props }) => {
      const rows = Array.isArray(props.rows)
        ? props.rows as Array<Record<string, unknown>>
        : [];
      return (
        <div className="table-wrap">
          {props.stale && <span className="stale">offline · cached data</span>}
          <table>
            <thead>
              <tr>{props.columns.map(column => <th key={column.key}>{column.title}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={String(row.id ?? index)}>
                  {props.columns.map(column => (
                    <td key={column.key}>
                      {String(row[column.key] ?? '—')}
                      {column.unit && row[column.key] !== undefined ? ` ${column.unit}` : ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    },
    SourceList: ({ props }) => {
      const sources = Array.isArray(props.sources)
        ? props.sources as Array<Record<string, unknown>>
        : [];
      return (
        <div className="iot-source-list">
          {sources.map((source, index) => (
            <article key={String(source.id ?? source.name ?? index)}>
              <strong>{String(source.name ?? 'Unknown source')}</strong>
              <div>{String(source.type ?? '—')}</div>
              <div>{String(source.status ?? 'unknown')} · {String(source.entityCount ?? source.entity_count ?? 0)} entities</div>
            </article>
          ))}
        </div>
      );
    },
    DeviceEditorForm: ({ props }) => {
      const { set, get } = useStateStore();
      const { execute } = useActions();
      const devices = Array.isArray(props.devices)
        ? props.devices as Array<Record<string, unknown>>
        : [];
      const editor = (get('/editor') ?? {}) as {
        id: string;
        temperature: string;
        status: string;
        message: string;
      };
      const selected = devices.find(device => String(device.id) === editor.id);

      function selectDevice(id: string) {
        const device = devices.find(item => String(item.id) === id);
        set('/editor', {
          id,
          temperature: device ? String(device.temperature ?? '') : '',
          status: device ? String(device.status ?? 'online') : 'online',
          message: '',
        });
      }

      async function save(event: FormEvent) {
        event.preventDefault();
        if (!editor.id) return;
        set('/editor', { ...editor, message: '' });
        try {
          await execute({
            action: 'save_device',
            params: {
              deviceId: editor.id,
              temperature: Number(editor.temperature),
              status: editor.status,
            },
          });
          set('/editor', { ...editor, message: 'Saved' });
        } catch {
          set('/editor', { ...editor, message: 'Save failed: server unavailable' });
        }
      }

      return (
        <form onSubmit={save} className="iot-editor">
          <label>
            Device
            <select value={editor.id} onChange={event => selectDevice(event.target.value)}>
              <option value="">Select...</option>
              {devices.map(device => (
                <option value={String(device.id)} key={String(device.id)}>
                  {String(device.name)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Temperature
            <input
              type="number"
              step="0.1"
              value={editor.temperature}
              disabled={!selected}
              onChange={event => set('/editor', { ...editor, temperature: event.target.value })}
            />
          </label>
          <label>
            Status
            <select
              value={editor.status}
              disabled={!selected}
              onChange={event => set('/editor', { ...editor, status: event.target.value })}
            >
              <option>online</option>
              <option>offline</option>
              <option>maintenance</option>
            </select>
          </label>
          <button disabled={!editor.id}>Save</button>
          <div role="status">{editor.message}</div>
        </form>
      );
    },
    EventsJournal: ({ props }) => {
      const events = Array.isArray(props.events)
        ? props.events as Array<Record<string, unknown>>
        : [];
      return (
        <ol className="iot-events">
          {events.map((event, index) => (
            <li key={String(event.eventId ?? index)}>
              <strong>{String(event.operation)}</strong>
              {' · '}
              {String(event.source)}/{String(event.entity)}
              {' · '}<code>{String(event.entityId)}</code>
              <div>
                {event.timestamp ? new Date(String(event.timestamp)).toLocaleString() : 'Unknown time'}
                {' · '}{JSON.stringify(event.data ?? {})}
              </div>
            </li>
          ))}
        </ol>
      );
    },
    ConnectionStatus: ({ props }) => (
      <div className="status">
        <span className={`dot ${props.connected ? 'ok' : 'bad'}`} />
        {props.connected ? 'Server and Kafka stream connected' : 'Offline'}
        <small>Last sync: {props.lastSync}</small>
      </div>
    ),
  },
  actions: {
    increase_temperature: params => executeAction('increase_temperature', params),
    decrease_temperature: params => executeAction('decrease_temperature', params),
    change_mode: params => executeAction('change_mode', params),
    refresh_device: params => executeAction('refresh_device', params),
    enable_device: params => executeAction('enable_device', params),
    disable_device: params => executeAction('disable_device', params),
    save_device: async params => {
      if (!params) throw new Error('Save parameters are required');
      const deviceId = typeof params.deviceId === 'string' ? params.deviceId : '';
      if (!deviceId) throw new Error('Device id is required');
      const response = await fetch(`${api}/api/demo/devices/${encodeURIComponent(deviceId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          temperature: params.temperature,
          status: params.status,
        }),
      });
      if (!response.ok) throw new Error(`Save failed: ${response.status}`);
    },
  },
});

export const iotActionHandlers = iotRegistry.handlers(() => undefined, () => ({}));
