import { useEffect,useState } from 'react';
import { db, type Device } from '../db';
import { iotDataRuntime } from '../json-render/dataRuntime';
export default function DevicesTable(){
 const [devices,setDevices]=useState<Device[]>([]);
 const [online,setOnline]=useState(true);
 useEffect(()=>{
  void iotDataRuntime.start();
  const unsubscribe=iotDataRuntime.subscribe(snapshot=>{
   if(snapshot.devices.length)setDevices(snapshot.devices);
   setOnline(true);
  });
  db.meta.get('lastSync').then(meta=>{if(!meta)setOnline(false)});
  return unsubscribe;
 },[]);
 return <section><h2>Devices {!online&&<span className="stale">offline · cached data</span>}</h2><div className="table-wrap"><table><thead><tr><th>Name</th><th>Type</th><th>Building</th><th>Room</th><th>Temperature</th><th>Status</th></tr></thead><tbody>{devices.map(d=><tr key={d.id}><td>{d.name}</td><td>{d.type}</td><td>{d.building}</td><td>{d.room}</td><td>{d.temperature} °C</td><td>{d.status}</td></tr>)}</tbody></table></div></section>;
}
