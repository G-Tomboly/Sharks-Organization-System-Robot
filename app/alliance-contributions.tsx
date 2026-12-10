import {score,type ScoutProfile} from './match-predictor';
type Metric='auto_points'|'teleop_points'|'endgame_points'|'total';
const metrics:[Metric,string][]=[['auto_points','Autônomo'],['teleop_points','Teleoperado'],['endgame_points','Endgame'],['total','Total']];
const value=(p:ScoutProfile,k:Metric)=>k==='total'?score(p):p[k];
const f=(n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:1});
const colors=['#D77229','#C8502F','#590C1B'];
export function contributionParts(ids:(number|null)[],profiles:ScoutProfile[],metric:Metric){
 const known=ids.filter((n):n is number=>n!==null).flatMap(n=>{const p=profiles.find(p=>p.team===n);if(!p)return [];const v=value(p,metric);return Number.isFinite(v)&&v>=0?[{team:n,value:v}]:[]}).sort((a,b)=>a.value-b.value||a.team-b.team);
 const total=known.reduce((s,p)=>s+p.value,0);
 const low=known[0]?.value??0,high=known.at(-1)?.value??0;
 return {total,known:known.map(p=>({...p,color:low===high?colors[1]:colors[Math.min(2,Math.round(2*(p.value-low)/(high-low)))],share:total>0?100*p.value/total:0})),missing:ids.filter(n=>n!==null).length-known.length,filled:ids.filter(n=>n!==null).length};
}
export function ContributionBar({ids,profiles,metric,max,compact=false}:{ids:(number|null)[];profiles:ScoutProfile[];metric:Metric;max?:number;compact?:boolean}){
 const a=contributionParts(ids,profiles,metric),label=metrics.find(([k])=>k===metric)?.[1]||metric;
 const scale=Math.max(a.total,max??a.total,1);
 return <div className={'contributionMetric '+(compact?'compact':'')}><div className="contributionHeading"><b>{label}</b><strong>{a.known.length?f(a.total)+' pts':'—'}{a.filled<3||a.missing?'*':''}</strong></div><div className="contributionTrack" aria-label={label+' — '+a.known.map(p=>'Equipe '+p.team+': '+f(p.value)+' pontos').join('; ')}>{a.known.filter(p=>p.value>0).map(p=><span key={p.team} style={{width:(100*p.value/scale)+'%',background:p.color}} title={'#'+p.team+' · '+f(p.value)+' pts · '+f(p.share)+'%'}>{p.value/scale>=.16&&!compact?'#'+p.team:''}</span>)}</div><div className="contributionLegend">{a.known.map(p=><span key={p.team} title={f(p.share)+'% da contribuição conhecida'}><i style={{background:p.color}}/><b>#{p.team}</b> {f(p.value)}{!compact&&<small> · {f(p.share)}%</small>}</span>)}{a.missing>0&&<small>{a.missing} sem perfil</small>}{!a.known.length&&<small>Sem dados de pontuação</small>}</div></div>
}
export function AllianceContributions({alliances,profiles,focusTeams,focusIndex}:{alliances:(number|null)[][];profiles:ScoutProfile[];focusTeams:number[];focusIndex:number}){
 const scales=Object.fromEntries(metrics.map(([k])=>[k,Math.max(1,...alliances.map(a=>contributionParts(a,profiles,k).total))])) as Record<Metric,number>;
 return <section className="draftContributionPanel"><div className="contributionPanelHeader"><div><small>CONTRIBUIÇÃO POR FASE</small><h3>Comparativo das oito alianças</h3><p>Segmentos ordenados da menor para a maior contribuição individual, em cada fase.</p></div><div className="contributionScaleLegend"><span><i style={{background:colors[0]}}/>Menor</span><span><i style={{background:colors[1]}}/>Intermediária</span><span><i style={{background:colors[2]}}/>Maior</span></div></div><div className="contributionMatrixScroll"><div className="contributionMatrix"><div className="contributionMatrixHeader">Aliança</div>{metrics.map(([k,label])=><div className="contributionMatrixHeader" key={k}>{label}</div>)}{alliances.map((a,i)=><div className={'contributionMatrixRow '+(a.includes(9199)?'own':'')} key={i}><div className="contributionAllianceName"><b>A{i+1}</b><small>{a.includes(9199)?'SHARKS':a[0]?'#'+a[0]:'Sem capitão'}</small><small>{a.filter(n=>n!==null).length}/3 robôs</small></div>{metrics.map(([k])=><ContributionBar key={k} ids={a} profiles={profiles} metric={k} max={scales[k]} compact/>)}</div>)}</div></div><p className="contributionFootnote">As barras usam a mesma escala de pontos por fase entre as oito alianças; a cor compara os robôs dentro de cada aliança. Empates recebem a mesma cor. * Aliança incompleta ou dados ausentes. Valores-base estimados, não pontos garantidos.</p>
 <div className="contributionPanelHeader"><div><h3>{focusIndex>=0?'Detalhes da Aliança '+(focusIndex+1):'Contribuição da Sharks'}</h3><p>Participação percentual de cada integrante na base conhecida da aliança.</p></div></div><div className="contributionFocusGrid">{metrics.map(([k])=><ContributionBar key={k} ids={focusTeams} profiles={profiles} metric={k}/>)}</div></section>
}
export function RobotPhaseBars({profile,maxima}:{profile:ScoutProfile;maxima:Record<Metric,number>}){
 return <div className="robotPhaseBars">{metrics.map(([k,label])=>{const n=value(profile,k);const fraction=Math.max(0,Math.min(1,n/Math.max(1,maxima[k])));return <div key={k}><span>{label}</span><b>{f(n)}</b><div className="robotPhaseTrack"><i style={{width:100*fraction+'%',background:'linear-gradient(90deg,#D77229,#C8502F,#590C1B)'}}/></div></div>})}</div>
}
