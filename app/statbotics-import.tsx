'use client';
import {useState,useRef,useEffect} from 'react';
import {rpc,errorMessage} from './supabase';
import {importProfile,type ImportedTeam} from './statbotics-import-model';
import type {ScoutProfile} from './match-predictor';
type Event={key:string;name:string;country:string;state:string};
type Scope={season:number;event:string};
const fmt=(n:number|null)=>n===null?'—':n.toLocaleString('pt-BR',{maximumFractionDigits:2});
export function StatboticsImport({scope,profiles,disabled,onBusy,onImported}:{scope:Scope;profiles:ScoutProfile[];disabled:boolean;onBusy:(v:boolean)=>void;onImported:(rows:ScoutProfile[])=>void}){
 const [team,T]=useState(''),[event,E]=useState(''),[events,EV]=useState<Event[]>([]),[search,Q]=useState(''),[rows,R]=useState<ImportedTeam[]>([]),[chosen,C]=useState<number[]>([]),[message,M]=useState(''),[working,W]=useState(false);
 const lock=useRef(false),alive=useRef(true);useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 const existing=new Set(profiles.map(p=>p.team)),eligible=rows.filter(p=>p.available&&!existing.has(p.team)),selected=eligible.filter(p=>chosen.includes(p.team));
 async function fetchData(kind:'events'|'teams'){
  if(lock.current||disabled)return;if(kind==='teams'&&!event&&!team.trim()){M('Informe o número FRC ou escolha um torneio.');return}
  lock.current=true;W(true);onBusy(true);M('');
  if(kind==='teams'){R([]);C([])}
  try{const params=new URLSearchParams({kind,year:String(scope.season)});if(kind==='teams'){if(event)params.set('event',event);if(team.trim())params.set('team',team.trim())}
   const res=await fetch('/api/scouting/statbotics?'+params.toString(),{signal:AbortSignal.timeout(20000)}),body=await res.json();if(!res.ok)throw Error(body.error||'Consulta indisponível.');
   if(!alive.current)return;
   if(kind==='events'){EV(body.events||[]);M(body.events?.length?body.events.length+' eventos encontrados.':'Nenhum evento disponível para esta temporada.')}
   else {const found:ImportedTeam[]=body.teams||[];R(found);C(found.filter(p=>p.available&&!existing.has(p.team)).map(p=>p.team));M(found.length?found.length+' equipes encontradas. Revise a prévia antes de importar.':'Nenhuma equipe disponível nesta consulta.')}
  }catch(e){if(alive.current)M(errorMessage(e))}finally{lock.current=false;onBusy(false);if(alive.current)W(false)}
 }
 async function save(){if(lock.current||disabled||!selected.length)return;if(!confirm('Importar '+selected.length+' perfis do Statbotics na base '+scope.season+' · '+scope.event+'? Perfis existentes serão mantidos.'))return;
  lock.current=true;W(true);onBusy(true);const saved:ScoutProfile[]=[],failed:string[]=[];const at=new Date().toISOString();
  try{for(let i=0;i<selected.length;i++){const p=selected[i];if(alive.current)M('Importando '+(i+1)+' de '+selected.length+' · #'+p.team);
    try{const s=await rpc<ScoutProfile>('sharks_scout_save',{p_season:scope.season,p_event:scope.event,p_team:p.team,p_revision:null,p_profile:importProfile(p,at)});saved.push(s)}catch(e){failed.push('#'+p.team+': '+errorMessage(e))}
   }if(alive.current){onImported(saved);C([]);M(saved.length+' perfis importados.'+(failed.length?' '+failed.length+' não importados: '+failed.slice(0,5).join(' · '):''))}
  }finally{lock.current=false;onBusy(false);if(alive.current)W(false)}
 }
 const blocked=disabled||working;
 return <section className="statboticsImport"><div className="panelHead"><div><h3>Importar do Statbotics</h3><small>Dados da temporada {scope.season} · destino: {scope.event}</small></div><a href="https://www.statbotics.io/" target="_blank" rel="noreferrer">Statbotics ↗</a></div><div className="predictorBody">
 <div className="predictorGrid"><label>Número FRC (opcional)<input value={team} inputMode="numeric" placeholder="Ex.: 9199" disabled={blocked} onChange={e=>{T(e.target.value);R([]);C([])}}/></label><label>Código do evento (opcional)<input value={event} placeholder={scope.season+'...'} disabled={blocked} onChange={e=>{E(e.target.value.trim().toLowerCase());R([]);C([])}}/></label><button className="subtle" disabled={blocked} onClick={()=>void fetchData('events')}>Buscar torneios da temporada</button><button className="primary" disabled={blocked||(!team&&!event)} onClick={()=>void fetchData('teams')}>{working?'Consultando…':'Buscar equipes'}</button></div>
 {events.length>0&&<div className="predictorGrid"><label>Filtrar torneios<input value={search} disabled={blocked} onChange={e=>Q(e.target.value)} placeholder="Brasil, cidade ou nome"/></label><label>Selecionar torneio<select value={event} disabled={blocked} onChange={e=>{E(e.target.value);R([]);C([])}}><option value="">Dados da temporada</option>{events.filter(e=>e.key===event||[e.name,e.country,e.state,e.key].join(' ').toLowerCase().includes(search.toLowerCase())).map(e=><option key={e.key} value={e.key}>{e.name} · {e.country} ({e.key})</option>)}</select></label></div>}
 <p>Busque uma equipe pelo número ou deixe o número em branco e selecione um torneio para importar em lote. Use a mesma temporada e evento para comparar os robôs. O EPA por fase é uma estimativa, não scouting observado. Confiabilidade, defesa e penalidades não são importadas como dados reais.</p>{message&&<p className="predictorMessage" role="status">{message}</p>}
 {rows.length>0&&<><div className="predictorActions"><button disabled={blocked} onClick={()=>C(eligible.map(p=>p.team))}>Selecionar novas ({eligible.length})</button><button disabled={blocked} onClick={()=>C([])}>Limpar</button></div><div className="predictorTable"><table><thead><tr><th></th><th>Equipe</th><th>EPA</th><th>Auto</th><th>Teleop</th><th>Endgame</th><th>Partidas</th><th>Situação</th></tr></thead><tbody>{rows.map(p=><tr key={p.team}><td><input type="checkbox" aria-label={'Importar equipe '+p.team} checked={chosen.includes(p.team)&&p.available&&!existing.has(p.team)} disabled={blocked||!p.available||existing.has(p.team)} onChange={e=>C(old=>e.target.checked?[...old,p.team]:old.filter(n=>n!==p.team))}/></td><td>#{p.team} {p.name}</td><td>{fmt(p.epa)}</td><td>{fmt(p.auto)}</td><td>{fmt(p.teleop)}</td><td>{fmt(p.endgame)}</td><td>{p.samples}</td><td>{existing.has(p.team)?'Já cadastrada':!p.available?'EPA por fase indisponível/incompatível':'Disponível'}</td></tr>)}</tbody></table></div><button className="primary" disabled={blocked||!selected.length} onClick={()=>void save()}>Importar {selected.length} equipes selecionadas</button></>}
 </div></section>
}
