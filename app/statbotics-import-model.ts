export type ImportedTeam={team:number;name:string;epa:number|null;auto:number|null;teleop:number|null;endgame:number|null;samples:number;source:string;available:boolean};
type Obj=Record<string,unknown>;
const obj=(v:unknown):Obj=>v&&typeof v==='object'&&!Array.isArray(v)?v as Obj:{};
const finite=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const str=(v:unknown)=>typeof v==='string'?v:'';
export function normalizeTeam(raw:unknown,year:number,event:string):ImportedTeam|null{
 const p=obj(raw),team=finite(p.team);if(team===null||!Number.isInteger(team)||team<1||team>999999||p.year!==year||(event&&p.event!==event))return null;
 const epa=obj(p.epa),b=obj(epa.breakdown),total=finite(obj(epa.total_points).mean)??finite(epa.total_points)??finite(b.total_points),auto=finite(b.auto_points),teleop=finite(b.teleop_points),endgame=finite(b.endgame_points),r=obj(p.record),count=finite(obj(r.total).count)??finite(r.count);
 const samples=count!==null&&Number.isInteger(count)&&count>=0&&count<=10000?count:0;
 return {team,name:(str(p.team_name)||str(p.name)).slice(0,120),epa:total,auto,teleop,endgame,samples,source:event||String(year),available:total!==null&&[auto,teleop,endgame].every(x=>x!==null&&x>=0&&x<=10000)};
}
export function importProfile(p:ImportedTeam,at:string){
 if(!p.available||p.auto===null||p.teleop===null||p.endgame===null)throw Error('EPA por fase indisponível ou incompatível.');
 return {name:p.name,auto_points:p.auto,teleop_points:p.teleop,endgame_points:p.endgame,reliability:100,deviation:null,defense:0,penalties:0,samples:p.samples,note:'Statbotics | '+p.source+' | Importado '+at+' | EPA total: '+p.epa+'. Pontos por fase são estimativas EPA, não médias observadas. Confiabilidade 100% é parâmetro neutro para não descontar falhas duas vezes; defesa e penalidades 0 são parâmetros neutros, não medições. Variabilidade padrão do simulador. Partidas: registro da fonte, não observações próprias.'};
}
export const fromStatbotics=(note:string)=>note.startsWith('Statbotics | ');
