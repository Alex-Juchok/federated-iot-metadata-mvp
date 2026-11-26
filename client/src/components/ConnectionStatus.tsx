import { useEffect,useState } from 'react';
import { io } from 'socket.io-client';
import { db } from '../db';
const api='http://localhost:3000';
export default function ConnectionStatus(){
 const [connected,setConnected]=useState(false);const [lastSync,setLastSync]=useState('never');
 useEffect(()=>{db.meta.get('lastSync').then(x=>x&&setLastSync(x.value));const socket=io(api,{transports:['websocket','polling']});socket.on('connect',()=>setConnected(true));socket.on('disconnect',()=>setConnected(false));return()=>socket.close()},[]);
 return <section className="status"><span className={connected?'dot ok':'dot bad'}></span>{connected?'Server and Kafka stream connected':'Offline'}<small>Last sync: {lastSync}</small></section>;
}
