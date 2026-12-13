import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Client as PgClient } from 'pg';
import Ajv from 'ajv';

@Injectable()
export class MetadataService implements OnModuleDestroy {
  private pg: PgClient;
  private ajv = new Ajv({ allErrors: true });

  constructor() {
    this.pg = new PgClient({ connectionString: process.env.METADATA_DATABASE_URL });
    this.pg.connect().catch(() => undefined);
  }

  async onModuleDestroy() { await this.pg.end(); }

  async listSources() {
    const result = await this.pg.query(`
      SELECT id, source_name AS "name", source_type AS "type", status, entity_count,
             connection_settings AS "connectionSettings"
      FROM metadata_sources ORDER BY source_name`);
    return result.rows;
  }

  async getMappings() {
    const result = await this.pg.query('SELECT source_id, entity_name, mapping_rules, json_schema FROM entity_mappings');
    return result.rows;
  }

  private async trinoQuery(sql: string): Promise<any[]> {
    const response = await fetch(`${process.env.TRINO_URL}/v1/statement`, {
      method: 'POST',
      headers: { 'X-Trino-User': 'gateway', 'X-Trino-Catalog': 'devices', 'X-Trino-Schema': 'public', 'Content-Type': 'text/plain' },
      body: sql,
    });
    if (!response.ok) throw new Error(`Trino unavailable: ${response.status} ${await response.text()}`);
    let body: any = await response.json();
    let columns = body.columns ?? [];
    let rows: any[] = body.data ?? [];
    while (body.nextUri) {
      const next = await fetch(body.nextUri);
      if (!next.ok) throw new Error(`Trino query failed: ${next.status}`);
      body = await next.json();
      if (body.columns) columns = body.columns;
      if (body.data) rows = rows.concat(body.data);
    }
    const normalized = rows.map(row => Object.fromEntries(columns.map((c: any, i: number) => [c.name, row[i]])));
    return normalized;
  }

  async devices() {
    const mappings = await this.getMappings();
    const mapping = mappings.find((m: any) => m.entity_name === 'Device')?.mapping_rules;
    const schema = mappings.find((m: any) => m.entity_name === 'Device')?.json_schema;
    const validate = schema ? this.ajv.compile(schema) : null;
    const sql = `SELECT d.id, d.device_name, d.device_type, d.location_id,
      d.temperature, d.status, d.updated_at,
      r.room_name, b.building_name
      FROM devices.public.devices d
      LEFT JOIN locations.public.locations l ON CAST(d.location_id AS INTEGER) = l.location_id
      LEFT JOIN locations.public.rooms r ON l.room_id = r.id
      LEFT JOIN locations.public.buildings b ON r.building_id = b.id`;
    const rows = await this.trinoQuery(sql);
    return rows.map((row: any) => {
      const get = (key: string) => {
        if (row[key] !== undefined) return row[key];
        const entry = Object.entries(row).find(([name]) => name.toLowerCase() === key.toLowerCase());
        return entry?.[1];
      };
      const result = {
        id: String(get(mapping?.id ?? 'id') ?? ''),
        name: String(get(mapping?.name ?? 'device_name') ?? ''),
        type: String(get(mapping?.type ?? 'device_type') ?? ''),
        locationId: Number(get(mapping?.locationId ?? 'location_id') ?? 0),
        room: get('room_name') ?? 'Unknown',
        building: get('building_name') ?? 'Unknown',
        temperature: Number(get(mapping?.temperature ?? 'temperature') ?? 0),
        status: String(get(mapping?.status ?? 'status') ?? 'unknown'),
        updatedAt: get(mapping?.updatedAt ?? 'updated_at'),
      };
      if (validate && !validate(result)) throw new Error(`Schema mapping validation failed: ${JSON.stringify(validate.errors)}`);
      return result;
    });
  }

  async device(id: string) {
    const escaped = id.replace(/'/g, "''");
    const devices = await this.devices();
    const device = devices.find(d => d.id === escaped);
    if (!device) throw new Error('Device not found');
    return device;
  }

  async uiManifest(id: string) {
    const escaped = id.replace(/'/g, "''");
    const result = await this.pg.query(
      'SELECT id, title, manifest FROM ui_manifests WHERE id=$1',
      [escaped],
    );
    if (!result.rows[0]) throw new Error('UI manifest not found');
    return result.rows[0];
  }
}
