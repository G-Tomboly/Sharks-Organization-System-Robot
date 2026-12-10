'use client';
import {phaseOf,phaseName} from './robot-roadmap';
import {useWorkspaceState} from './workspace-state';
import './gantt-view.css';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {taskLinks,monday,taskOwnerLabel,taskProgress,subtasks,type Item} from './model';

export const gantt='Cronograma de Gantt';
const dateLabel=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('pt-BR',{timeZone:'UTC',day:'2-digit',month:'2-digit'});
function offset(date:string,days:number){
 const result=new Date(date+'T12:00:00Z');
 result.setUTCDate(result.getUTCDate()+days);
 return result.toISOString().slice(0,10);
}
type Props={items:Item[],onEdit:(i:Item)=>void};
export function Gantt({items,all,onEdit,week,onAdd,canEdit}:{week:string,all:Item[],onAdd:(i:Item)=>void,canEdit:boolean}&Props){
 const [first,setFirst]=useWorkspaceState('gantt.week',week,true),[collapsed,C]=useWorkspaceState<string[]>('gantt.collapsed',[],true);
 const [mode,Mode]=useWorkspaceState<'full'|'week'>('gantt.mode','full',true);
 const valid=items.filter(i=>/^\d{4}-\d{2}-\d{2}$/.test(i.date)&&/^\d{4}-\d{2}-\d{2}$/.test(i.begin||i.date));
 const starts=valid.map(i=>i.begin||i.date).sort(),ends=valid.map(i=>i.date).sort();
 const start=mode==='full'?starts[0]||week:first,finish=mode==='full'?ends[ends.length-1]||offset(week,6):offset(first,6);
 const daysBetween=(a:string,b:string)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);
 const duration=Math.max(1,daysBetween(start,finish)+1),stride=mode==='week'?1:duration<=35?1:duration<=280?7:Math.ceil(duration/40/7)*7;
 const count=Math.ceil(duration/stride),dates=Array.from({length:count},(_,n)=>offset(start,n*stride)),byId=new Map(all.map(i=>[i.id,i]));
 const overlaps=(i:Item)=>(i.begin||i.date)<=finish&&i.date>=start;
 const matches=valid.filter(overlaps),matchIds=new Set(matches.map(i=>i.id)),parents=new Set(matches.map(i=>i.parentTaskId||i.id));
 const roots=all.filter(i=>i.section==='Tarefas'&&!i.parentTaskId&&parents.has(i.id)).sort((a,b)=>(a.begin||a.date).localeCompare(b.begin||b.date)||a.title.localeCompare(b.title));
 const rows=roots.flatMap(i=>[{item:i,depth:0},...(!collapsed.includes(i.id)?subtasks(i,all).filter(c=>matchIds.has(c.id)).sort((a,b)=>(a.begin||a.date).localeCompare(b.begin||b.date)).map(c=>({item:c,depth:1})):[])]);
 return <section className="panel planning ganttView"><div className="panelHead ganttHead"><div><h3>{mode==='full'?'Cronograma completo':'Programação semanal'}</h3><small>{matches.length} tarefas e subtarefas · {dateLabel(start)}/{start.slice(0,4)} a {dateLabel(finish)}/{finish.slice(0,4)}</small></div><div className="ganttModes" role="group" aria-label="Período do cronograma"><button className={mode==='full'?'active':''} aria-pressed={mode==='full'} onClick={()=>Mode('full')}>Completo</button><button className={mode==='week'?'active':''} aria-pressed={mode==='week'} onClick={()=>Mode('week')}>Semanal</button></div></div>
 {mode==='week'&&<div className="ganttWeekControls"><div className="weekNav"><button onClick={()=>setFirst(offset(first,-7))} aria-label="Semana anterior"><ChevronLeft/></button><input aria-label="Selecionar semana" type="date" value={first} onChange={e=>{if(e.target.value)setFirst(monday(e.target.value))}}/><button onClick={()=>setFirst(offset(first,7))} aria-label="Próxima semana"><ChevronRight/></button><button onClick={()=>setFirst(monday(new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})))}>Hoje</button></div></div>}
 <div className="ganttHint"> {mode==='full'?'Todas as datas dos registros filtrados. Escala: '+(stride===1?'dia':stride===7?'semana':stride+' dias')+'.':'Sete dias da semana selecionada.'} Deslize horizontalmente para ver o período. Clique em uma tarefa para abrir os detalhes.</div>
 <div className="planScroll ganttScroll"><div className="timeline ganttTimeline" style={{minWidth:Math.max(690,260+count*70)}}><div className="gRow axis"><strong>Tarefa / subtarefa</strong><div className="days" style={{gridTemplateColumns:'repeat('+count+',minmax(0,1fr))'}}>{dates.map((d,n)=><span key={d}>{mode==='week'?['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'][n]:stride===1?'Dia':stride===7?'Semana':'Período'}<b>{dateLabel(d)}{stride>1?'–'+dateLabel(offset(d,Math.min(stride-1,duration-n*stride-1))):''}</b></span>)}</div></div>
 {rows.map(({item:i,depth})=>{const begin=i.begin||i.date,from=Math.max(0,Math.floor(daysBetween(start,begin)/stride)),end=Math.min(count,Math.floor(daysBetween(start,i.date)/stride)+1),p=taskProgress(i,all),isCollapsed=collapsed.includes(i.id),showBar=overlaps(i);return <div className={'gRow '+(depth?'gSubtask':'gParent')} key={i.id}><div className="gTaskLabel">{p.total>0&&<button className="gExpand" aria-label={isCollapsed?'Expandir subtarefas':'Recolher subtarefas'} onClick={()=>C(old=>isCollapsed?old.filter(x=>x!==i.id):[...old,i.id])}>{isCollapsed?'▸':'▾'}</button>}<button className="taskName" onClick={()=>onEdit(i)}>{depth?'↳ ':''}{i.title}<small>{taskOwnerLabel(i,all)||i.area||'Sem responsável'} · {i.block?'Bloqueado':i.status}{phaseOf(i,all)?' · '+phaseName(phaseOf(i,all)):''}</small><small>Início: {i.begin?dateLabel(i.begin)+'/'+i.begin.slice(0,4):'A definir'} · Fim: {dateLabel(i.date)+'/'+i.date.slice(0,4)}</small>{p.total>0&&<small>{p.done}/{p.total} subtarefas · {p.percent}%</small>}{taskLinks(i).map(id=>{const dep=byId.get(id);return dep&&<small key={id} className="depends">{dep.status==='Concluído'?'Concluída':'Depende de'} · {dep.title}{dep.status!=='Concluído'&&dep.date>begin?' · Conflito de datas':''}</small>})}</button>{canEdit&&!depth&&i.status!=='Concluído'&&<button className="gAdd" title="Adicionar subtarefa" aria-label={'Adicionar subtarefa em '+i.title} onClick={()=>onAdd(i)}>＋</button>}</div><div className="track" style={{gridTemplateColumns:'repeat('+count+',minmax(0,1fr))',backgroundSize:(100/count)+'% 100%'}}>{showBar&&<button aria-label={'Editar '+i.title+' de '+dateLabel(begin)+' até '+dateLabel(i.date)} title={dateLabel(begin)+' – '+dateLabel(i.date)} className={'bar '+(i.status==='Concluído'?'finished':'')+(depth?' childBar':'')} style={{gridColumn:(from+1)+' / '+(end+1)}} onClick={()=>onEdit(i)}>{begin===i.date?dateLabel(begin):dateLabel(begin)+' – '+dateLabel(i.date)}{p.total>0?' · '+p.percent+'%':''}</button>}</div></div>})}</div></div>
 {!rows.length&&<p>Nenhuma tarefa no período com os filtros atuais.</p>}</section>
}
