'use client';
import {useEffect,useRef,useState} from 'react';
import {useWorkspaceState} from './workspace-state';
import {ROBOT_PHASES,blankRobotPlan,phaseError,samePlan,applyPlanChanges,type RobotPhase,type RobotPlan} from './robot-roadmap';
import type {Board} from './model';
export type Draft={base:RobotPlan|null;value:RobotPlan};
export type PhaseResult={revision?:number;data?:Board;plan?:RobotPlan;error?:string;status?:number;conflicts?:string[];current?:RobotPlan};
type Failure={text:string;conflict?:boolean;current?:RobotPlan;fields?:string[]};
export function useRobotAutosave(board:Board|null,canEdit:boolean,busy:boolean,persist:(id:RobotPhase,draft:Draft)=>Promise<PhaseResult>){
 const [drafts,D]=useWorkspaceState<Partial<Record<RobotPhase,Draft>>>('robot.roadmap.drafts',{}),[errors,E]=useState<Partial<Record<RobotPhase,Failure>>>({}),[saving,S]=useState<RobotPhase|null>(null),[savedAt,A]=useState<Partial<Record<RobotPhase,string>>>({});
 const lock=useRef(false),latest=useRef({board,canEdit,busy,drafts,errors,persist});latest.current={board,canEdit,busy,drafts,errors,persist};
 function patch(id:RobotPhase,value:Partial<RobotPlan>){const stored=latest.current.board?.robotRoadmap?.[id]||null;D(old=>({...old,[id]:{base:old[id]?old[id]!.base:stored,value:{...(old[id]?.value||stored||blankRobotPlan()),...value}}}));E(old=>{if(old[id]?.conflict)return old;const next={...old};delete next[id];return next})}
 function discard(id:RobotPhase){if(lock.current)return;D(old=>{const next={...old};delete next[id];return next});E(old=>{const next={...old};delete next[id];return next})}
 function retry(id:RobotPhase){E(old=>{const next={...old};delete next[id];return next})}
 function resolve(id:RobotPhase){const conflict=latest.current.errors[id];if(lock.current||!conflict?.current)return;const remote=conflict.current;D(old=>{const d=old[id];return d?{...old,[id]:{base:remote,value:applyPlanChanges(d.base,d.value,remote)}}:old});retry(id)}
 async function flush(preferred?:RobotPhase){const l=latest.current;if(lock.current||!l.board||!l.canEdit||l.busy)return;const ids=preferred?[preferred]:ROBOT_PHASES.map(p=>p.id);const id=ids.find(x=>l.drafts[x]&&!l.errors[x]&&!phaseError(l.drafts[x]!.value,x,l.board!.items));if(!id)return;const snap=l.drafts[id]!;lock.current=true;S(id);
 try{const r=await l.persist(id,snap);
  if(r.error||!r.plan){E(old=>({...old,[id]:{text:r.error||'Não foi possível confirmar o salvamento.',conflict:r.status===409,current:r.current,fields:r.conflicts}}));return}
  const saved=r.plan;
  D(old=>{const current=old[id];if(!current)return old;const next={...old};if(samePlan(current.value,snap.value))delete next[id];else next[id]={base:saved,value:applyPlanChanges(snap.value,current.value,saved)};return next});
  A(old=>({...old,[id]:new Date().toISOString()}));
 }catch(e){E(old=>({...old,[id]:{text:e instanceof Error?e.message:'Falha de conexão. Tente salvar novamente.'}}))}finally{lock.current=false;S(null)}}
 useEffect(()=>{if(!board||!canEdit||busy||saving||!Object.keys(drafts).length)return;const timer=setTimeout(()=>void flush(),750);return()=>clearTimeout(timer)},[drafts,errors,board?.robotRoadmap,canEdit,busy,saving]);
 useEffect(()=>{const onHidden=()=>{if(document.visibilityState==='hidden')void flush()};const before=(e:BeforeUnloadEvent)=>{if(Object.keys(latest.current.drafts).length){e.preventDefault();e.returnValue=''}};document.addEventListener('visibilitychange',onHidden);window.addEventListener('beforeunload',before);return()=>{document.removeEventListener('visibilitychange',onHidden);window.removeEventListener('beforeunload',before)}},[]);
 return {drafts,errors,saving,savedAt,patch,discard,retry,resolve,flush};
}
export type RobotAutosave=ReturnType<typeof useRobotAutosave>;
