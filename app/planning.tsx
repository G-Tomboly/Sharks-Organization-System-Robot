'use client';
import {useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {taskLinks,monday,type Item} from './model';

export const gantt='Cronograma de Gantt', matrix='Matriz 5W2H';
const dateLabel=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('pt-BR',{timeZone:'UTC',day:'2-digit',month:'2-digit'});
function offset(date:string,days:number){
 const result=new Date(date+'T12:00:00Z');
 result.setUTCDate(result.getUTCDate()+days);
 return result.toISOString().slice(0,10);
}
type Props={items:Item[],onEdit:(i:Item)=>void};
export function Gantt({items,all,onEdit,week}:{week:string,all:Item[]}&Props){
 const [first,setFirst]=useState(week);
 const dates=Array.from({length:7},(_,day)=>offset(first,day));
 const byId=new Map(all.map(i=>[i.id,i]));
 const visible=items.filter(i=>(i.begin||i.date)<=dates[6]&&i.date>=first)
 .sort((a,b)=>(a.begin||a.date).localeCompare(b.begin||b.date)||a.title.localeCompare(b.title));
 return <section className="panel planning"><div className="panelHead"><h3>Programação semanal</h3><div className="weekNav"><button onClick={()=>setFirst(offset(first,-7))} aria-label="Semana anterior"><ChevronLeft/></button><input aria-label="Selecionar semana" type="date" value={first} onChange={e=>{if(e.target.value)setFirst(monday(e.target.value))}}/><button onClick={()=>setFirst(offset(first,7))} aria-label="Próxima semana"><ChevronRight/></button></div></div>
 <div className="planScroll"><div className="timeline"><div className="gRow axis"><strong>Tarefa</strong><div className="days">{dates.map((d,n)=><span key={d}>{['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'][n]}<b>{dateLabel(d)}</b></span>)}</div></div>
 {visible.map(i=>{const begin=i.begin||i.date;const from=dates.findIndex(d=>d>=begin),end=dates.filter(d=>d<=i.date).length;return <div className="gRow" key={i.id}><button className="taskName" onClick={()=>onEdit(i)}>{i.title}<small>{i.owner||i.area} · {i.block?'Bloqueado':i.status}</small>{taskLinks(i).map(id=>{const p=byId.get(id);return p&&<small key={id} className="depends">{p.status==='Concluído'?'Concluída':'Depende de'} · {p.title}{p.status!=='Concluído'&&p.date>begin?' · Conflito de datas':''}</small>})}</button><div className="track"><button aria-label={'Editar '+i.title+' de '+dateLabel(begin)+' até '+dateLabel(i.date)} title={dateLabel(begin)+' – '+dateLabel(i.date)} className={'bar '+(i.status==='Concluído'?'finished':'')} style={{gridColumn:(from+1)+' / '+(end+1)}} onClick={()=>onEdit(i)}>{from===end-1?dateLabel(dates[from]):dateLabel(begin)+' – '+dateLabel(i.date)}</button></div></div>})}</div></div>
 {!visible.length&&<p>Nenhuma tarefa no período com os filtros atuais.</p>}</section>
}
const brl=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
export function Matrix({items,onEdit}:Props){
 const columns=['O quê','Por quê','Onde','Quando','Quem','Como','Quanto custa'];
 return <section className="panel planning"><div className="panelHead"><h3>Plano de ação</h3><span>{items.length} {items.length===1?'tarefa':'tarefas'}</span></div><div className="planScroll"><table><thead><tr>{columns.map(title=><th key={title}>{title}</th>)}</tr></thead><tbody>{items.map(i=><tr key={i.id}><td><button onClick={()=>onEdit(i)}>{i.title}</button></td>{[i.why,i.place,(i.begin&&i.begin!==i.date?dateLabel(i.begin)+' – ':'')+dateLabel(i.date)+'/'+i.date.slice(0,4),i.owner,i.method,i.cost?brl.format(Number(i.cost)):undefined].map((value,n)=><td key={n}>{value||<span className="missing">A definir</span>}</td>)}</tr>)}</tbody></table></div>{!items.length&&<p>Nenhuma tarefa com os filtros atuais.</p>}</section>
}
