import { useEffect,useState } from 'react';
import { db } from '../db';
const api = 'http://localhost:3000';
export default function SourcesPanel(){
 const [sources,setSources]=useState<any[]>([]);
 useEffect(()=>{fetch(api+'/api/metadata/sources').then(r=>r.json()).then(setSources).catch(()=>setSources([{name:'Sources unavailable',type:'—',status:'offline',entity_count:0}]))},[]);
 return <section><h2>Sources</h2>{sources.map((s,i)=><article key={i}><strong>{s.name}</strong><div>{s.type}</div><div>{s.status} · {s.entity_count ?? 0} entities</div></article>)}</section>;
}
