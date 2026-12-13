import { Controller, Get, HttpException, HttpStatus, Param } from '@nestjs/common';
import { MetadataService } from './metadata.service';

@Controller('metadata')
export class MetadataController {
  constructor(private readonly metadata: MetadataService) {}

  @Get('sources')
  async sources() {
    try { return await this.metadata.listSources(); }
    catch (error: any) { throw new HttpException(error.message, HttpStatus.SERVICE_UNAVAILABLE); }
  }

  @Get('devices')
  async devices() {
    try { return await this.metadata.devices(); }
    catch (error: any) { throw new HttpException({ message: 'Federated metadata unavailable', detail: error.message }, HttpStatus.SERVICE_UNAVAILABLE); }
  }

  @Get('devices/:id')
  async device(@Param('id') id: string) {
    try { return await this.metadata.device(id); }
    catch (error: any) { throw new HttpException(error.message, error.message === 'Device not found' ? HttpStatus.NOT_FOUND : HttpStatus.SERVICE_UNAVAILABLE); }
  }

  @Get('ui/:id')
  async uiManifest(@Param('id') id: string) {
    try { return await this.metadata.uiManifest(id); }
    catch (error: any) {
      throw new HttpException(error.message, error.message === 'UI manifest not found' ? HttpStatus.NOT_FOUND : HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  @Get('applications/:id/manifest')
  applicationManifest(@Param('id') id: string) {
    return this.metadata.applicationManifest(id);
  }
}
