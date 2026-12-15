'use client';
import {areaLabel} from './model';
import type {Item} from './model';
export function validCadUrl(value?:string):boolean {
 if(!value?.trim())return false;
 try {const url=new URL(value.trim());return ['https:','http:'].includes(url.protocol)&&!!url.hostname&&!url.username&&!url.password;}catch{return false}
}
export function PersonSelect({items,name,personId,onChange,label='Responsável',disabled=false}:{items:Item[];name:string;personId?:string;onChange:(person:Item|null)=>void;label?:string;disabled?:boolean}){
 const people=items.filter(i=>i.section==='Pessoas'&&i.title.trim()).slice().sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'));
 const active=people.filter(i=>i.status!=='Inativo');
 const exact=people.filter(p=>p.title.trim().toLocaleLowerCase('pt-BR')===name.trim().toLocaleLowerCase('pt-BR'));
 const current=personId?people.find(p=>p.id===personId):exact.length===1?exact[0]:undefined;
 const value=current?.id||(name?'__legacy__':'');
 return <label className="personSelect">{label}<select value={value} disabled={disabled} onChange={e=>{if(e.target.value==='__legacy__')return;onChange(active.find(p=>p.id===e.target.value)||null)}}>
 <option value="">Sem responsável</option>
 {name&&!current&&<option value="__legacy__" disabled>{name} · registro anterior</option>}
 {current&&current.status==='Inativo'&&<option value={current.id} disabled>{current.title} · Inativo</option>}
 {active.map(p=><option value={p.id} key={p.id}>{p.title}{p.area?' · '+areaLabel(p.area):''}{p.personKind==='Técnico'||p.staffKind==='Técnico'?' · Técnico':''}</option>)}
 </select>{!active.length&&<small className="fieldHelp">Cadastre pessoas ativas na seção Pessoas para atribuir responsáveis.</small>}</label>
}
