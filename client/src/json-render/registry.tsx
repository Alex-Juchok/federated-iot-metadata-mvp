import { defineRegistry } from '@json-render/react';
import { iotCatalog } from './catalog';

const api = (import.meta.env.PUBLIC_API_URL as string | undefined) ?? 'http://localhost:3000';

async function executeAction(action: string, params: Record<string, unknown>) {
  const deviceId = typeof params.deviceId === 'string' ? params.deviceId : '';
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
  },
  actions: {
    increase_temperature: params => executeAction('increase_temperature', params),
    decrease_temperature: params => executeAction('decrease_temperature', params),
    change_mode: params => executeAction('change_mode', params),
    refresh_device: params => executeAction('refresh_device', params),
    enable_device: params => executeAction('enable_device', params),
    disable_device: params => executeAction('disable_device', params),
  },
});
