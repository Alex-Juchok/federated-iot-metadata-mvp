import { io, type Socket } from 'socket.io-client';
import { db, type Device, type EventRecord } from '../db';

export type IotDataSnapshot = {
  devices: Device[];
  events: EventRecord[];
  sources: Array<Record<string, unknown>>;
  connected: boolean;
  lastSync: string;
  apiStatus: string;
  queryStatus: string;
};

const api = (import.meta.env.PUBLIC_API_URL as string | undefined) ?? 'http://localhost:3000';

class IotDataRuntime {
  private socket?: Socket;
  private devices: Device[] = [];
  private events: EventRecord[] = [];
  private sources: Array<Record<string, unknown>> = [];
  private connected = false;
  private lastSync = 'never';
  private apiStatus = 'Not reported';
  private queryStatus = 'Not reported';
  private listeners = new Set<(snapshot: IotDataSnapshot) => void>();
  private started = false;

  async start() {
    if (this.started) return;
    this.started = true;

    db.devices.toArray().then(devices => {
      if (devices.length) {
        this.devices = devices;
        this.notify();
      }
    });
    db.events.orderBy('timestamp').reverse().limit(100).toArray().then(events => {
      this.events = events;
      this.notify();
    });
    db.meta.get('lastSync').then(meta => {
      if (meta) {
        this.lastSync = meta.value;
        this.notify();
      }
    });

    await this.refreshDevices();
    await this.refreshEvents();
    await this.refreshSources();

    this.socket = io(api, { transports: ['websocket', 'polling'] });
    this.socket.on('connect', () => {
      this.connected = true;
      this.notify();
    });
    this.socket.on('disconnect', () => {
      this.connected = false;
      this.notify();
    });
    this.socket.on('metadata.event', (event: EventRecord) => {
      void this.handleEvent(event);
    });
  }

  subscribe(listener: (snapshot: IotDataSnapshot) => void) {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot() {
    return {
      devices: this.devices,
      events: this.events,
      sources: this.sources,
      connected: this.connected,
      lastSync: this.lastSync,
      apiStatus: this.apiStatus,
      queryStatus: this.queryStatus,
    };
  }

  async refreshDevices() {
    try {
      const response = await fetch(`${api}/api/metadata/devices`);
      if (!response.ok) throw new Error(`REST devices failed: ${response.status}`);
      const devices = await response.json() as Device[];
      this.apiStatus = 'online';
      this.queryStatus = 'online';
      await db.devices.clear();
      await db.devices.bulkPut(devices);
      await db.meta.put({ key: 'lastSync', value: new Date().toISOString() });
      this.lastSync = new Date().toISOString();
      this.devices = devices;
      window.dispatchEvent(new CustomEvent('devices-updated', { detail: devices }));
      this.notify();
    } catch {
      this.apiStatus = 'offline';
      this.queryStatus = 'Not reported';
      this.notify();
      // Cached IndexedDB data remains available.
    }
  }

  async refreshEvents() {
    try {
      const response = await fetch(`${api}/api/events`);
      if (!response.ok) throw new Error(`REST events failed: ${response.status}`);
      const events = await response.json() as EventRecord[];
      this.apiStatus = 'online';
      for (const event of events) await db.events.put(event);
      this.events = events;
      this.notify();
    } catch {
      this.apiStatus = 'offline';
      this.notify();
      // Cached IndexedDB data remains available.
    }
  }

  async refreshSources() {
    try {
      const response = await fetch(`${api}/api/metadata/sources`);
      if (!response.ok) throw new Error(`REST sources failed: ${response.status}`);
      this.sources = await response.json() as Array<Record<string, unknown>>;
      this.apiStatus = 'online';
      this.notify();
    } catch {
      this.apiStatus = 'offline';
      this.notify();
    }
  }

  private async handleEvent(event: EventRecord) {
    if (await db.events.get(event.eventId)) return;
    await db.events.put(event);
    this.events = [event, ...this.events]
      .filter((item, index, list) => list.findIndex(other => other.eventId === item.eventId) === index)
      .slice(0, 100);

    if (event.entity === 'Device' && event.operation !== 'DELETE') {
      const old = await db.devices.get(event.entityId);
      if (old) {
        const changed = { ...old };
        if (event.data.temperature !== undefined) changed.temperature = Number(event.data.temperature);
        if (event.data.status !== undefined) changed.status = String(event.data.status);
        changed.updatedAt = event.timestamp;
        await db.devices.put(changed);
        this.devices = this.devices.map(device => device.id === changed.id ? changed : device);
        window.dispatchEvent(new CustomEvent('devices-updated', { detail: this.devices }));
      } else {
        await this.refreshDevices();
      }
    }
    this.notify();
  }

  private notify() {
    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) listener(snapshot);
  }

  stop() {
    this.socket?.close();
    this.socket = undefined;
  }
}

export const iotDataRuntime = new IotDataRuntime();
