export type ImportedTeam={team:number;name:string;epa:number|null;auto:number|null;teleop:number|null;endgame:number|null;samples:number;source:string;available:boolean};
type Obj=Record<string,unknown>;
const obj=(v:unknown):Obj=>v&&typeof v==='object'&&!Array.isArray(v)?v as Obj:{};
const finite=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const str=(v:unknown)=>typeof v==='string'?v:'';
export function normalizeTeam(raw:unknown,year:number,event:string):ImportedTeam|null{
 const p=obj(raw),team=finite(p.team);if(team===null||!Number.isInteger(team)||team<1||team>999999||p.year!==year||(event&&p.event!==event))return null;
 const epa=obj(p.epa),b=obj(epa.breakdown),total=finite(obj(epa.total_points).mean)??finite(epa.total_points)??finite(b.total_points),auto=finite(b.auto_points),teleop=finite(b.teleop_points),endgame=finite(b.endgame_points),r=obj(p.record),count=finite(obj(r.total).count)??finite(r.count);
 const samples=count!==null&&Number.isInteger(count)&&count>=0&&count<=10000?count:0;
 return {team,name:(str(p.team_name)||str(p.name)).slice(0,120),epa:total,auto,teleop,endgame,samples,source:event||String(year),available:total!==null&&total>=0&&total<=10000&&[auto,teleop,endgame].every(x=>x!==null&&Math.abs(x)<=10000)&&(Math.max(0,auto||0)+Math.max(0,teleop||0)+Math.max(0,endgame||0)>0||total===0)};
}
export function importProfile(p:ImportedTeam,at:string){
 if(!p.available||p.auto===null||p.teleop===null||p.endgame===null)throw Error('EPA por fase indisponível ou incompatível.');
 const a=Math.max(0,p.auto),t=Math.max(0,p.teleop),e=Math.max(0,p.endgame),sum=a+t+e,factor=sum?(p.epa??sum)/sum:0;return {name:p.name,auto_points:a*factor,teleop_points:t*factor,endgame_points:e*factor,reliability:100,deviation:null,defense:0,penalties:0,samples:p.samples,note:'Statbotics | '+p.source+' | Importado '+at+' | EPA total: '+p.epa+'. Fases originais: '+p.auto+' / '+p.teleop+' / '+p.endgame+'. Fases não negativas ajustadas para conservar o EPA total. Pontos por fase são estimativas EPA, não médias observadas. Confiabilidade 100% é parâmetro neutro para não descontar falhas duas vezes; defesa e penalidades 0 são parâmetros neutros, não medições. Variabilidade padrão do simulador. Partidas: registro da fonte, não observações próprias.'};
}
export const fromStatbotics=(note:string)=>note.startsWith('Statbotics | ');

export async function queryStatbotics(kind:'events'|'teams',year:number,event='',team=''){
 if(!Number.isInteger(year)||year<1992||year>2100||(event&&(!/^\d{4}[a-z0-9]{1,30}$/.test(event)||!event.startsWith(String(year))))||(team&&(!/^\d{1,6}$/.test(team)||Number(team)<1)))throw Error('Confira o número da equipe e o código do torneio.');
 const base='https://api.statbotics.io/v3/';
 const path=kind==='events'?'events?year='+year+'&limit=1000':team?(event?'team_event/'+Number(team)+'/'+event:'team_year/'+Number(team)+'/'+year):event?'team_events?event='+event+'&limit=100':'';
 if(!path)throw Error('Informe uma equipe ou torneio.');
 const r=await fetch(base+path,{credentials:'omit',signal:AbortSignal.timeout(20000),headers:{Accept:'application/json'}});
 if(!r.ok)throw Error(r.status===404?'Nenhum registro encontrado no Statbotics.':r.status===429?'Limite temporário do Statbotics.':'Statbotics indisponível (HTTP '+r.status+').');
 const data:unknown=await r.json();
 if(kind==='events'){if(!Array.isArray(data))throw Error('Formato de eventos inesperado.');return {events:data.flatMap(raw=>{const x=obj(raw),key=str(x.key)||str(x.event);return key.startsWith(String(year))&&/^\d{4}[a-z0-9]{1,30}$/.test(key)?[{key,name:str(x.name)||str(x.event_name)||key,country:str(x.country),state:str(x.state)}]:[]})}}
 const teams=(Array.isArray(data)?data:[data]).map(x=>normalizeTeam(x,year,event)).filter((x):x is ImportedTeam=>x!==null);return {teams:[...new Map(teams.map(t=>[t.team,t])).values()].sort((a,b)=>a.team-b.team)};
}
