import { useEffect,useState } from 'react';
import { io } from 'socket.io-client';
import { db,type EventRecord } from '../db';
const api='http://localhost:3000';
export default function EventsJournal(){
 const [events,setEvents]=useState<EventRecord[]>([]);
 useEffect(()=>{db.events.orderBy('timestamp').reverse().limit(100).toArray().then(setEvents);const socket=io(api,{transports:['websocket','polling']});
 socket.on('metadata.event',async(event:EventRecord)=>{if(await db.events.get(event.eventId))return;await db.events.put(event);setEvents(list=>[event,...list].filter((x,i,a)=>a.findIndex(y=>y.eventId===x.eventId)===i).slice(0,100));});
 return()=>socket.close()},[]);
 return <section><h2>Events journal</h2><ol>{events.map(e=><li key={e.eventId}><strong>{e.operation}</strong> · {e.source}/{e.entity} · <code>{e.entityId}</code><div>{new Date(e.timestamp).toLocaleString()} · {JSON.stringify(e.data)}</div></li>)}</ol></section>;
}
