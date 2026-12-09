'use client';
import {useEffect,useState,useRef} from 'react';
import {Clock3,Download,RefreshCw,ExternalLink} from 'lucide-react';
import {rpc,errorMessage} from './supabase';
type Person={id:string;email:string;open:boolean};
type Entry={id:string;user_id:string;email:string;entered_at:string;exited_at:string|null;entry_verified?:boolean;exit_verified?:boolean;seconds:number};
type Report={now:string;role:string;people:Person[];entries:Entry[]};
const localDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const format=(s:string)=>new Date(s).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
const duration=(n:number)=>{const m=Math.floor(Math.max(0,n)/60);return Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'min'};
const csvCell=(v:string)=>'"'+(/^[=+\-@\t\r]/.test(v)?'\''+v:v).replace(/"/g,'""')+'"';
export function Attendance(){
 const [start,S]=useState(()=>localDay().slice(0,7)+'-01'),[end,E]=useState(localDay),[report,R]=useState<Report|null>(null),[person,P]=useState(''),[error,Err]=useState(''),[busy,B]=useState(false);
 const seq=useRef(0);
 async function load(){const id=++seq.current;if(!start||!end||end<start){R(null);Err('Informe um período válido.');B(false);return}B(true);Err('');try{const result=await rpc<Report>('sharks_punch_report',{p_start:start,p_end:end});if(id===seq.current)R(result)}catch(e){if(id===seq.current){R(null);Err(errorMessage(e))}}finally{if(id===seq.current)B(false)}}
 useEffect(()=>{void load();const t=setInterval(()=>void load(),30000);return()=>{clearInterval(t);++seq.current}},[start,end]);
 const rows=(report?.entries||[]).filter(e=>!person||e.user_id===person);
 const roster=[...(report?.people||[])];for(const e of report?.entries||[])if(!roster.some(p=>p.id===e.user_id))roster.push({id:e.user_id,email:e.email,open:false});
 const visible=roster.filter(p=>!person||p.id===person);
 const total=rows.reduce((n,e)=>n+Number(e.seconds),0);
 function download(){const data=[['Conta','Entrada','Saída','Horas no período','Verificação'],...rows.map(e=>[e.email,format(e.entered_at),e.exited_at?format(e.exited_at):'Em aberto',duration(e.seconds),e.entry_verified&&(e.exited_at?e.exit_verified:true)?'Confirmado presencialmente':'Sem confirmação completa'])].map(r=>r.map(csvCell).join(';')).join('\r\n');const url=URL.createObjectURL(new Blob(['\ufeff'+data],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='sharks-ponto-'+start+'-'+end+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 return <div className="attendance"><section className="panel pointHero"><div><small>SHARKS #9199 · FREQUÊNCIA</small><h2>Cartão de ponto</h2><p>Acompanhe entradas, saídas e horas de dedicação ao RoboTeam.</p></div><a className="primary" href="https://sharks-ponto.vercel.app" target="_blank" rel="noopener noreferrer">Abrir sistema de ponto <ExternalLink size={16}/></a></section>
 <div className="pointTools"><label>De<input type="date" value={start} onChange={e=>{R(null);S(e.target.value)}}/></label><label>Até<input type="date" value={end} min={start} onChange={e=>{R(null);E(e.target.value)}}/></label>{report?.role==='admin'&&<label>Integrante<select value={person} onChange={e=>P(e.target.value)}><option value="">Toda a equipe</option>{roster.map(p=><option key={p.id} value={p.id}>{p.email}</option>)}</select></label>}<button type="button" onClick={()=>void load()} disabled={busy}><RefreshCw size={16}/> Atualizar</button><button type="button" disabled={!report||busy} onClick={download}><Download size={16}/> Exportar CSV</button></div>
 {error&&<p role="alert">{error}</p>}
 {!report?<p>{busy?'Carregando registros…':'Sem dados para exibir.'}</p>:<>
 <div className="pointMetrics"><div className="panel"><small>Horas no período</small><strong>{duration(total)}</strong></div><div className="panel"><small>Registros no período</small><strong>{rows.length}</strong></div><div className="panel"><small>Com entrada aberta agora</small><strong>{visible.filter(p=>p.open).length}</strong></div></div>
 <section className="panel"><div className="panelHead"><h3>{report.role==='admin'?'Resumo por conta':'Meu resumo'}</h3><small>Atualização automática · 30 s</small></div><div className="pointTable"><table><thead><tr><th>Conta</th><th>Situação atual</th><th>Registros</th><th>Horas no período</th></tr></thead><tbody>{visible.map(p=>{const mine=rows.filter(e=>e.user_id===p.id);return <tr key={p.id}><td>{p.email}</td><td><span className={'pointStatus '+(p.open?'present':'')}>{p.open?'Entrada aberta':'Sem entrada aberta'}</span></td><td>{mine.length}</td><td>{duration(mine.reduce((n,e)=>n+Number(e.seconds),0))}</td></tr>})}</tbody></table></div></section>
 <section className="panel"><div className="panelHead"><h3>Histórico de marcações</h3></div><div className="pointTable"><table><thead><tr><th>Conta</th><th>Entrada</th><th>Saída</th><th>Horas no período</th><th>Confirmação presencial</th></tr></thead><tbody>{rows.map(e=><tr key={e.id}><td>{e.email}</td><td>{format(e.entered_at)}</td><td>{e.exited_at?format(e.exited_at):'Em aberto'}</td><td>{duration(e.seconds)}</td><td><span className={'pointStatus '+(e.entry_verified&&(!e.exited_at||e.exit_verified)?'present':'')}>{e.entry_verified&&(!e.exited_at||e.exit_verified)?'Confirmado':'Sem confirmação completa'}</span></td></tr>)}</tbody></table>{!rows.length&&<p>Nenhuma marcação no período.</p>}</div></section></>}
 <p className="sectionHint">As horas são calculadas dentro do período selecionado, incluindo entradas em aberto até o momento da atualização. Horário de Brasília. A ausência de registro não indica necessariamente falta.</p></div>
}
