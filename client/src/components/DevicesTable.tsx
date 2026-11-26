import { useEffect,useState } from 'react';
import { io } from 'socket.io-client';
import { db, type Device } from '../db';
const api='http://localhost:3000';
export default function DevicesTable(){
 const [devices,setDevices]=useState<Device[]>([]);
 const [online,setOnline]=useState(true);
 useEffect(()=>{
  db.devices.toArray().then(cached=>{if(cached.length)setDevices(cached);});
  const sync=()=>fetch(api+'/api/metadata/devices').then(r=>r.ok?r.json():Promise.reject()).then(async rows=>{
   await db.devices.clear(); await db.devices.bulkPut(rows); await db.meta.put({key:'lastSync',value:new Date().toISOString()});
   setDevices(rows); setOnline(true); window.dispatchEvent(new CustomEvent('devices-updated',{detail:rows}));
  }).catch(()=>setOnline(false));
  sync();
  const socket=io(api,{transports:['websocket','polling']});
  socket.on('metadata.event',(event:any)=>{
   if(event.entity==='Device' && event.operation!=='DELETE'){
    db.devices.get(event.entityId).then(async old=>{
     if(old){
      const changed={...old};
      if(event.data.temperature!==undefined) changed.temperature=Number(event.data.temperature);
      if(event.data.status!==undefined) changed.status=String(event.data.status);
      await db.devices.put(changed); setDevices(list=>list.map(d=>d.id===changed.id?changed:d));
     }
    });
   }
  });
  return ()=>{socket.close()};
 },[]);
 return <section><h2>Devices {!online&&<span className="stale">offline · cached data</span>}</h2><div className="table-wrap"><table><thead><tr><th>Name</th><th>Type</th><th>Building</th><th>Room</th><th>Temperature</th><th>Status</th></tr></thead><tbody>{devices.map(d=><tr key={d.id}><td>{d.name}</td><td>{d.type}</td><td>{d.building}</td><td>{d.room}</td><td>{d.temperature} °C</td><td>{d.status}</td></tr>)}</tbody></table></div></section>;
}
