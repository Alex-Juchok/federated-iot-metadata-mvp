import type { FormEvent } from 'react';
import { defineRegistry, useActions, useBoundProp, useStateStore } from '@json-render/react';
import { iotCatalog } from './catalog';
import { iotDataRuntime } from './dataRuntime';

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
        {props.value === null || props.value === undefined
          ? 'Unavailable'
          : typeof props.value === 'object' ? JSON.stringify(props.value) : String(props.value)}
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
          <span className={`dot ${isOnline ? 'ok' : status === 'offline' ? 'bad' : 'unknown'}`} />
          {status}
        </span>
      );
    },
    Button: ({ props, emit }) => {
      const { set } = useStateStore();
      return (
        <button
          type={props.type === 'submit' ? 'submit' : 'button'}
          className={props.variant}
          onClick={event => {
            const form = event.currentTarget.form;
            if (props.type === 'submit' && form && !form.reportValidity()) {
              const errorPath = form.dataset.errorPath;
              if (errorPath) set(errorPath, 'Please correct the required or invalid fields.');
              event.preventDefault();
              return;
            }
            if (props.type === 'submit' && form?.dataset.errorPath) set(form.dataset.errorPath, '');
            emit('press');
          }}
        >
          {props.label}
        </button>
      );
    },
    TableHead: ({ children }) => <thead>{children}</thead>,
    TableBody: ({ children }) => <tbody>{children}</tbody>,
    TableRow: ({ props, children }) => <tr className={props.variant}>{children}</tr>,
    TableCell: ({ props, children }) => props.header
      ? <th className={props.variant}>{children}</th>
      : <td className={props.variant}>{children}</td>,
    Form: ({ props, children }) => (
      <form
        className={props.variant}
        data-error-path={props.errorPath}
        onSubmit={(event: FormEvent) => event.preventDefault()}
      >
        {children}
      </form>
    ),
    Field: ({ props, children }) => props.variant === 'group'
      ? <fieldset className="iot-field-group"><legend>{props.label}</legend>{children}</fieldset>
      : <label className="iot-field">{props.label}{children}</label>,
    Input: ({ props, bindings }) => {
      const [value, setValue] = useBoundProp<unknown>(props.value, bindings?.value);
      return (
        <input
          type="text"
          className={props.variant}
          value={value === undefined || value === null ? '' : String(value)}
          placeholder={props.placeholder}
          required={props.required}
          onChange={event => setValue(event.currentTarget.value)}
        />
      );
    },
    NumberInput: ({ props, bindings }) => {
      const [value, setValue] = useBoundProp<unknown>(props.value, bindings?.value);
      return (
        <input
          type="number"
          className={props.variant}
          value={value === undefined || value === null ? '' : String(value)}
          placeholder={props.placeholder}
          required={props.required}
          min={props.min}
          max={props.max}
          step={props.step}
          onChange={event => setValue(event.currentTarget.value === '' ? '' : Number(event.currentTarget.value))}
        />
      );
    },
    Select: ({ props, bindings }) => {
      const [value, setValue] = useBoundProp<unknown>(props.value, bindings?.value);
      const { get, set } = useStateStore();
      const options = Array.isArray(props.options) ? props.options : [];
      const optionValue = typeof props.optionsValue === 'string' ? props.optionsValue : 'value';
      const optionLabel = typeof props.optionsLabel === 'string' ? props.optionsLabel : 'label';
      const populate = props.populate && typeof props.populate === 'object'
        ? props.populate as { fields?: Record<string, string>; originalPath?: string }
        : undefined;
      const derive = props.derive && typeof props.derive === 'object'
        ? props.derive as {
          sourcePath: string;
          valueField: string;
          matchFields: Record<string, string>;
          outputField: string;
          targetPath: string;
          filterOptions?: boolean;
        }
        : undefined;
      const availableOptions = derive?.filterOptions
        ? options.filter(option => {
          if (!option || typeof option !== 'object') return false;
          const record = option as Record<string, unknown>;
          const rows = get(derive.sourcePath);
          if (!Array.isArray(rows)) return false;
          return rows.some(row => {
            if (!row || typeof row !== 'object') return false;
            const source = row as Record<string, unknown>;
            return String(source[derive.valueField]) === String(record[optionValue]) &&
              Object.entries(derive.matchFields).every(([field, path]) =>
                String(source[field]) === String(get(path) ?? ''),
              );
          });
        })
        : options;

      function onChange(nextValue: string) {
        setValue(nextValue);
        const selected = options.find(option =>
          option !== null &&
          typeof option === 'object' &&
          String((option as Record<string, unknown>)[optionValue]) === nextValue,
        );
        if (selected && typeof selected === 'object' && !Array.isArray(selected)) {
          const item = selected as Record<string, unknown>;
          for (const [field, path] of Object.entries(populate?.fields ?? {})) {
            set(path, item[field] ?? '');
          }
          if (populate?.originalPath) set(populate.originalPath, item);
        }
        if (derive) {
          const rows = get(derive.sourcePath);
          if (!Array.isArray(rows)) return;
          const match = rows.find(row => {
            if (!row || typeof row !== 'object') return false;
            const record = row as Record<string, unknown>;
            return String(record[derive.valueField]) === nextValue &&
              Object.entries(derive.matchFields).every(([field, path]) =>
                String(record[field]) === String(get(path) ?? ''),
              );
          });
          if (match && typeof match === 'object') {
            set(derive.targetPath, (match as Record<string, unknown>)[derive.outputField]);
          } else {
            set(derive.targetPath, null);
          }
        }
      }

      return (
        <select
          className={props.variant}
          value={value === undefined || value === null ? '' : String(value)}
          required={props.required}
          onChange={event => onChange(event.currentTarget.value)}
        >
          {props.placeholder && <option value="">{props.placeholder}</option>}
          {availableOptions.map((option, index) => {
            const record: Record<string, unknown> = option !== null && typeof option === 'object'
              ? option as Record<string, unknown>
              : { value: option, label: option };
            const optionKey = record[optionValue] ?? index;
            return (
              <option key={String(optionKey)} value={String(record[optionValue] ?? '')}>
                {String(record[optionLabel] ?? record[optionValue] ?? '')}
              </option>
            );
          })}
        </select>
      );
    },
    Checkbox: ({ props, bindings }) => {
      const [value, setValue] = useBoundProp<unknown>(props.value, bindings?.value);
      return (
        <label className="iot-checkbox">
          <input
            type="checkbox"
            checked={Boolean(value)}
            required={props.required}
            onChange={event => setValue(event.currentTarget.checked)}
          />
          {props.label}
        </label>
      );
    },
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
    Table: ({ props, children }) => {
      if (!Array.isArray(props.columns) || !Array.isArray(props.rows)) {
        return <table className={props.variant}>{children}</table>;
      }
      const columns = props.columns as Array<{ key: string; title: string; unit?: string }>;
      const rows = Array.isArray(props.rows)
        ? props.rows as Array<Record<string, unknown>>
        : [];
      return (
        <div className="table-wrap">
          {props.stale && <span className="stale">offline · cached data</span>}
          <table>
            <thead>
              <tr>{columns.map(column => <th key={column.key}>{column.title}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={String(row.id ?? index)}>
                  {columns.map(column => (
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
          name: params.name,
          type: params.type,
          locationId: params.locationId,
        }),
      });
      if (!response.ok) throw new Error(`Save failed: ${response.status}`);
    },
    refresh_sources: async () => iotDataRuntime.refreshSources(),
    refresh_events: async () => iotDataRuntime.refreshEvents(),
    cancel_device_edit: async () => undefined,
  },
});

export const iotActionHandlers = iotRegistry.handlers(() => undefined, () => ({}));
