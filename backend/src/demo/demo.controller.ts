import { BadRequestException, Body, Controller, Param, Patch, Post, ServiceUnavailableException } from '@nestjs/common';
import { Client as PgClient } from 'pg';

@Controller('demo/devices')
export class DemoController {
  private pg = new PgClient({ connectionString: process.env.DEVICES_DATABASE_URL });
  private readonly actions = new Set([
    'increase_temperature',
    'decrease_temperature',
    'change_mode',
    'refresh_device',
    'enable_device',
    'disable_device',
  ]);

  constructor() { this.pg.connect().catch(() => undefined); }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: {
    name?: string;
    type?: string;
    locationId?: number;
    temperature?: number;
    status?: string;
  }) {
    if (body.name !== undefined && (!body.name.trim() || body.name.length > 128)) {
      throw new BadRequestException('name must contain 1 to 128 characters');
    }
    if (body.type !== undefined && (!body.type.trim() || body.type.length > 64)) {
      throw new BadRequestException('type must contain 1 to 64 characters');
    }
    if (body.locationId !== undefined && (!Number.isInteger(body.locationId) || body.locationId <= 0)) {
      throw new BadRequestException('locationId must be a positive integer');
    }
    if (body.temperature !== undefined && (typeof body.temperature !== 'number' || body.temperature < -100 || body.temperature > 100)) {
      throw new BadRequestException('temperature must be a number between -100 and 100');
    }
    if (body.status !== undefined && !['online', 'offline', 'maintenance'].includes(body.status)) {
      throw new BadRequestException('status must be online, offline, or maintenance');
    }
    try {
      const result = await this.pg.query(
        `UPDATE devices SET device_name=COALESCE($2,device_name), device_type=COALESCE($3,device_type),
           temperature=COALESCE($4,temperature), status=COALESCE($5,status),
           location_id=COALESCE($6,location_id), updated_at=NOW()
         WHERE id=$1::uuid RETURNING id,device_name,device_type,location_id,temperature,status,updated_at`,
        [
          id,
          body.name?.trim() ?? null,
          body.type?.trim() ?? null,
          body.temperature ?? null,
          body.status ?? null,
          body.locationId ?? null,
        ]);
      if (!result.rowCount) throw new ServiceUnavailableException('Device not found');
      return result.rows[0];
    } catch (error: any) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException(`devices_db unavailable: ${error.message}`);
    }
  }

  @Post(':id/actions')
  async executeAction(@Param('id') id: string, @Body() body: { action?: string }) {
      if (!body.action || !this.actions.has(body.action)) {
        throw new ServiceUnavailableException('Action is not registered');
      }

      let temperature: number | null = null;
      let status: string | null = null;

      if (body.action === 'increase_temperature' || body.action === 'decrease_temperature') {
        const current = await this.pg.query(
          'SELECT temperature FROM devices WHERE id=$1::uuid',
          [id],
        );
        if (!current.rowCount) throw new ServiceUnavailableException('Device not found');
        const delta = body.action === 'increase_temperature' ? 1 : -1;
        temperature = Number(current.rows[0].temperature) + delta;
        if (temperature < -100 || temperature > 100) {
          throw new ServiceUnavailableException('temperature must be a number between -100 and 100');
        }
      } else if (body.action === 'enable_device') {
        status = 'online';
      } else if (body.action === 'disable_device') {
        status = 'offline';
      } else if (body.action === 'change_mode') {
        status = 'maintenance';
      } else if (body.action === 'refresh_device') {
        return { id, action: body.action, refreshed: true };
      }

      try {
        const result = await this.pg.query(
          `UPDATE devices SET temperature=COALESCE($2,temperature), status=COALESCE($3,status), updated_at=NOW()
           WHERE id=$1::uuid RETURNING id,device_name,device_type,location_id,temperature,status,updated_at`,
          [id, temperature, status],
        );
        if (!result.rowCount) throw new ServiceUnavailableException('Device not found');
        return { id, action: body.action, device: result.rows[0] };
      } catch (error: any) {
        if (error instanceof ServiceUnavailableException) throw error;
        throw new ServiceUnavailableException(`devices_db unavailable: ${error.message}`);
      }
  }
}
