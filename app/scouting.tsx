'use client';
import {useEffect,useState} from 'react';
import seasons from './seasons.json';
type Year=keyof typeof seasons;
export function Scouting(){
 const [year,Y]=useState<Year>('2026'),[remote,R]=useState<{year:string,epa:number,live:boolean}|null>(null);
 useEffect(()=>{let active=true;(async()=>{try{const r=await fetch('https://api.statbotics.io/v3/team_year/9199/'+year,{signal:AbortSignal.timeout(4000)});if(r.ok){const b=await r.json();if(b.team===9199&&String(b.year)===year&&typeof b.epa?.total_points==='number'){if(active)R({year,epa:b.epa.total_points,live:true});return}}}catch{}try{const r=await fetch('/api/temporada.php?ano='+year,{signal:AbortSignal.timeout(4000)});if(r.ok){const v=await r.json();if(active&&typeof v.epa==='number'&&v.live===true)R({year,epa:v.epa,live:true})}}catch{}})();return ()=>{active=false}},[year]);
 const season=seasons[year],stats=remote?.year===year?remote:null,number=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
 return <div className="scout"><div className="panelHead"><h3>Sharks #9199 · Taubaté</h3><label>Temporada <select value={year} onChange={e=>Y(e.target.value as Year)}>{Object.keys(seasons).reverse().map(y=><option key={y}>{y}</option>)}</select></label></div>
 <div className="scoreGrid">{[...season.record,stats?.epa??season.epa].map((n,i)=><div key={i}><strong>{number.format(n)}</strong><span>{['Vitórias','Derrotas','Empates','EPA · Statbotics'][i]}</span></div>)}</div>
 <section className="panel planning"><div className="panelHead"><h3>Eventos oficiais</h3><a href={'https://www.thebluealliance.com/team/9199/'+year} target="_blank" rel="noreferrer">The Blue Alliance</a></div><div className="planScroll"><table><thead><tr><th>Evento</th><th>Ranking na classificatória</th><th>Vitórias – derrotas – empates</th></tr></thead><tbody>{season.events.map(([name,rank,record])=><tr key={name}><td>{name}</td><td>{rank}º</td><td>{record}</td></tr>)}</tbody></table></div></section>
 <section className="panel"><div className="panelHead"><h3>Premiações</h3><a href={'https://frc-events.firstinspires.org/'+year+'/team/9199'} target="_blank" rel="noreferrer">FIRST Events</a></div>{season.awards.length?season.awards.map(([award,event],n)=><div className="row" key={n}><span className="details"><b>{award}</b><small>{event}</small></span></div>):<p>Nenhuma premiação identificada na tabela consultada.</p>}</section>
 <p>Eventos e premiações consultados em 08/12/2026. EPA é a estimativa de contribuição em pontos por partida. {stats?.live?'Consulta ao Statbotics atualizada.':'Exibindo o EPA da última importação.'} <a href={'https://www.statbotics.io/team/9199/'+year} target="_blank" rel="noreferrer">Statbotics</a></p></div>
}
