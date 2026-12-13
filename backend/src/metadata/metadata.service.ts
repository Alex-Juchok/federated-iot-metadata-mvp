import { BadRequestException, Injectable, NotFoundException, OnModuleDestroy } from '@nestjs/common';
import { Client as PgClient } from 'pg';
import Ajv from 'ajv';
import { applicationManifestSchema } from './application-manifest.schema';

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

  async applicationManifest(id: string) {
    const result = await this.pg.query(`
      SELECT a.id, a.name, a.active_version AS version, m.manifest
      FROM applications a
      JOIN application_manifests m
        ON m.application_id = a.id AND m.version = a.active_version
      WHERE a.id = $1
    `, [id]);
    const row = result.rows[0];
    if (!row) throw new NotFoundException('Application manifest not found');

    const validate = this.ajv.compile(applicationManifestSchema);
    if (!validate(row.manifest)) {
      throw new BadRequestException({
        message: 'Stored application manifest is invalid',
        errors: validate.errors,
      });
    }

    const manifest = row.manifest as {
      application: { id: string; version: string };
      layouts: Array<{ id: string }>;
      pages: Array<{
        id: string;
        path: string;
        layout: string;
        sections: Array<{
          id: string;
          component: string;
          renderer: string;
          renderMode: string;
          manifestRef?: string;
        }>;
      }>;
    };
    if (manifest.application.id !== row.id || manifest.application.version !== row.version) {
      throw new BadRequestException('Application manifest identity or version does not match its active record');
    }
    const layoutIds = new Set(manifest.layouts.map(layout => layout.id));
    if (layoutIds.size !== manifest.layouts.length) {
      throw new BadRequestException('Application manifest contains duplicate layout ids');
    }
    const referencedWidgets = new Set<string>();
    const pagePaths = new Set<string>();
    const registrations: Record<string, { renderer: string; renderModes: string[]; requiresWidget: boolean }> = {
      StaticText: { renderer: 'astro', renderModes: ['static', 'server'], requiresWidget: false },
      SourcesPanel: { renderer: 'react', renderModes: ['island'], requiresWidget: true },
      DevicesTable: { renderer: 'react', renderModes: ['island'], requiresWidget: true },
      DeviceEditor: { renderer: 'react', renderModes: ['island'], requiresWidget: true },
      DynamicDeviceCard: { renderer: 'react', renderModes: ['island'], requiresWidget: true },
      EventsJournal: { renderer: 'react', renderModes: ['island'], requiresWidget: true },
      ConnectionStatus: { renderer: 'react', renderModes: ['island'], requiresWidget: true },
    };

    for (const page of manifest.pages) {
      if (pagePaths.has(page.path)) {
        throw new BadRequestException(`Duplicate application route: ${page.path}`);
      }
      pagePaths.add(page.path);
      if (!layoutIds.has(page.layout)) {
        throw new BadRequestException(`Page references unknown layout: ${page.layout}`);
      }
      const sectionIds = new Set<string>();
      for (const section of page.sections) {
        if (sectionIds.has(section.id)) {
          throw new BadRequestException(`Page ${page.id} contains duplicate section id: ${section.id}`);
        }
        sectionIds.add(section.id);
        const registration = registrations[section.component];
        if (!registration ||
            registration.renderer !== section.renderer ||
            !registration.renderModes.includes(section.renderMode)) {
          throw new BadRequestException(
            `Unsupported component registration: ${section.component} (${section.renderer}/${section.renderMode})`,
          );
        }
        if (registration.requiresWidget && !section.manifestRef) {
          throw new BadRequestException(`Component ${section.component} requires a widget manifest reference`);
        }
        if (section.manifestRef) referencedWidgets.add(section.manifestRef);
      }
    }

    if (referencedWidgets.size) {
      const widgetRows = await this.pg.query(
        'SELECT id FROM ui_manifests WHERE id = ANY($1::varchar[])',
        [[...referencedWidgets]],
      );
      const existing = new Set(widgetRows.rows.map(widget => widget.id));
      const missing = [...referencedWidgets].filter(widgetId => !existing.has(widgetId));
      if (missing.length) {
        throw new BadRequestException(`Unknown widget manifest references: ${missing.join(', ')}`);
      }
    }

    return {
      id: row.id,
      name: row.name,
      version: row.version,
      manifest,
    };
  }
}
