'use client';
import {useWorkspaceState} from './workspace-state';
import {CURRENT_SEASON} from './current-season';
import {useState,useEffect,useRef} from 'react';
import {CalendarDays,Flag,Target,ClipboardList,Lightbulb,Wrench,ShieldAlert,Download,Printer,Plus,Save,Trash2,ChevronRight} from 'lucide-react';
import type {Item} from './model';
import {PersonSelect} from './person-select';
import {getClient,errorMessage} from './supabase';

const groups = [
 {title:'Análise do jogo',description:'Entendam o desafio antes de desenhar o robô.',fields:[
  ['rules','Regras e restrições','Dimensões, peso, limites de extensão, interações proibidas e referências do manual.'],
  ['scoring','Sistema de pontuação','Como marcar pontos, bônus, ranking points e prioridades de pontuação.'],
  ['field','Arena e gamepieces','Dimensões relevantes, obstáculos, posições e fluxo das peças.'],
  ['assumptions','Dúvidas e hipóteses','O que precisa ser confirmado no manual, Q&A ou protótipos.']]},
 {title:'Estratégia de partida',description:'Definam o papel do robô na aliança e a estratégia de jogo.',fields:[
  ['auto','Autônomo','Rotas, ações, pontuação esperada e alternativas.'],
  ['teleop','Teleop e ciclos','O que coletar, onde pontuar, rotas e tempo de ciclo desejado.'],
  ['endgame','Endgame','Ações finais, tempo reservado, pontos e riscos.'],
  ['alliance','Aliança, defesa e adaptação','Papel principal, alternativas, coordenação e cenários de adversários.']]},
 {title:'Objetivos e requisitos',description:'Traduzam a estratégia em critérios de sucesso mensuráveis.',fields:[
  ['objectives','Objetivos do RoboTeam','Resultados esportivos, metas técnicas e prioridades de desenvolvimento.'],
  ['metrics','Indicadores e metas','Pontos no auto, segundos por ciclo, taxa de acerto, confiabilidade e tempo de manutenção.'],
  ['must','Must · Essencial','Capacidades indispensáveis para cumprir a estratégia.'],
  ['should','Should · Importante','Funções importantes, com alternativa disponível.'],
  ['could','Could · Opcional','Melhorias somente se houver tempo e recursos.'],
  ['wont','Won’t · Fora do escopo','O que não será implementado e por quê.']]},
 {title:'Conceito do robô',description:'Escolham a arquitetura e descrevam como construir e integrar.',fields:[
  ['drive','Drivetrain','Tipo de transmissão, dimensões, velocidade e estabilidade.'],
  ['mechanisms','Mecanismos e subsistemas','Intake, transporte, pontuação, endgame e suas interfaces, conforme o jogo.'],
  ['cad','Projeto e integração mecânica','Layout, embalagem, acessibilidade, manutenção, materiais e fabricação.'],
  ['software','Programação e controle','Arquitetura, visão, sensores, automação, driver controls e telemetria.'],
  ['electrical','Integração elétrica','Potência, fiação, proteção, posicionamento e requisitos de integração.'],
  ['tradeoffs','Alternativas e justificativas','Conceitos comparados, critérios de decisão e motivo da escolha.']]},
 {title:'Riscos e o que evitar',description:'Previnam falhas técnicas e decisões que comprometem a temporada.',fields:[
  ['avoid','O que iremos evitar','Complexidade desnecessária, atrasos, mecanismos frágeis e dependências críticas.'],
  ['risks','Riscos e mitigação','Risco, impacto, probabilidade, ação preventiva e responsável.'],
  ['fallback','Plano B','Soluções alternativas se um mecanismo ou estratégia falhar.'],
  ['safety','Segurança e conformidade','Verificações do manual, inspeção, testes e limites operacionais.']]},
 {title:'Execução e validação',description:'Organizem os próximos passos e definam os critérios de aprovação.',fields:[
  ['milestones','Cronograma e marcos','Protótipo, congelamento do projeto, fabricação, integração e treino.'],
  ['resources','Recursos e orçamento','Materiais, peças, máquinas, orçamento e disponibilidade.'],
  ['ownerProgramming','Responsável · Programação','Selecione uma pessoa cadastrada.'],
  ['ownerCad','Responsável · Projeto','Selecione uma pessoa cadastrada.'],
  ['ownerMechanical','Responsável · Mecânica','Selecione uma pessoa cadastrada.'],
  ['owners','Entregas e prazos','Programação, Projeto e Mecânica: descreva as entregas e prazos.'],
  ['tests','Plano de testes','Ensaios, condições, critérios de aprovação e evidências.'],
  ['decisions','Registro de decisões','Data, decisão, justificativa e o que ainda precisa ser aprovado.']]}
] as const;
type Plan={id:string;season:number;title:string;status:'Rascunho'|'Em revisão'|'Aprovado';tournament_id:string|null;target_date:string|null;content:Record<string,string>;revision:number;updated_at:string};
const pageTitle='Planejamento da temporada';
const localDate=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const tournaments=(items:Item[])=>items.filter(i=>i.section==='Competição'&&i.matchKind==='Torneio'&&/^\d{4}-\d{2}-\d{2}$/.test(i.date)).sort((a,b)=>a.date.localeCompare(b.date));
const formatDate=(s:string)=>s.split('-').reverse().join('/');
const targetMs=(s:string)=>Date.parse(s+'T00:00:00-03:00');
function Countdown({date,title,endDate,onNavigate}:{date?:string|null;title:string;endDate?:string;onNavigate?:()=>void}){
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t)},[]);
 const start=date?targetMs(date):NaN;
 const diff=Number.isFinite(start)?Math.max(0,Math.ceil((start-now)/1000)):0;
 const end=endDate?targetMs(endDate)+86400000:Number.isFinite(start)?start+86400000:NaN;
 const state=Number.isFinite(start)&&now>=start?(now<end?'Campeonato em andamento':'Data de início já passou'):'';
 const values=[Math.floor(diff/86400),Math.floor(diff%86400/3600),Math.floor(diff%3600/60),diff%60];
 return <section className="seasonCountdown"><div className="seasonCountdownInfo"><span><Flag size={15}/> CONTAGEM REGRESSIVA</span><h3>{title}</h3><p>{date?'Início: '+formatDate(date)+' · horário de Brasília': 'Cadastre ou selecione uma data para iniciar o cronômetro.'}</p>{onNavigate&&<button type="button" onClick={onNavigate}>Ver torneios <ChevronRight size={15}/></button>}</div>{date&&Number.isFinite(start)&&(state?<strong className="countStatus">{state}</strong>:<div className="countNumbers" aria-label="Tempo restante">{values.map((v,i)=><div key={i}><strong>{String(v).padStart(2,'0')}</strong><small>{['Dias','Horas','Min','Seg'][i]}</small></div>)}</div>)}</section>
}
export function ChampionshipCountdown({items,onNavigate}:{items:Item[];onNavigate:()=>void}){
 const today=localDate();const next=tournaments(items).find(i=>(i.until||i.date)>=today);
 return <Countdown title={next?.title||'Próximo campeonato'} date={next?.date} endDate={next?.until} onNavigate={onNavigate}/>
}
function blank():Plan{return {id:crypto.randomUUID(),season:CURRENT_SEASON,title:'',status:'Rascunho',tournament_id:null,target_date:null,content:{},revision:0,updated_at:''}}
function escapeHtml(s:string){const entities:Record<string,string>={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};return s.replace(/[&<>"']/g,c=>entities[c]||c)}
function exportPlan(plan:Plan,date:string|null,event:string,kind:'markdown'|'print'){
 const name=plan.title.trim()||'Planejamento da temporada';
 const lines=['# Sharks #9199 — '+name,'','Temporada: '+plan.season,'Situação: '+plan.status,'Campeonato: '+event,'Data: '+(date?formatDate(date):'A definir'),''];
 for(const g of groups){lines.push('## '+g.title,'');for(const [key,label] of g.fields){lines.push('### '+label,plan.content[key]?.trim()||'Não definido','')}}
 if(kind==='markdown'){const blob=new Blob([lines.join('\n')],{type:'text/markdown;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='sharks-planejamento-'+plan.season+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;}
 const pop=window.open('','_blank');if(!pop)throw new Error('Permita pop-ups para imprimir ou salvar o PDF.');
 const e=escapeHtml;
 pop.document.open();pop.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>'+e(name)+'</title><style>@page{margin:16mm}body{font:14px Arial,sans-serif;color:#292126;max-width:850px;margin:32px auto;padding:0 16px}header{border-bottom:4px solid #ff731d;padding-bottom:16px}h1,h2{color:#590c1b}h2{margin-top:28px;border-bottom:1px solid #eadade;padding-bottom:6px}h3{font-size:14px;margin-bottom:6px}p{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}section div{break-inside:avoid}button{padding:10px 16px;background:#590c1b;color:#fff;border:0;border-radius:6px}@media print{button{display:none}body{margin:0;padding:0}}</style></head><body><header><small>SHARKS ROBOTEAM · FRC #9199</small><h1>'+e(name)+'</h1><p>Temporada '+plan.season+' · '+e(plan.status)+'\nCampeonato: '+e(event)+' · '+(date?e(formatDate(date)):'A definir')+'</p></header><button onclick="window.print()">Imprimir / Salvar como PDF</button>'+groups.map(g=>'<section><h2>'+e(g.title)+'</h2>'+g.fields.map(([key,label])=>'<div><h3>'+e(label)+'</h3><p>'+e(plan.content[key]?.trim()||'Não definido')+'</p></div>').join('')+'</section>').join('')+'</body></html>');pop.document.close();pop.opener=null;
}
export function SeasonPlanning({items,canEdit,isAdmin}:{items:Item[];canEdit:boolean;isAdmin:boolean}){
 const [plans,setPlans]=useState<Plan[]>([]),[draft,D]=useWorkspaceState<Plan|null>('season.draft',null),[dirty,Dirty]=useWorkspaceState('season.dirty',false),[tab,T]=useWorkspaceState('season.tab',0,true),[loading,L]=useState(true),[busy,B]=useState(false),[message,M]=useState('');
 const saving=useRef(false);
 async function load(){const {data,error}=await getClient().from('sharks_season_plans').select('*').order('season',{ascending:false}).order('updated_at',{ascending:false});if(error)throw new Error(error.message);const rows=(data||[]) as Plan[];setPlans(rows);return rows}
 useEffect(()=>{let alive=true;load().then(rows=>{if(alive&&!dirty)D(rows.find(r=>r.id===draft?.id)||rows[0]||null)}).catch(e=>{if(alive)M(errorMessage(e))}).finally(()=>{if(alive)L(false)});return()=>{alive=false}},[]);
 useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty]);
 const events=tournaments(items);
 const chosen=events.find(i=>i.id===draft?.tournament_id);
 const target=chosen?.date||draft?.target_date||null;
 const total=groups.reduce((n,g)=>n+g.fields.length,0);
 const complete=draft?groups.reduce((n,g)=>n+g.fields.filter(([k])=>!!draft.content[k]?.trim()).length,0):0;
 function patch(value:Partial<Plan>){D(p=>p?{...p,...value}:p);Dirty(true);M('')}
 function choose(plan:Plan){if(dirty&&!confirm('Descartar alterações não salvas neste planejamento?'))return;D(plan);Dirty(!plan.updated_at);T(0);M('')}
 async function save(){
  if(!draft||!canEdit||saving.current)return;
  if(!draft.title.trim()||!Number.isInteger(draft.season)||draft.season<1992||draft.season>2100){M('Informe um título e um ano válido.');return}
  if(draft.target_date&&!/^\d{4}-\d{2}-\d{2}$/.test(draft.target_date)){M('Informe uma data válida.');return}
  saving.current=true;B(true);M('');
  try{
   const value={season:draft.season,title:draft.title.trim(),status:draft.status,tournament_id:draft.tournament_id,target_date:chosen?.date||draft.target_date,content:draft.content,updated_at:new Date().toISOString()};
   const query=draft.updated_at?getClient().from('sharks_season_plans').update({...value,revision:draft.revision+1}).eq('id',draft.id).eq('revision',draft.revision):getClient().from('sharks_season_plans').insert({...value,id:draft.id,revision:0});
   const {data,error}=await query.select().maybeSingle();if(error)throw new Error(error.message);if(!data)throw new Error('O planejamento foi alterado por outra pessoa. Exporte seu rascunho antes de recarregar.');
   D(data as Plan);Dirty(false);M('Planejamento salvo no SOS.');await load();
  }catch(e){M(errorMessage(e))}finally{B(false);saving.current=false}
 }
 async function remove(){if(!draft?.updated_at||!isAdmin||saving.current||!confirm('Excluir este planejamento?'))return;saving.current=true;B(true);try{const {data,error}=await getClient().from('sharks_season_plans').delete().eq('id',draft.id).eq('revision',draft.revision).select('id');if(error||!data?.length)throw new Error(error?.message||'Planejamento alterado. Recarregue antes de excluir.');const rows=await load();D(rows[0]||null);Dirty(false);M('Planejamento excluído.')}catch(e){M(errorMessage(e))}finally{saving.current=false;B(false)}}
 if(loading)return <p>Carregando planejamento…</p>;
 return <div className="seasonWorkspace">
 <section className="panel seasonIntro"><div><small>KICKOFF · ESTRATÉGIA · ENGENHARIA</small><h2>Do manual ao robô.</h2><p>Registre as decisões do início da temporada em um único plano compartilhado pela equipe.</p></div><button type="button" className="primary" disabled={!canEdit||busy} onClick={()=>choose(blank())}><Plus size={17}/> Novo planejamento</button></section>
 {message&&<p className="seasonMessage" role="status">{message}</p>}
 <div className="seasonLayout"><aside className="seasonLibrary panel"><h3>Planejamentos</h3>{plans.map(p=><button type="button" key={p.id} className={draft?.id===p.id?'selected':''} disabled={busy} onClick={()=>choose(p)}><b>{p.title}</b><small>{p.season} · {p.status}</small></button>)}{!plans.length&&<p>Nenhum plano salvo.</p>}</aside>
 <div className="seasonEditor">{!draft?<section className="panel seasonEmpty"><Target size={32}/><h3>Comece pelo kickoff</h3><p>Crie o primeiro planejamento para registrar a estratégia e o conceito do robô.</p></section>:<>
 <Countdown title={chosen?.title||'Campeonato de referência'} date={target} endDate={chosen?.until}/>
 <section className="panel seasonMeta"><div className="seasonMetaHead"><h3>{pageTitle}</h3><span>{dirty?'Alterações não salvas':draft.updated_at?'Salvo':'Novo rascunho'}</span></div><div className="seasonMetaGrid"><label>Nome do plano / jogo<input disabled={!canEdit||busy} value={draft.title} maxLength={160} placeholder="Ex.: Estratégia inicial da temporada" onChange={e=>patch({title:e.target.value})}/></label><label>Temporada<input disabled={!canEdit||busy} type="number" min={1992} max={2100} value={draft.season||''} onChange={e=>patch({season:Number(e.target.value)})}/></label><label>Situação<select disabled={!canEdit||busy} value={draft.status} onChange={e=>patch({status:e.target.value as Plan['status']})}>{['Rascunho','Em revisão','Aprovado'].map(v=><option key={v}>{v}</option>)}</select></label><label>Campeonato<select disabled={!canEdit||busy} value={draft.tournament_id||''} onChange={e=>{const event=events.find(i=>i.id===e.target.value);patch({tournament_id:event?.id||null,target_date:event?.date||null})}}><option value="">Data manual / a definir</option>{draft.tournament_id&&!chosen&&<option value={draft.tournament_id}>Torneio removido · data salva</option>}{events.map(t=><option key={t.id} value={t.id}>{t.title} · {formatDate(t.date)}</option>)}</select></label><label>Data de início<input type="date" disabled={!canEdit||busy||!!chosen} value={target||''} onChange={e=>patch({target_date:e.target.value||null})}/></label></div><div className="seasonProgress"><span>{complete} de {total} tópicos preenchidos</span><strong>{Math.round(100*complete/total)}%</strong></div><div className="seasonTrack"><i style={{width:100*complete/total+'%'}}/></div></section>
 <div className="seasonTabs" role="group" aria-label="Etapas do planejamento">{groups.map((g,i)=><button type="button" key={g.title} aria-pressed={tab===i} className={tab===i?'selected':''} onClick={()=>T(i)}><span>{String(i+1).padStart(2,'0')}</span>{g.title}<small>{g.fields.filter(([k])=>draft.content[k]?.trim()).length}/{g.fields.length}</small></button>)}</div>
 <section className="panel seasonFields"><h3>{groups[tab].title}</h3><p>{groups[tab].description}</p>{groups[tab].fields.map(([key,label,placeholder])=>['ownerProgramming','ownerCad','ownerMechanical'].includes(key)?<PersonSelect key={key} label={label} items={items} name={draft.content[key]||''} personId={draft.content[key+'Id']} disabled={!canEdit||busy} onChange={person=>patch({content:{...draft.content,[key]:person?.title||'',[key+'Id']:person?.id||''}})}/>:<label key={key}>{label}<textarea disabled={!canEdit||busy} rows={3} maxLength={5000} placeholder={placeholder} value={draft.content[key]||''} onChange={e=>patch({content:{...draft.content,[key]:e.target.value}})}/></label>)}</section>
 <div className="seasonActions"><button type="button" className="primary" disabled={!canEdit||busy||!dirty} onClick={()=>void save()}><Save size={17}/>{busy?'Salvando…':'Salvar planejamento'}</button><button type="button" onClick={()=>{try{exportPlan(draft,target,chosen?.title||'A definir','print')}catch(e){M(errorMessage(e))}}}><Printer size={17}/> Exportar PDF</button><button type="button" onClick={()=>exportPlan(draft,target,chosen?.title||'A definir','markdown')}><Download size={17}/> Exportar Markdown</button>{isAdmin&&draft.updated_at&&<button type="button" disabled={busy} onClick={()=>void remove()}><Trash2 size={16}/> Excluir</button>}</div>
 </>}</div></div></div>
}
