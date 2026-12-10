import {score,type ScoutProfile} from './match-predictor';
import {normalizeTeam,importProfile,fromStatbotics} from './statbotics-import-model';
import brasilia2025Teams from './statbotics-2025brba-teams.json';
import saoPaulo2025Teams from './statbotics-2025brsp-teams.json';
import brasilia2025Matches from './statbotics-2025brba-matches.json';
import saoPaulo2025Matches from './statbotics-2025brsp-matches.json';
import festivalTeams from './statbotics-2026brba-teams.json';
import osascoTeams from './statbotics-2026brsp-teams.json';
import festivalMatches from './statbotics-2026brba-matches.json';
import osascoMatches from './statbotics-2026brsp-matches.json';
export type Scope={season:number;event:string};
export type PitData={name?:string;drivetrain?:string;weight?:number|null;speed?:number|null;auto?:number|null;teleop?:number|null;endgame?:number|null;reliability?:number|null;defense?:number|null;cycle?:number|null;compatibility?:number|null;autoCompatibility?:number|null;mechanisms?:string;intake?:string;scoring?:string;autoRoutes?:string;endgameAbility?:string;strategy?:string;issues?:string;photo?:string;note?:string};
export type PitProfile={season:number;event:string;team:number;data:PitData;revision:number;updated_at:string};

