'use client';
import {areaLabel} from './model';
import {useWorkspaceState} from './workspace-state';
import './gantt-view.css';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {monday,subtasks,type Item,type Board} from './model';
import {ROBOT_PHASES,phaseOf,type RobotPhase} from './robot-roadmap';

export const gantt='Cronograma de Gantt',calendar='Calendário';
const dateLabel=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('pt-BR',{timeZone:'UTC',day:'2-digit',month:'2-digit'});
function offset(date:string,days:number){
 const result=new Date(date+'T12:00:00Z');
 result.setUTCDate(result.getUTCDate()+days);
 return result.toISOString().slice(0,10);
}
type Props={items:Item[],onEdit:(i:Item)=>void};
type Period={start:string;end:string};
type Group={id:RobotPhase|'';name:string;items:Item[];period:Period|null;planned:boolean};
const distance=(a:string,b:string)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);
const isDate=(d:string)=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'));
const periodOf=(i:Item):Period|null=>isDate(i.date)&&isDate(i.begin||i.date)&&(i.begin||i.date)<=i.date?{start:i.begin||i.date,end:i.date}:null;
function span(periods:(Period|null)[]):Period|null{const valid=periods.filter((p):p is Period=>!!p);if(!valid.length)return null;return {start:valid.map(p=>p.start).sort()[0],end:valid.map(p=>p.end).sort().at(-1)!}}
const monthStart=(d:string)=>d.slice(0,7)+'-01';
function monthOffset(d:string,n:number){const x=new Date(d+'T12:00:00Z');return new Date(Date.UTC(x.getUTCFullYear(),x.getUTCMonth()+n,1,12)).toISOString().slice(0,10)}
const fullDate=(d:string)=>dateLabel(d)+'/'+d.slice(0,4);
const rangeLabel=(p:Period|null)=>p?fullDate(p.start)+' – '+fullDate(p.end):'Datas a definir';
export function Gantt({items,all,onEdit,week,roadmap,onPhase,phaseFilter}:{week:string;all:Item[];roadmap:Board['robotRoadmap'];onPhase:()=>void;phaseFilter:string}&Props){
 const [first,setFirst]=useWorkspaceState('gantt.week',week,true);
 const [expanded,Expand]=useWorkspaceState<string[]>('gantt.phaseTree.v2',[],true);
 const [mode,Mode]=useWorkspaceState<'full'|'week'>('gantt.mode','full',true);
 const [zoom,Zoom]=useWorkspaceState<'month'|'week'|'day'>('gantt.zoom.v2','month',true);
 const groups:Group[]=[...ROBOT_PHASES.map(phase=>{const tasks=items.filter(i=>phaseOf(i,all)===phase.id),plan=roadmap?.[phase.id],planned=!!plan&&isDate(plan.start)&&isDate(plan.end)&&plan.start<=plan.end;return {id:phase.id,name:phase.name,items:tasks,period:planned?{start:plan!.start,end:plan!.end}:span(tasks.map(periodOf)),planned}}),{id:'' as const,name:'Sem fase / compartilhado',items:items.filter(i=>!phaseOf(i,all)),period:span(items.filter(i=>!phaseOf(i,all)).map(periodOf)),planned:false}].filter(g=>(phaseFilter==='Todas'||phaseFilter==='Sem fase'&&!g.id||phaseFilter===g.id)&&(!!g.id||g.items.length>0));
 const extent=span([...groups.map(g=>g.period),...groups.flatMap(g=>g.items.map(periodOf))]);
 const scale=mode==='week'?'day':zoom;
 const rawStart=extent?.start||week,rawEnd=extent?.end||offset(week,6);
 const start=mode==='week'?first:scale==='day'?rawStart:scale==='week'?monday(rawStart):monthStart(rawStart);
 const finish=mode==='week'?offset(first,6):scale==='month'?offset(monthOffset(monthStart(rawEnd),1),-1):scale==='week'?offset(monday(rawEnd),6):rawEnd;
 const duration=Math.max(1,distance(start,finish)+1),pxPerDay=scale==='day'?42:scale==='week'?12:3.5;
 const width=Math.max(440,Math.min(16000,Math.round(duration*pxPerDay)));
 const pct=(d:string)=>100*distance(start,d)/duration;
 const columns:Period[]=[];
 for(let d=start;d<=finish&&columns.length<10000;){const next=scale==='month'?monthOffset(monthStart(d),1):scale==='week'?offset(d,7):offset(d,1);columns.push({start:d,end:next>finish?finish:offset(next,-1)});d=next}
 const months:Period[]=[];for(let d=start;d<=finish&&months.length<10000;){const next=monthOffset(monthStart(d),1);months.push({start:d,end:next>finish?finish:offset(next,-1)});d=next}
 const today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
 const inRange=(p:Period|null)=>!!p&&p.start<=finish&&p.end>=start;
 const toggle=(id:string)=>Expand(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);
 const sorted=(list:Item[])=>[...list].sort((a,b)=>(a.begin||a.date).localeCompare(b.begin||b.date)||a.title.localeCompare(b.title));
 const roots=(g:Group)=>{const ids=new Set(g.items.filter(i=>mode==='full'||inRange(periodOf(i))).map(i=>i.parentTaskId||i.id));return sorted(all.filter(i=>i.section==='Tarefas'&&!i.parentTaskId&&ids.has(i.id)))};
 const children=(i:Item,g:Group)=>sorted(subtasks(i,all).filter(c=>g.items.some(t=>t.id===c.id)&&(mode==='full'||inRange(periodOf(c)))));
 const bar=(p:Period|null,label:string,kind:string,click:()=>void)=>{if(!p||!inRange(p))return null;const left=Math.max(0,pct(p.start)),right=Math.min(100,pct(offset(p.end,1)));return <button className={'hierarchyBar '+kind} style={{left:left+'%',width:Math.max(0.35,right-left)+'%'}} title={label+' · '+rangeLabel(p)} aria-label={label+' · '+rangeLabel(p)} onClick={click}/>};
 const grid=()=> <>{columns.map(c=><span className="ganttGridLine" key={c.start} style={{left:pct(c.start)+'%'}}/>)}{today>=start&&today<=finish&&<span className="ganttTodayLine" style={{left:pct(today)+'%'}}/>}</>;
 const row=(i:Item,g:Group,depth:number)=>{const kids=children(i,g),key='task:'+i.id,open=expanded.includes(key),p=periodOf(i);return <div key={i.id} className={'hierarchyRow depth'+depth}><div className="hierarchyLabel"><div className="hierarchyIndent">{kids.length>0?<button className="hierarchyToggle" aria-label={(open?'Recolher ':'Expandir ')+i.title} aria-expanded={open} onClick={()=>toggle(key)}>{open?'▾':'▸'}</button>:<span className="hierarchySpacer"/>}<button className="hierarchyName" onClick={()=>onEdit(i)}>{i.title}<small>{rangeLabel(p)}</small></button></div></div><div className="hierarchyTrack">{grid()}{bar(p,i.title,i.status==='Concluído'?'done':depth===2?'sub':'task',()=>onEdit(i))}</div></div>};
 return <section className="panel planning ganttView hierarchyGantt"><div className="panelHead ganttHead"><div><h3>{mode==='full'?'Cronograma do robô':'Cronograma semanal'}</h3><small>{fullDate(start)} — {fullDate(finish)}</small></div><div className="ganttModes" role="group" aria-label="Período"><button className={mode==='full'?'active':''} onClick={()=>Mode('full')}>Completo</button><button className={mode==='week'?'active':''} onClick={()=>Mode('week')}>Semanal</button></div></div>
 <div className="ganttToolbar">{mode==='full'?<label>Escala <select value={zoom} onChange={e=>Zoom(e.target.value as 'month'|'week'|'day')}><option value="month">Meses</option><option value="week">Semanas</option><option value="day">Dias</option></select></label>:<div className="weekNav"><button aria-label="Semana anterior" onClick={()=>setFirst(offset(first,-7))}><ChevronLeft/></button><input type="date" aria-label="Selecionar semana" value={first} onChange={e=>{if(e.target.value)setFirst(monday(e.target.value))}}/><button aria-label="Próxima semana" onClick={()=>setFirst(offset(first,7))}><ChevronRight/></button></div>}<button onClick={()=>Expand(groups.flatMap(g=>['phase:'+g.id,...roots(g).map(i=>'task:'+i.id)]))}>Expandir tudo</button><button onClick={()=>Expand([])}>Recolher tudo</button><button onClick={()=>{Mode('week');setFirst(monday(today))}}>Hoje</button></div>
 <div className="ganttHint">Clique na fase para expandir as tarefas. Clique no nome de uma tarefa para abrir seu registro. As datas das fases vêm de Evolução do robô; quando não definidas, usa-se o período das tarefas vinculadas.</div>
 <div className="hierarchyScroll"><div className="hierarchyTimeline" style={{width:'calc(var(--gantt-label-width) + '+width+'px)',minWidth:'100%'}}><div className="hierarchyRow hierarchyAxis"><div className="hierarchyLabel">Tarefa / período</div><div className="hierarchyTrack hierarchyHeaders"><div className="hierarchyMonths">{months.map(c=><span key={c.start} style={{left:pct(c.start)+'%',width:(pct(offset(c.end,1))-pct(c.start))+'%'}}>{new Date(c.start+'T12:00:00Z').toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})}</span>)}</div>{scale!=='month'&&<div className="hierarchyDates">{columns.map(c=><span key={c.start} style={{left:pct(c.start)+'%',width:(pct(offset(c.end,1))-pct(c.start))+'%'}}>{dateLabel(c.start)}{scale==='week'?'–'+dateLabel(c.end):''}</span>)}</div>}</div></div>
 {groups.map(g=>{const id='phase:'+g.id,open=expanded.includes(id),r=roots(g);return <div key={id} className="hierarchyGroup"><div className="hierarchyRow hierarchyPhase"><div className="hierarchyLabel"><button className="hierarchyPhaseName" onClick={()=>toggle(id)} aria-expanded={open}><span>{open?'▾':'▸'}</span><div><b>{g.name}</b><small>{rangeLabel(g.period)}</small></div></button>{g.id&&<button className="hierarchyPhaseLink" title="Abrir planejamento da fase" aria-label={'Abrir planejamento '+g.name} onClick={onPhase}>↗</button>}</div><div className="hierarchyTrack">{grid()}{bar(g.period,g.name,'phase',()=>toggle(id))}</div></div>{open&&(r.length?r.map(i=><div key={i.id}>{row(i,g,1)}{expanded.includes('task:'+i.id)&&children(i,g).map(c=>row(c,g,2))}</div>):<div className="hierarchyRow hierarchyEmpty"><div className="hierarchyLabel">Nenhuma tarefa neste período</div><div className="hierarchyTrack">{grid()}</div></div>)}</div>})}
 </div></div>{!groups.length&&<p className="ganttHint">Nenhuma fase com os filtros atuais.</p>}</section>
}

