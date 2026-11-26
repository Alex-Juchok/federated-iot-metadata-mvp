import Dexie, { type Table } from 'dexie';

export interface Device { id:string; name:string; type:string; locationId:number; room:string; building:string; temperature:number; status:string; updatedAt:string }
export interface EventRecord { eventId:string; source:string; entity:string; operation:string; entityId:string; timestamp:string; data:Record<string,unknown> }

class IotDatabase extends Dexie {
  devices!: Table<Device,string>;
  events!: Table<EventRecord,string>;
  meta!: Table<{key:string; value:string},string>;
  constructor() {
    super('iotMetadataMvp');
    this.version(1).stores({ devices:'id', events:'eventId,timestamp', meta:'key' });
  }
}
export const db = new IotDatabase();