export type ObservationData={functional:boolean;auto?:number|null;teleop?:number|null;endgame?:number|null;defense?:number|null;penalties?:number|null;cycle?:number|null;attempts?:number|null;successes?:number|null;autoSuccess?:boolean|null;endSuccess?:boolean|null;mobility?:number|null;compatibility?:number|null;autoCompatibility?:number|null;role?:string;mechanisms?:string;strategy?:string;note?:string};
export type Observation={season:number;event:string;team:number;match:string;data:ObservationData;revision:number;updated_at:string};
export type EventTeam={team:number;name:string;epa:number|null;rank:number|null;wins:number|null;losses:number|null;ties:number|null;rp:number|null;profile:ScoutProfile|null};
export type EventMatch={key:string;name:string;red:number[];blue:number[];redScore:number|null;blueScore:number|null;redWin:number|null;status:string;time:number;epa:Record<string,number>};
export type EventLive={teams:EventTeam[];matches:EventMatch[];updated:string;source?:'live'|'snapshot'};
type Obj=Record<string,unknown>;
const obj=(v:unknown):Obj=>v&&typeof v==='object'&&!Array.isArray(v)?v as Obj:{};
const n=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const st=(v:unknown)=>typeof v==='string'?v:'';
export const eventCode=(scope:Scope)=>/^\d{4}[a-z0-9]{1,30}$/.test(scope.event)&&scope.event.startsWith(String(scope.season));
export function parseEventTeam(raw:unknown,scope:Scope):EventTeam|null{
 const x=obj(raw),p=normalizeTeam(raw,scope.season,scope.event);if(!p)return null;
 const record=obj(x.record),total=obj(record.total),qual=obj(record.qual);
 const profile=p.available?{...importProfile(p,new Date().toISOString()),team:p.team,season:scope.season,event:scope.event,revision:0,updated_at:new Date().toISOString()}:null;
 return {team:p.team,name:p.name,epa:p.epa,rank:n(qual.rank),wins:n(total.wins),losses:n(total.losses),ties:n(total.ties),rp:n(qual.rps),profile};
}
function teams(v:unknown):number[]{return Array.isArray(v)?v.map(x=>typeof x==='string'?Number(x.replace(/^frc/,'')):x).filter((x):x is number=>typeof x==='number'&&Number.isInteger(x)&&x>0):[]}
export function parseEventMatch(raw:unknown,scope:Scope):EventMatch|null{
 const x=obj(raw),key=st(x.key);if(x.event!==scope.event||x.year!==scope.season||!key.startsWith(scope.event+'_'))return null;
 const a=obj(x.alliances),r=obj(x.result),p=obj(x.pred),e=obj(x.epas),epa:Record<string,number>={};
 for(const [team,value] of Object.entries(e)){const ep=n(obj(value).epa);if(ep!==null)epa[team]=ep}
 const rs=n(r.red_score),bs=n(r.blue_score),prob=n(p.red_win_prob);
 return {key,name:st(x.match_name)||key.split('_')[1],red:teams(obj(a.red).team_keys),blue:teams(obj(a.blue).team_keys),redScore:rs!==null&&rs>=0?rs:null,blueScore:bs!==null&&bs>=0?bs:null,redWin:prob!==null&&prob>=0&&prob<=1?prob:null,status:st(x.status),time:n(x.time)??n(x.predicted_time)??0,epa}
}
async function fetchOfficialEvent(scope:Scope):Promise<EventLive>{
 if(!eventCode(scope))throw Error('Selecione o código oficial do torneio.');
 const fetchRows=async(path:string,limit:number)=>{const rows:unknown[]=[];for(let offset=0;offset<2000;offset+=limit){const r=await fetch('https://api.statbotics.io/v3/'+path+'?event='+scope.event+'&limit='+limit+'&offset='+offset,{credentials:'omit',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Statbotics: HTTP '+r.status);const d:unknown=await r.json();if(!Array.isArray(d))throw Error('Formato inesperado do Statbotics.');rows.push(...d);if(d.length<limit)break}return rows};
 const [t,m]=await Promise.all([fetchRows('team_events',100),fetchRows('matches',100)]);
 return {teams:t.map(x=>parseEventTeam(x,scope)).filter((x):x is EventTeam=>!!x),matches:m.map(x=>parseEventMatch(x,scope)).filter((x):x is EventMatch=>!!x).sort((a,b)=>a.time-b.time||a.key.localeCompare(b.key)),updated:new Date().toISOString(),source:'live'};
}

export const brazil2026Base='Brasil 2026 - referência 2027';
export const brazil2025Base='Brasil 2025 - REEFSCAPE';
export const consolidated2025=(scope:Scope)=>scope.season===2025&&scope.event===brazil2025Base;
export const consolidated2026=(scope:Scope)=>scope.season===2026&&scope.event===brazil2026Base;
export const syncableEvent=(scope:Scope)=>eventCode(scope)||consolidated2026(scope)||consolidated2025(scope);
const brazilEvents=[{season:2026,event:'2026brba'},{season:2026,event:'2026brsp'}];
const brazil2025Events=[{season:2025,event:'2025brba'},{season:2025,event:'2025brsp'}];
const names:Record<string,string>={'2025brba':'Brasília','2025brsp':'São Paulo','2026brba':'Festival SESI','2026brsp':'Osasco'};
export function combineBrazilEvents(events:EventLive[],scope:Scope):EventLive{
 const ids=[...new Set(events.flatMap(e=>e.teams.map(t=>t.team)))];
 const teams=ids.map(team=>{
  const rows=events.flatMap(e=>e.teams.filter(t=>t.team===team)),ps=rows.map(r=>r.profile).filter((p):p is ScoutProfile=>p!==null);
  const denom=ps.reduce((s,p)=>s+Math.max(1,p.samples),0);
  const avg=(key:'auto_points'|'teleop_points'|'endgame_points')=>ps.reduce((s,p)=>s+p[key]*Math.max(1,p.samples),0)/denom;
  const sum=(key:'wins'|'losses'|'ties')=>rows.every(r=>r[key]!==null)?rows.reduce((s,r)=>s+(r[key]||0),0):null;
  const profile=ps.length?{...ps[0],season:scope.season,event:scope.event,auto_points:avg('auto_points'),teleop_points:avg('teleop_points'),endgame_points:avg('endgame_points'),samples:ps.reduce((s,p)=>s+p.samples,0),note:'Statbotics | Brasil '+scope.season+' | EPA final por evento ponderado por partidas. Parâmetros neutros para fatores não observados.',updated_at:events[0].updated}:null;
  return {team,name:rows[0].name,epa:profile?score(profile):null,rank:null,wins:sum('wins'),losses:sum('losses'),ties:sum('ties'),rp:null,profile}
 }).sort((a,b)=>a.team-b.team);
 const matches=events.flatMap(e=>e.matches.map(m=>({...m,name:(names[m.key.split('_')[0]]||m.key.split('_')[0])+' · '+m.name}))).sort((a,b)=>a.time-b.time||a.key.localeCompare(b.key));
 return {teams,matches,updated:events.map(e=>e.updated).sort()[0],source:events.every(e=>e.source==='live')?'live':'snapshot'};
}
export function historicalSnapshot(scope:Scope):EventLive|null{
 const event=(s:Scope,teams:unknown[],matches:unknown[]):EventLive=>({teams:teams.map(x=>parseEventTeam(x,s)).filter((x):x is EventTeam=>!!x),matches:matches.map(x=>parseEventMatch(x,s)).filter((x):x is EventMatch=>!!x).sort((a,b)=>a.time-b.time||a.key.localeCompare(b.key)),updated:'2026-12-10',source:'snapshot'});
 if(scope.season===2025){
  if(scope.event==='2025brba')return event(scope,brasilia2025Teams,brasilia2025Matches);
  if(scope.event==='2025brsp')return event(scope,saoPaulo2025Teams,saoPaulo2025Matches);
  if(consolidated2025(scope))return combineBrazilEvents([event(brazil2025Events[0],brasilia2025Teams,brasilia2025Matches),event(brazil2025Events[1],saoPaulo2025Teams,saoPaulo2025Matches)],scope);
  return null;
 }
 if(scope.season!==2026)return null;
 if(scope.event==='2026brba')return event(scope,festivalTeams,festivalMatches);
 if(scope.event==='2026brsp')return event(scope,osascoTeams,osascoMatches);
 if(consolidated2026(scope))return combineBrazilEvents([event(brazilEvents[0],festivalTeams,festivalMatches),event(brazilEvents[1],osascoTeams,osascoMatches)],scope);
 return null
}
export async function fetchEvent(scope:Scope):Promise<EventLive>{
 if(!consolidated2026(scope)&&!consolidated2025(scope))return fetchOfficialEvent(scope);
 const events=await Promise.all((consolidated2025(scope)?brazil2025Events:brazilEvents).map(fetchOfficialEvent));
 if(events.some(e=>!e.teams.length||!e.matches.length))throw Error('Resposta incompleta dos regionais de '+scope.season+'.');
 return combineBrazilEvents(events,scope);
}

const mean=(a:number[])=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
const nums=(rows:Observation[],key:keyof ObservationData)=>rows.map(r=>r.data[key]).filter((x):x is number=>typeof x==='number'&&Number.isFinite(x));
export function observationStats(rows:Observation[]){
 const active=rows.filter(r=>r.data.functional), totals=active.filter(r=>r.data.auto!=null&&r.data.teleop!=null&&r.data.endgame!=null).map(r=>r.data.auto!+r.data.teleop!+r.data.endgame!),avg=mean(totals);
 const attempts=nums(rows,'attempts').reduce((s,v)=>s+v,0),successes=nums(rows,'successes').reduce((s,v)=>s+v,0);
 const rate=(key:'autoSuccess'|'endSuccess')=>{const flags=rows.map(r=>r.data[key]).filter((x):x is boolean=>typeof x==='boolean');return flags.length?100*flags.filter(Boolean).length/flags.length:null};
 return {count:rows.length,active:active.length,reliability:rows.length?100*active.length/rows.length:null,auto:mean(nums(active,'auto')),teleop:mean(nums(active,'teleop')),endgame:mean(nums(active,'endgame')),deviation:avg!==null&&totals.length>=2?Math.sqrt(totals.reduce((s,v)=>s+(v-avg)**2,0)/(totals.length-1)):null,defense:mean(nums(active,'defense')),penalties:mean(nums(rows,'penalties')),cycle:mean(nums(active,'cycle')),accuracy:attempts>0?100*successes/attempts:null,mobility:mean(nums(active,'mobility')),compatibility:mean(nums(rows,'compatibility')),autoCompatibility:mean(nums(rows,'autoCompatibility')),autoSuccess:rate('autoSuccess'),endSuccess:rate('endSuccess')};
}
export function combineProfiles(saved:ScoutProfile[],live:EventTeam[],observations:Observation[],scope:Scope,pits:PitProfile[]=[]):ScoutProfile[]{
 const by=new Map(saved.map(p=>[p.team,p]));for(const t of live){if(t.profile){const old=by.get(t.team);if(!old)by.set(t.team,t.profile);else if(fromStatbotics(old.note))by.set(t.team,{...old,auto_points:t.profile.auto_points,teleop_points:t.profile.teleop_points,endgame_points:t.profile.endgame_points,samples:t.profile.samples,name:t.name||old.name})}}
 const ids=new Set([...by.keys(),...observations.map(r=>r.team),...pits.map(r=>r.team)]);
 for(const team of ids){
  const stats=observationStats(observations.filter(r=>r.team===team)),old=by.get(team),pit=pits.find(p=>p.team===team)?.data;
  const phase=(prior:number|undefined,estimate:number|null|undefined,observed:number|null)=>{let sum=0,w=0;if(prior!==undefined){sum+=prior*3;w+=3}if(estimate!=null){sum+=estimate;w++}if(observed!==null){sum+=observed*stats.active;w+=stats.active}return w?sum/w:null};
  const auto=phase(old?.auto_points,pit?.auto,stats.auto),teleop=phase(old?.teleop_points,pit?.teleop,stats.teleop),endgame=phase(old?.endgame_points,pit?.endgame,stats.endgame);
  if(auto===null||teleop===null||endgame===null)continue;
  if(!pit&&!stats.count)continue;
  const base=old??{team,season:scope.season,event:scope.event,name:live.find(t=>t.team===team)?.name||pit?.name||'',auto_points:0,teleop_points:0,endgame_points:0,reliability:100,deviation:null,defense:0,penalties:0,samples:0,note:'Sem perfil prévio',revision:0,updated_at:''};
  const reliability=stats.reliability??pit?.reliability??base.reliability,defense=stats.defense??pit?.defense??base.defense;
  by.set(team,{...base,name:base.name||pit?.name||'',auto_points:auto,teleop_points:teleop,endgame_points:endgame,reliability,deviation:stats.deviation??base.deviation,defense,penalties:stats.penalties??base.penalties,samples:stats.count||base.samples,note:'Scouting combinado | Arena: '+stats.count+' partidas; Pit: '+(pit?'ficha registrada':'sem ficha')+'; '+base.note});
 }
 return [...by.values()].sort((a,b)=>a.team-b.team)
}
export function rankPartners(anchor:ScoutProfile,profiles:ScoutProfile[],observations:Observation[],excluded:number[],pits:PitProfile[]=[]){
 const max=Math.max(1,...profiles.map(score)),phases=['auto_points','teleop_points','endgame_points'] as const,phaseMax=phases.map(k=>Math.max(1,...profiles.map(p=>p[k]))),weak=phases.map((k,i)=>anchor[k]/phaseMax[i]).reduce((b,x,i,a)=>x<a[b]?i:b,0);
 return profiles.filter(p=>p.team!==anchor.team&&!excluded.includes(p.team)).map(p=>{const o=observationStats(observations.filter(r=>r.team===p.team)),pit=pits.find(x=>x.team===p.team)?.data,compatValue=o.compatibility??pit?.compatibility??null,autoCompatValue=o.autoCompatibility??pit?.autoCompatibility??null,power=score(p)*p.reliability/100/max*100,complement=p[phases[weak]]/phaseMax[weak]*100,compat=anchor.team!==9199||compatValue===null?null:compatValue*20,autoCompat=anchor.team!==9199||autoCompatValue===null?null:autoCompatValue*20,defense=o.defense===null&&pit?.defense==null&&p.note.includes('Statbotics |')&&p.defense===0?null:p.defense/Math.max(1,...profiles.map(x=>x.defense))*100,risk=p.penalties/max*100;
 const components=[{v:power,w:55},{v:complement,w:20},{v:defense,w:5},{v:compat,w:12},{v:autoCompat,w:8}].filter((x):x is {v:number;w:number}=>x.v!==null);
 const rating=Math.max(0,components.reduce((s,x)=>s+x.v*x.w,0)/components.reduce((s,x)=>s+x.w,0)-Math.min(15,risk));
 return {profile:p,rating,power,complement,weak:['Autônomo','Teleoperado','Endgame'][weak],stats:o,compat,autoCompat,pit};
 }).sort((a,b)=>b.rating-a.rating||a.profile.team-b.profile.team)
}