export function TaskCalendar({items,onEdit,week}:{week:string}&Props){
 const [month,Month]=useWorkspaceState('calendar.month',week.slice(0,7),true);
 const safe=/^\d{4}-(0[1-9]|1[0-2])$/.test(month)?month:week.slice(0,7),first=safe+'-01';
 const firstDate=new Date(first+'T12:00:00Z'),start=monday(first),year=firstDate.getUTCFullYear(),m=firstDate.getUTCMonth();
 const nextMonth=new Date(Date.UTC(year,m+1,1,12)).toISOString().slice(0,10),last=offset(nextMonth,-1);
 const count=Math.ceil((Math.round((Date.parse(last+'T12:00:00Z')-Date.parse(start+'T12:00:00Z'))/86400000)+1)/7)*7;
 const dates=Array.from({length:count},(_,i)=>offset(start,i)),today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
 const [selected,Select]=useWorkspaceState('calendar.selected','');
 const active=selected.startsWith(safe+'-')?selected:(today.startsWith(safe+'-')?today:first);
 const valid=items.filter(i=>/^\d{4}-\d{2}-\d{2}$/.test(i.date)&&/^\d{4}-\d{2}-\d{2}$/.test(i.begin||i.date));
 const monthItems=valid.filter(i=>(i.begin||i.date)<=last&&i.date>=first).sort((a,b)=>(a.begin||a.date).localeCompare(b.begin||b.date)||a.title.localeCompare(b.title));
 const download=(name:string,content:string,type:string)=>{const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)};
 const csvCell=(value:unknown)=>'"'+String(value??'').replace(/"/g,'""')+'"';
 const exportCsv=()=>{const header=['Tarefa','Início','Fim','Status','Responsável','Área'];const rows=monthItems.map(i=>[i.title,i.begin||i.date,i.date,i.status,i.owner,areaLabel(i.area)]);download('sharks-calendario-'+safe+'.csv','\uFEFF'+[header,...rows].map(row=>row.map(csvCell).join(';')).join('\r\n'),'text/csv;charset=utf-8')};
 const icsText=(value:string)=>value.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
 const exportIcs=()=>{const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');const events=monthItems.map(i=>{const start=i.begin||i.date;const end=offset(i.date,1);return ['BEGIN:VEVENT','UID:'+icsText(i.id)+'@sharks9199','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+start.replace(/-/g,''),'DTEND;VALUE=DATE:'+end.replace(/-/g,''),'SUMMARY:'+icsText(i.title),'DESCRIPTION:'+icsText([i.status,i.owner?'Responsável: '+i.owner:'',i.area?'Área: '+areaLabel(i.area):''].filter(Boolean).join('\n')),'END:VEVENT'].join('\r\n')});download('sharks-calendario-'+safe+'.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Sharks 9199//SOS Calendar//PT-BR','CALSCALE:GREGORIAN','METHOD:PUBLISH',...events,'END:VCALENDAR'].join('\r\n'),'text/calendar;charset=utf-8')};
 const onDate=(d:string)=>valid.filter(i=>(i.begin||i.date)<=d&&i.date>=d).sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title));
 const move=(n:number)=>{Month(new Date(Date.UTC(year,m+n,1,12)).toISOString().slice(0,7));Select('')};
 return <section className="panel planning taskCalendar"><div className="panelHead ganttHead"><div><h3>Calendário de tarefas</h3><small>Selecione um dia para consultar as tarefas do período.</small></div><div className="calendarControls"><button aria-label="Mês anterior" onClick={()=>move(-1)}><ChevronLeft size={18}/></button><input type="month" aria-label="Selecionar mês" value={safe} onChange={e=>{if(e.target.value){Month(e.target.value);Select('')}}}/><button aria-label="Próximo mês" onClick={()=>move(1)}><ChevronRight size={18}/></button><button onClick={()=>{Month(today.slice(0,7));Select(today)}}>Hoje</button><button onClick={exportIcs} disabled={!monthItems.length}>Exportar .ics</button><button onClick={exportCsv} disabled={!monthItems.length}>Exportar .csv</button></div></div><div className="calendarScroll"><div className="calendarGrid">{['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(d=><div className="calendarWeekday" key={d}>{d}</div>)}{dates.map(d=>{const rows=onDate(d);return <button key={d} aria-pressed={active===d} aria-label={dateLabel(d)+'/'+d.slice(0,4)+' · '+rows.length+' tarefas'} className={'calendarDay '+(!d.startsWith(safe)?'outside ':'')+(d===today?'today ':'')+(d===active?'chosen':'')} onClick={()=>{if(!d.startsWith(safe))Month(d.slice(0,7));Select(d)}}><b>{Number(d.slice(-2))}</b>{rows.slice(0,2).map(i=><span key={i.id}>{i.title}</span>)}{rows.length>2&&<small>+{rows.length-2} tarefas</small>}</button>})}</div></div><div className="calendarDayDetails"><h3>{dateLabel(active)}/{active.slice(0,4)} · {onDate(active).length} tarefas</h3>{onDate(active).map(i=><button key={i.id} onClick={()=>onEdit(i)}><b>{i.parentTaskId?'↳ ':''}{i.title}</b><small>{dateLabel(i.begin||i.date)} – {dateLabel(i.date)}</small><ChevronRight size={16}/></button>)}{!onDate(active).length&&<p>Nenhuma tarefa neste dia.</p>}</div></section>
}
