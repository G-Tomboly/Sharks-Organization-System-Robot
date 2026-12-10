'use client';
import {phaseOf,phaseName} from './robot-roadmap';
import {useWorkspaceState} from './workspace-state';
import {useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {taskLinks,monday,taskOwnerNames,taskProgress,subtasks,type Item} from './model';

export const gantt='Cronograma de Gantt', matrix='Matriz 5W2H';
const dateLabel=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('pt-BR',{timeZone:'UTC',day:'2-digit',month:'2-digit'});
function offset(date:string,days:number){
 const result=new Date(date+'T12:00:00Z');
 result.setUTCDate(result.getUTCDate()+days);
 return result.toISOString().slice(0,10);
}
type Props={items:Item[],onEdit:(i:Item)=>void};
export function Gantt({items,all,onEdit,week,onAdd,canEdit}:{week:string,all:Item[],onAdd:(i:Item)=>void,canEdit:boolean}&Props){
 const [first,setFirst]=useWorkspaceState('gantt.week',week,true),[collapsed,C]=useWorkspaceState<string[]>('gantt.collapsed',[],true);
 const dates=Array.from({length:7},(_,day)=>offset(first,day)),byId=new Map(all.map(i=>[i.id,i]));
 const overlaps=(i:Item)=>(i.begin||i.date)<=dates[6]&&i.date>=first;
 const matches=items.filter(overlaps),matchIds=new Set(matches.map(i=>i.id)),parents=new Set(matches.map(i=>i.parentTaskId||i.id));
 const roots=all.filter(i=>i.section==='Tarefas'&&!i.parentTaskId&&parents.has(i.id)).sort((a,b)=>(a.begin||a.date).localeCompare(b.begin||b.date)||a.title.localeCompare(b.title));
 const rows=roots.flatMap(i=>[{item:i,depth:0},...(!collapsed.includes(i.id)?subtasks(i,all).filter(c=>matchIds.has(c.id)).sort((a,b)=>(a.begin||a.date).localeCompare(b.begin||b.date)).map(c=>({item:c,depth:1})):[])]);
 return <section className="panel planning"><div className="panelHead"><h3>Programação semanal</h3><div className="weekNav"><button onClick={()=>setFirst(offset(first,-7))} aria-label="Semana anterior"><ChevronLeft/></button><input aria-label="Selecionar semana" type="date" value={first} onChange={e=>{if(e.target.value)setFirst(monday(e.target.value))}}/><button onClick={()=>setFirst(offset(first,7))} aria-label="Próxima semana"><ChevronRight/></button></div></div>
 <div className="planScroll"><div className="timeline"><div className="gRow axis"><strong>Tarefa / subtarefa</strong><div className="days">{dates.map((d,n)=><span key={d}>{['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'][n]}<b>{dateLabel(d)}</b></span>)}</div></div>
 {rows.map(({item:i,depth})=>{const begin=i.begin||i.date,from=dates.findIndex(d=>d>=begin),end=dates.filter(d=>d<=i.date).length,p=taskProgress(i,all),isCollapsed=collapsed.includes(i.id),showBar=overlaps(i);return <div className={'gRow '+(depth?'gSubtask':'gParent')} key={i.id}><div className="gTaskLabel">{p.total>0&&<button className="gExpand" aria-label={isCollapsed?'Expandir subtarefas':'Recolher subtarefas'} onClick={()=>C(old=>isCollapsed?old.filter(x=>x!==i.id):[...old,i.id])}>{isCollapsed?'▸':'▾'}</button>}<button className="taskName" onClick={()=>onEdit(i)}>{depth?'↳ ':''}{i.title}<small>{taskOwnerNames(i,all).join(', ')||i.area||'Sem responsável'} · {i.block?'Bloqueado':i.status}{phaseOf(i,all)?' · '+phaseName(phaseOf(i,all)):''}</small><small>Início: {i.begin?dateLabel(i.begin)+'/'+i.begin.slice(0,4):'A definir'} · Fim: {dateLabel(i.date)+'/'+i.date.slice(0,4)}</small>{p.total>0&&<small>{p.done}/{p.total} subtarefas · {p.percent}%</small>}{taskLinks(i).map(id=>{const dep=byId.get(id);return dep&&<small key={id} className="depends">{dep.status==='Concluído'?'Concluída':'Depende de'} · {dep.title}{dep.status!=='Concluído'&&dep.date>begin?' · Conflito de datas':''}</small>})}</button>{canEdit&&!depth&&i.status!=='Concluído'&&<button className="gAdd" title="Adicionar subtarefa" aria-label={'Adicionar subtarefa em '+i.title} onClick={()=>onAdd(i)}>＋</button>}</div><div className="track">{showBar&&<button aria-label={'Editar '+i.title+' de '+dateLabel(begin)+' até '+dateLabel(i.date)} title={dateLabel(begin)+' – '+dateLabel(i.date)} className={'bar '+(i.status==='Concluído'?'finished':'')+(depth?' childBar':'')} style={{gridColumn:(from+1)+' / '+(end+1)}} onClick={()=>onEdit(i)}>{from===end-1?dateLabel(dates[from]):dateLabel(begin)+' – '+dateLabel(i.date)}{p.total>0?' · '+p.percent+'%':''}</button>}</div></div>})}</div></div>
 {!rows.length&&<p>Nenhuma tarefa no período com os filtros atuais.</p>}</section>
}
const brl=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
export function Matrix({items,onEdit}:Props){
 const columns=['O quê','Por quê','Onde','Quando','Quem','Como','Quanto custa'];
 return <section className="panel planning"><div className="panelHead"><h3>Plano de ação</h3><span>{items.length} {items.length===1?'tarefa':'tarefas'}</span></div><div className="planScroll"><table><thead><tr>{columns.map(title=><th key={title}>{title}</th>)}</tr></thead><tbody>{items.map(i=><tr key={i.id}><td><button onClick={()=>onEdit(i)}>{i.title}</button></td>{[i.why,i.place,(i.begin?dateLabel(i.begin)+'/'+i.begin.slice(0,4):'A definir')+' – '+dateLabel(i.date)+'/'+i.date.slice(0,4),i.owner,i.method,i.cost?brl.format(Number(i.cost)):undefined].map((value,n)=><td key={n}>{value||<span className="missing">A definir</span>}</td>)}</tr>)}</tbody></table></div>{!items.length&&<p>Nenhuma tarefa com os filtros atuais.</p>}</section>
}
