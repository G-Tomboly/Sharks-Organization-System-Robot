import {predict,score,type ScoutProfile} from './match-predictor';
import {observationStats,type Observation,type PitProfile} from './competition-model';
const f=(n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:1});
const tag=(n:number)=>'#'+n;
const ratio=(n:number)=>n/100;
const percent=(n:number)=>f(n*100)+'%';
type Phase='auto'|'teleop'|'endgame';
type Scenario={title:string;description:string;chance:number;margin:number;range:number[];assumption:string};
export function analyzeStrategy(own:ScoutProfile[],opp:ScoutProfile[],ownRed:boolean,observations:Observation[],pits:PitProfile[]){
 if(own.length!==3||opp.length!==3||new Set([...own,...opp].map(p=>p.team)).size!==6)return null;
 const all=[...own,...opp],info=all.map(p=>{
  const obs=observationStats(observations.filter(o=>o.team===p.team)),pit=pits.find(x=>x.team===p.team)?.data;
  const reliability=obs.reliability??pit?.reliability??null,rel=reliability===null?1:ratio(reliability);
  return {p,obs,pit,reliability,rel,expected:score(p)*rel,auto:p.auto_points*rel,teleop:p.teleop_points*rel,endgame:p.endgame_points*rel,defense:obs.defense??pit?.defense??null,compat:obs.compatibility??pit?.compatibility??null,autoCompat:obs.autoCompatibility??pit?.autoCompatibility??null};
 });
 type Info=typeof info[number];
 const ours=info.slice(0,3),theirs=info.slice(3);
 const ranked=(list:Info[],k:'expected'|Phase)=>[...list].sort((a,b)=>b[k]-a[k]||a.p.team-b.p.team);
 const auto=ranked(ours,'auto'),tele=ranked(ours,'teleop'),end=ranked(ours,'endgame'),threats=ranked(theirs,'teleop'),target=threats[0];
 const sum=(list:Info[],k:Phase)=>list.reduce((s,p)=>s+p[k],0);
 const phases=(['auto','teleop','endgame'] as const).map((key,i)=>({key,label:['Autônomo','Teleoperado','Endgame'][i],own:sum(ours,key),opp:sum(theirs,key),delta:sum(ours,key)-sum(theirs,key)}));
 const advantage=[...phases].sort((a,b)=>b.delta-a.delta)[0],weak=[...phases].sort((a,b)=>a.delta-b.delta)[0];
 const simulate=(a:ScoutProfile[],b:ScoutProfile[])=>{const r=ownRed?predict(a,b,3000):predict(b,a,3000);return {chance:ownRed?r.red:r.blue,margin:ownRed?r.redScore-r.blueScore:r.blueScore-r.redScore,range:ownRed?r.redRange:r.blueRange}};
 const base=simulate(own,opp);
 const core=ranked(ours,'expected')[0],backup=ranked(ours.filter(x=>x!==core),'expected')[0];
 const fallback=simulate(own.map(p=>p.team===core.p.team?{...p,auto_points:p.auto_points*.5,teleop_points:p.teleop_points*.5,endgame_points:p.endgame_points*.5}:p),opp);
 const down=simulate(own.map(p=>p.team===core.p.team?{...p,auto_points:0,teleop_points:0,endgame_points:0,defense:0,reliability:0,penalties:0}:p),opp);
 // Defense is not an automatic extra benefit: the original model already includes the profile's defense.
 // The following scenarios explicitly vary ADDITIONAL prevented points and sacrifice half of teleop.
 const defenseCandidates=ours.filter(x=>x.defense!==null&&x.defense>0).map(x=>{
  const loss=x.p.teleop_points*.5*x.p.reliability/100;
  const additional=Math.min(x.defense!,target.p.teleop_points);
  const changed=(gain:number)=>own.map(p=>p.team===x.p.team?{...p,teleop_points:p.teleop_points*.5,defense:p.defense+gain}:p);
  const low=simulate(changed(0),opp),high=simulate(changed(additional),opp);
  return {x,loss,additional,low,high,net:high.margin-base.margin};
 }).sort((a,b)=>b.net-a.net||b.high.chance-a.high.chance);
 const candidate=defenseCandidates[0];
 const scenarios:Scenario[]=[{title:'A · Pontuação e coordenação',description:'Manter a capacidade-base dos três robôs e distribuir rotas sem conflito.',...base,assumption:'Perfis atuais; defesa e penalidades já incluídas pelo simulador.'},{title:'B · Perda parcial de capacidade',description:tag(core.p.team)+' opera com metade da contribuição estimada; '+tag(backup.p.team)+' assume a prioridade.',...fallback,assumption:'Redução hipotética de 50% das três fases do robô principal.'},{title:'C · Robô principal indisponível',description:'Reorganizar a partida sem '+tag(core.p.team)+'.',...down,assumption:'Contribuição e defesa desse robô zeradas; não representa uma previsão de falha.'}];
 if(candidate){scenarios.push({title:'D · Defesa sem ganho adicional',description:tag(candidate.x.p.team)+' sacrifica metade da base teleoperada.',...candidate.low,assumption:'Nenhum ponto adicional impedido além da defesa já modelada.'},{title:'E · Defesa com ganho hipotético',description:tag(candidate.x.p.team)+' reduz o ritmo de pontuação para tentar limitar '+tag(target.p.team)+'.',...candidate.high,assumption:'Metade do teleop sacrificada; até '+f(candidate.additional)+' pontos adicionais de defesa inseridos no modelo. Hipótese, não medida.'})}
 const risks:string[]=[];
 for(const x of ours){
  if(x.reliability===null)risks.push(tag(x.p.team)+': confiabilidade desconhecida; não interpretar o parâmetro neutro como 100% real.');
  else if(x.reliability<85)risks.push(tag(x.p.team)+': confiabilidade '+f(x.reliability)+'% '+(x.obs.reliability!==null?'observada':'estimada no pit')+'; confirmar estado antes da partida.');
  if(x.obs.count<3)risks.push(tag(x.p.team)+': '+x.obs.count+' observações próprias; confirmar capacidades no pit.');
  if(x.p.team!==9199&&x.autoCompat!==null&&x.autoCompat<=2)risks.push(tag(x.p.team)+': compatibilidade de autônomo com Sharks '+f(x.autoCompat)+'/5; revisar conflitos de trajetória.');
  if(x.p.team!==9199&&x.compat!==null&&x.compat<=2)risks.push(tag(x.p.team)+': compatibilidade com Sharks '+f(x.compat)+'/5; combinar funções e comunicação.');
  if(x.pit?.issues)risks.push(tag(x.p.team)+': problema registrado no pit: '+x.pit.issues.slice(0,140));
 }
 const missing=info.filter(x=>x.reliability===null||x.obs.count<3).length;
 const coverage={profiles:6,arena:info.filter(x=>x.obs.count>0).length,pit:info.filter(x=>!!x.pit).length,reliability:info.filter(x=>x.reliability!==null).length};
 const teamNotes=info.map(x=>{
  const ownTeam=ours.includes(x),p=x.p,role=ownTeam?(tele[0]===x?'Pontuador principal':tele[1]===x?'Pontuador de apoio':'Flexível'):'';
  const strengths=[{n:'auto',v:p.auto_points},{n:'teleop',v:p.teleop_points},{n:'endgame',v:p.endgame_points}].sort((a,b)=>b.v-a.v);
  const parts=['Base '+f(score(p))+' pts; maior contribuição absoluta: '+strengths[0].n+'.',x.reliability===null?'Confiabilidade não medida.':'Confiabilidade '+f(x.reliability)+'% ('+(x.obs.reliability!==null?'arena':'pit')+').',x.obs.count+' observações próprias.',x.obs.cycle!==null?'Ciclo observado '+f(x.obs.cycle)+' s.':'',x.obs.accuracy!==null?'Precisão '+f(x.obs.accuracy)+'%.':'',x.defense!==null?'Defesa '+f(x.defense)+' pts ('+(x.obs.defense!==null?'arena':'pit')+').':'Defesa sem medição.',x.pit?.mechanisms?'Mecanismos: '+x.pit.mechanisms.slice(0,85):''];
  return {team:p.team,role,note:parts.filter(Boolean).join(' ').slice(0,500),own:ownTeam};
 });
 const autoNote='Prioridade de autônomo: '+auto.map(x=>tag(x.p.team)+' ('+f(x.auto)+' pts-base ajustados'+(x.obs.autoSuccess!==null?', sucesso observado '+f(x.obs.autoSuccess)+'%':'')+')').join('; ')+'. Confirmar rotinas e posições de partida; separar trajetórias e validar regras da temporada. '+auto.map(x=>x.pit?.autoRoutes?tag(x.p.team)+' declarou: '+x.pit.autoRoutes.slice(0,180):'').filter(Boolean).join(' ');
 const teleNote=tag(tele[0].p.team)+' prioriza pontuação; '+tag(tele[1].p.team)+' mantém ciclos em região distinta; '+tag(tele[2].p.team)+' atua como flexível, apoiando sem bloquear o fluxo. '+tele.map(x=>tag(x.p.team)+': '+f(x.teleop)+' pts-base ajustados'+(x.obs.cycle!==null?', ciclo '+f(x.obs.cycle)+' s':'')+(x.obs.accuracy!==null?', precisão '+f(x.obs.accuracy)+'%':'')).join('; ')+'. Monitorar '+tag(target.p.team)+' (maior teleop estimado adversário). '+(candidate?'Defesa condicional: '+tag(candidate.x.p.team)+' somente se a redução de pontos adversários compensar o sacrifício de pontuação e as regras permitirem.':'Sem evidência de defesa suficiente para recomendar sacrificar pontuação.');
 const endNote='Priorizar ações finais com '+end.map(x=>tag(x.p.team)+' ('+f(x.endgame)+' pts-base ajustados'+(x.obs.endSuccess!==null?', sucesso observado '+f(x.obs.endSuccess)+'%':'')+')').join('; ')+'. Confirmar capacidades, espaço e momento de transição conforme regras do jogo. '+end.map(x=>x.pit?.endgameAbility?tag(x.p.team)+': '+x.pit.endgameAbility.slice(0,160):'').filter(Boolean).join(' ');
 const goal='Plano A: maximizar pontuação coordenada. Chance-base '+percent(base.chance)+'; margem média '+f(base.margin)+' pts. '+(advantage.delta>0?'Explorar vantagem em '+advantage.label+' ('+f(advantage.delta)+' pts).':'Nenhuma fase com vantagem estimada; reduzir interferências e buscar execução confiável.')+' '+(weak.delta<0?'Compensar desvantagem em '+weak.label+' ('+f(weak.delta)+' pts).':'Preservar execução da fase menos favorável: '+weak.label+'.');
 const planB='Se '+tag(core.p.team)+' perder metade da capacidade, chance simulada '+percent(fallback.chance)+'. '+tag(backup.p.team)+' assume prioridade de pontuação, os demais simplificam rotas e preservam o endgame possível. Sem o robô principal, cenário '+percent(down.chance)+'. Confirmar o que ainda funciona e revisar funções antes de executar.';
 const avoid=[...risks,'Evitar colisões entre aliados, infrações e trajetórias incompatíveis. '+(candidate?'Defesa não é automaticamente vantajosa: sacrificar metade do teleop de '+tag(candidate.x.p.team)+' representa cerca de '+f(candidate.loss)+' pontos esperados; testar a compensação.':'Não presumir capacidade defensiva sem dados.')].join('\n');
 return {phases,scenarios,coverage,missing,teamNotes,goal,planB,avoid,autoNote,teleNote,endNote,threats:theirs.map(x=>({team:x.p.team,teleop:x.teleop,auto:x.auto,endgame:x.endgame,issues:x.pit?.issues||''})).sort((a,b)=>b.teleop-a.teleop),candidate:candidate?{team:candidate.x.p.team,loss:candidate.loss,gain:candidate.additional,low:candidate.low.chance,high:candidate.high.chance}:null};
}
