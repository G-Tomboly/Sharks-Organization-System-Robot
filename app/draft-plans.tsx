'use client';
import {useMemo} from 'react';
import {useWorkspaceState} from './workspace-state';
import {predict,score,type ScoutProfile} from './match-predictor';
import {AllianceSelection} from './competition-views';
import {type Observation,type PitProfile} from './competition-model';
import './draft-plans.css';
type Candidate={team:number;priority:number|null;reliability:number|null};
type Props={scopeKey:string;profiles:ScoutProfile[];fixed:number[];available:number[];candidates:Candidate[];alliances:(number|null)[][];pin:number|null;onPin:(n:number|null)=>void;observations:Observation[];pits:PitProfile[];onSimulate:(ids:number[])=>void};
const f=(n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:1});
const metrics=[['auto_points','Auto'],['teleop_points','Teleop'],['endgame_points','Endgame']] as const;
export function DraftPlans({scopeKey,profiles,fixed,available,candidates,alliances,pin,onPin,observations,pits,onSimulate}:Props){
 const [opponent,O]=useWorkspaceState<number[]>('draft.plans.opp:'+scopeKey,[]);
 const [manual,M]=useWorkspaceState<number[]>('draft.plans.manual:'+scopeKey,[]);
 const by=new Map(profiles.map(p=>[p.team,p])),evidence=new Map(candidates.map(p=>[p.team,p.reliability]));
 const base=fixed.map(n=>by.get(n)).filter((p):p is ScoutProfile=>!!p),need=3-fixed.length;
 const validOpponent=opponent.length===3&&new Set(opponent).size===3&&opponent.every(n=>by.has(n)&&!fixed.includes(n));
 const opp=validOpponent?opponent.map(n=>by.get(n)!):[];
 const pool=available.filter(n=>!fixed.includes(n)&&!opponent.includes(n)&&by.has(n));
 const pinValid=pin===null||need>0&&pool.includes(pin);
 const manualValid=need>=0&&manual.length===need&&new Set(manual).size===need&&manual.every(n=>pool.includes(n));
 const plans=useMemo(()=>{
  if(!fixed.length||fixed.length>3||base.length!==fixed.length||!pinValid)return [];
  const pinned=pin!==null?[pin]:[],remaining=need-pinned.length;
  if(remaining<0)return [];
  const choices=pool.filter(n=>!pinned.includes(n)).map(n=>by.get(n)!);
  const max=metrics.map(([k])=>Math.max(1,...profiles.map(p=>p[k])));
  const priority=new Map(candidates.map(p=>[p.team,p.priority??-1]));
  const sorted=(fn:(p:ScoutProfile)=>number)=>[...choices].sort((a,b)=>fn(b)-fn(a)||a.team-b.team).slice(0,12);
  // Shortlist includes scoring, each phase, known reliability and heuristic priority.
  const shortlist=[...new Map([...sorted(score),...sorted(p=>priority.get(p.team)??-1),...metrics.flatMap(([k])=>sorted(p=>p[k])),...sorted(p=>evidence.get(p.team)??-1)].map(p=>[p.team,p])).values()].slice(0,72);
  const combinations:number[][]=remaining===0?[[]]:remaining===1?shortlist.map(p=>[p.team]):remaining===2?shortlist.flatMap((p,i)=>shortlist.slice(i+1).map(q=>[p.team,q.team])):[];
  const all=combinations.map(extra=>{
   const ids=[...fixed,...pinned,...extra],members=ids.map(n=>by.get(n)!);
   const values=metrics.map(([k])=>members.reduce((s,p)=>s+p[k],0)),total=members.reduce((s,p)=>s+score(p),0);
   const known=members.map(p=>evidence.get(p.team)??null),count=known.filter(n=>n!==null).length;
   const reliability=count===3?known.reduce<number>((s,n)=>s+(n??0),0)/3:null;
   const normalized=values.map((v,i)=>v/max[i]);
   return {ids,members,values,total,balance:Math.min(...normalized),reliability,count,safety:known.reduce<number>((s,n)=>s+(n??0),0)/3};
  });
  if(!all.length)return [];
  const order=(fn:(v:typeof all[number])=>number)=>[...all].sort((a,b)=>fn(b)-fn(a)||b.total-a.total||a.ids.join(',').localeCompare(b.ids.join(',')));
  const leaders=order(x=>x.total),balanced=order(x=>x.balance),safe=order(x=>x.safety);
  const selected=[...new Map([...leaders.slice(0,8),...balanced.slice(0,5),...safe.slice(0,5)].map(x=>[x.ids.join(','),x])).values()].map(x=>({...x,result:validOpponent?predict(x.members,opp,1500):null}));
  const a=[...selected].sort((a,b)=>(b.result?.red??-1)-(a.result?.red??-1)||b.total-a.total)[0];
  const build=(x:typeof all[number],title:string,objective:string)=>({...x,title,objective,result:selected.find(p=>p.ids.join(',')===x.ids.join(','))?.result??(validOpponent?predict(x.members,opp,1500):null)});
  return [{...a,title:'Plano A',objective:validOpponent?'Maior chance na amostra':'Maior pontuação-base'},build(balanced[0],'Plano B','Equilíbrio entre fases'),build(safe[0],'Plano C',safe[0].count===3?'Confiabilidade informada':'Confiabilidade · dados incompletos')];
 },[profiles,candidates,fixed.join(','),pool.join(','),opponent.join(','),pin]);
 const manualResult=useMemo(()=>manualValid&&validOpponent&&base.length===fixed.length?predict([...base,...manual.map(n=>by.get(n)!)],opp,1500):null,[profiles,fixed.join(','),manual.join(','),opponent.join(','),pool.join(',')]);
 const setOpponent=(i:number,n:number)=>O(old=>{const next=[old[0]||0,old[1]||0,old[2]||0];next[i]=n;return next});
 const setManual=(i:number,n:number)=>M(old=>{const next=Array.from({length:Math.max(0,need)},(_,j)=>old[j]||0);next[i]=n;return next});
 return <div className="draftPlans"><div className="plansTop"><div><h3>Simular planos</h3><small>Hipóteses · não alteram o draft</small></div><b>{fixed.map(n=>'#'+n).join(' + ')||'Sem referência'}</b></div>
 <div className="plansConfig"><label>Adversária do draft<select value="" onChange={e=>{if(e.target.value!==''){O(alliances[Number(e.target.value)].map(n=>n!))}}}><option value="">Selecionar aliança completa</option>{alliances.map((a,i)=><option key={i} value={i} disabled={a.some(n=>n===null||fixed.includes(n)||!by.has(n))}>Aliança {i+1}</option>)}</select></label>{[0,1,2].map(i=><label key={i}>Adversário {i+1}<select value={opponent[i]||0} onChange={e=>setOpponent(i,Number(e.target.value))}><option value={0}>Selecionar</option>{profiles.filter(p=>!fixed.includes(p.team)&&(!opponent.includes(p.team)||opponent[i]===p.team)).map(p=><option key={p.team} value={p.team}>#{p.team} {p.name}</option>)}</select></label>)}<button onClick={()=>O([])}>Limpar adversária</button></div>
 <div className="plansConfig"><label>Parceiro obrigatório<select value={pin??''} disabled={need<=0} onChange={e=>onPin(e.target.value?Number(e.target.value):null)}><option value="">Nenhum</option>{pool.map(n=><option key={n} value={n}>#{n} {by.get(n)?.name}</option>)}{pin!==null&&!pool.includes(pin)&&<option value={pin}>#{pin} · indisponível</option>}</select></label>{!pinValid&&<><small>Parceiro indisponível ou adversário.</small><button onClick={()=>onPin(null)}>Remover parceiro obrigatório</button></>}<small>{validOpponent?'1.500 simulações por cenário':'Escolha 3 adversários para calcular chance de vitória.'}</small></div>
 <div className="plansCards">{plans.map(p=><article key={p.title} className="planCard"><div className="planCardHead"><b>{p.title}</b><small>{p.objective}</small></div><div className="planTeamIds">{p.ids.map(n=><span key={n}>#{n}{fixed.includes(n)?' •':''}</span>)}</div><div className="planScore"><strong>{p.result?f(p.result.red*100)+'%':f(p.total)}</strong><small>{p.result?'Chance de vitória':'Pontos-base'}</small></div>{p.result&&<b className="planPredicted">{f(p.result.redScore)} × {f(p.result.blueScore)}</b>}<div className="planMetrics">{metrics.map(([k,label],i)=><div key={k}><small>{label}</small><b>{f(p.values[i])}</b></div>)}</div><small>Confiab. {p.reliability===null?p.count+'/3 informadas':f(p.reliability)+'%'} · {p.result?'Maior fator: '+p.result.factors[0].label+' ('+f(p.result.factors[0].delta)+' pts)':'Sem adversária definida'}</small><button disabled={!p.result} onClick={()=>onSimulate([...p.ids,...opponent])}>Simulação completa ↗</button></article>)}</div>{!plans.length&&<p>Não há combinação válida com os perfis e as disponibilidades atuais.</p>}
 <section className="planManual"><h3>Plano manual</h3><small>Robôs já escolhidos: {fixed.map(n=>'#'+n).join(' + ')}</small><div className="plansConfig">{Array.from({length:Math.max(0,need)},(_,i)=><label key={i}>Parceiro {i+1}<select value={manual[i]||0} onChange={e=>setManual(i,Number(e.target.value))}><option value={0}>Selecionar</option>{pool.filter(n=>!manual.includes(n)||manual[i]===n).map(n=><option value={n} key={n}>#{n} {by.get(n)?.name}</option>)}</select></label>)}</div>{manualValid&&<b>{manualResult?f(manualResult.red*100)+'% · '+f(manualResult.redScore)+' × '+f(manualResult.blueScore):f([...base,...manual.map(n=>by.get(n)!)].reduce((s,p)=>s+score(p),0))+' pts-base'}</b>}<button disabled={!manualResult} onClick={()=>onSimulate([...fixed,...manual,...opponent])}>Simular plano manual ↗</button></section>
 <details className="draftHelp"><summary>Metodologia e simulação livre</summary><small>Planos A, B e C podem coincidir. A utiliza uma amostra de até 18 combinações finalistas; B maximiza a menor fase normalizada; C favorece confiabilidade informada, penalizando dados ausentes na seleção (não representa probabilidade de falha). • Robô já fixado. As simulações usam perfis atuais; não são garantias. Nenhum resultado modifica o draft.</small><AllianceSelection profiles={profiles} observations={observations} pits={pits} onSimulate={onSimulate}/></details></div>
}
