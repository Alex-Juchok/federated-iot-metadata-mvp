import { useEffect,useState } from 'react';
import { db,type Device } from '../db';
const api='http://localhost:3000';
export default function DeviceEditor(){
 const [devices,setDevices]=useState<Device[]>([]);
 const [id,setId]=useState('');
 const [temperature,setTemperature]=useState('');
 const [status,setStatus]=useState('online');
 const [message,setMessage]=useState('');
 useEffect(()=>{db.devices.toArray().then(setDevices);const h=(e:any)=>setDevices(e.detail);window.addEventListener('devices-updated',h);return()=>window.removeEventListener('devices-updated',h)},[]);
 useEffect(()=>{const d=devices.find(x=>x.id===id);if(d){setTemperature(String(d.temperature));setStatus(d.status)}},[id,devices]);
 async function save(e:any){e.preventDefault();setMessage('');try{const r=await fetch(api+'/api/demo/devices/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({temperature:Number(temperature),status})});if(!r.ok)throw new Error(await r.text());setMessage('Saved');}catch(err:any){setMessage('Save failed: server unavailable')}}
 return <section><h2>Device editor</h2><form onSubmit={save}><label>Device<select value={id} onChange={e=>setId(e.target.value)}><option value="">Select...</option>{devices.map(d=><option value={d.id} key={d.id}>{d.name}</option>)}</select></label><label>Temperature<input type="number" step="0.1" value={temperature} onChange={e=>setTemperature(e.target.value)} /></label><label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option>online</option><option>offline</option><option>maintenance</option></select></label><button disabled={!id}>Save</button><div role="status">{message}</div></form></section>;
}
