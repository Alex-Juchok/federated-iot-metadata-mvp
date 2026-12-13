import { useEffect,useState } from 'react';
import { type EventRecord } from '../db';
import { iotDataRuntime } from '../json-render/dataRuntime';
export default function EventsJournal(){
 const [events,setEvents]=useState<EventRecord[]>([]);
 useEffect(()=>{void iotDataRuntime.start();return iotDataRuntime.subscribe(snapshot=>setEvents(snapshot.events))},[]);
 return <section><h2>Events journal</h2><ol>{events.map(e=><li key={e.eventId}><strong>{e.operation}</strong> · {e.source}/{e.entity} · <code>{e.entityId}</code><div>{new Date(e.timestamp).toLocaleString()} · {JSON.stringify(e.data)}</div></li>)}</ol></section>;
}
