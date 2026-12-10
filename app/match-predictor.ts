export type ScoutProfile={season:number;event:string;team:number;name:string;auto_points:number;teleop_points:number;endgame_points:number;reliability:number;deviation:number|null;defense:number;penalties:number;samples:number;note:string;revision:number;updated_at:string};
export const score=(p:ScoutProfile)=>p.auto_points+p.teleop_points+p.endgame_points;
export function predict(red:ScoutProfile[],blue:ScoutProfile[],runs=12000){
 if(red.length!==3||blue.length!==3||new Set([...red,...blue].map(p=>p.team)).size!==6)throw Error('Selecione seis equipes diferentes.');
 const profiles=[...red,...blue];let seed=919927;
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296}
 function normal(){return Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand())}
 function alliance(teams:ScoutProfile[]){
  let auto=0,tele=0,end=0,def=0,foul=0,lost=0;
  for(const p of teams){const base=score(p),sd=p.deviation??Math.max(base*.25,3),uncertainty=Math.max(base*.08,sd)*Math.sqrt(1+1/Math.max(1,p.samples)),live=rand()<p.reliability/100;
   const f=live&&base>0?Math.max(0,1+normal()*uncertainty/base):0;
   auto+=p.auto_points*f;tele+=p.teleop_points*f;end+=p.endgame_points*f;def+=live?p.defense:0;foul+=p.penalties;lost+=live?0:base;
  }return {auto,tele,end,def,foul,lost}
 }
 const n=Math.max(100,Math.min(12000,Math.floor(runs))),rs:number[]=[],bs:number[]=[],factors=[0,0,0,0,0],avg=[0,0],failed=[0,0];let rw=0,bw=0,tie=0;
 for(let i=0;i<n;i++){const r=alliance(red),b=alliance(blue),rd=Math.min(b.tele,r.def),bd=Math.min(r.tele,b.def),rScore=Math.round(r.auto+r.tele+r.end-bd+b.foul),bScore=Math.round(b.auto+b.tele+b.end-rd+r.foul);rs.push(rScore);bs.push(bScore);avg[0]+=rScore;avg[1]+=bScore;failed[0]+=r.lost;failed[1]+=b.lost;
  factors[0]+=r.auto-b.auto;factors[1]+=r.tele-b.tele;factors[2]+=r.end-b.end;factors[3]+=rd-bd;factors[4]+=b.foul-r.foul;
  if(rScore>bScore)rw++;else if(bScore>rScore)bw++;else tie++;
 }
 function interval(values:number[]){values.sort((a,b)=>a-b);return [values[Math.floor(n*.1)],values[Math.floor(n*.9)]]}
 return {red:rw/n,blue:bw/n,tie:tie/n,redScore:avg[0]/n,blueScore:avg[1]/n,redRange:interval(rs),blueRange:interval(bs),factors:['Autônomo','Teleoperado','Endgame','Defesa','Penalidades'].map((label,i)=>({label,delta:factors[i]/n})).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)),redLost:failed[0]/n,blueLost:failed[1]/n,samples:profiles.reduce((s,p)=>s+p.samples,0),weak:profiles.filter(p=>p.samples<3).length,runs:n}
}
