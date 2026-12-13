import { io, type Socket } from 'socket.io-client';
import { db, type Device, type EventRecord } from '../db';

export type IotDataSnapshot = {
  devices: Device[];
  events: EventRecord[];
};

const api = (import.meta.env.PUBLIC_API_URL as string | undefined) ?? 'http://localhost:3000';

class IotDataRuntime {
  private socket?: Socket;
  private devices: Device[] = [];
  private events: EventRecord[] = [];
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

    await this.refreshDevices();
    await this.refreshEvents();

    this.socket = io(api, { transports: ['websocket', 'polling'] });
    this.socket.on('metadata.event', (event: EventRecord) => {
      void this.handleEvent(event);
    });
  }

  subscribe(listener: (snapshot: IotDataSnapshot) => void) {
    this.listeners.add(listener);
    listener({ devices: this.devices, events: this.events });
    return () => this.listeners.delete(listener);
  }

  getSnapshot() {
    return { devices: this.devices, events: this.events };
  }

  async refreshDevices() {
    try {
      const response = await fetch(`${api}/api/metadata/devices`);
      if (!response.ok) throw new Error(`REST devices failed: ${response.status}`);
      const devices = await response.json() as Device[];
      await db.devices.clear();
      await db.devices.bulkPut(devices);
      await db.meta.put({ key: 'lastSync', value: new Date().toISOString() });
      this.devices = devices;
      window.dispatchEvent(new CustomEvent('devices-updated', { detail: devices }));
      this.notify();
    } catch {
      // Cached IndexedDB data remains available.
    }
  }

  async refreshEvents() {
    try {
      const response = await fetch(`${api}/api/events`);
      if (!response.ok) throw new Error(`REST events failed: ${response.status}`);
      const events = await response.json() as EventRecord[];
      for (const event of events) await db.events.put(event);
      this.events = events;
      this.notify();
    } catch {
      // Cached IndexedDB data remains available.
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
    const snapshot = { devices: this.devices, events: this.events };
    for (const listener of this.listeners) listener(snapshot);
  }

  stop() {
    this.socket?.close();
    this.socket = undefined;
  }
}

export const iotDataRuntime = new IotDataRuntime();
