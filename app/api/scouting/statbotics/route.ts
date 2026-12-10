import {NextRequest,NextResponse} from 'next/server';
import {normalizeTeam} from '../../../statbotics-import-model';
const base='https://api.statbotics.io/v3/';
const response=(data:unknown,status=200)=>NextResponse.json(data,{status});
export async function GET(req:NextRequest){
 const q=req.nextUrl.searchParams,year=Number(q.get('year')),kind=q.get('kind'),event=q.get('event')||'',team=q.get('team')||'';
 if(!Number.isInteger(year)||year<1992||year>2100||!['events','teams'].includes(kind||'')||(event&&(!/^\d{4}[a-z0-9]{1,30}$/.test(event)||!event.startsWith(String(year))))||(team&&(!/^\d{1,6}$/.test(team)||Number(team)<1)))return response({error:'Parâmetros inválidos.'},400);
 let path:string;
 if(kind==='events')path='events?year='+year+'&limit=1000';
 else if(team)path=event?'team_event/'+Number(team)+'/'+event:'team_year/'+Number(team)+'/'+year;
 else if(event)path='team_events?event='+event+'&limit=500';
 else return response({error:'Informe o número FRC ou selecione um evento.'},400);
 try{
  const r=await fetch(base+path,{signal:AbortSignal.timeout(12000),next:{revalidate:120},headers:{Accept:'application/json'}});
  if(!r.ok){return response({error:r.status===404?'Nenhum registro encontrado no Statbotics para essa consulta.':r.status===429?'Limite temporário do Statbotics. Tente novamente mais tarde.':'Statbotics indisponível (HTTP '+r.status+').'},r.status===404?404:502)}
  const data:unknown=await r.json();
  if(kind==='events'){if(!Array.isArray(data))return response({error:'Formato inesperado na lista de eventos.'},502);
   const events=data.flatMap(x=>{if(!x||typeof x!=='object')return [];const key=typeof x.key==='string'?x.key:typeof x.event==='string'?x.event:'';if(!key.startsWith(String(year))||!/^\d{4}[a-z0-9]{1,30}$/.test(key))return [];return [{key,name:typeof x.name==='string'?x.name:key,country:typeof x.country==='string'?x.country:'',state:typeof x.state==='string'?x.state:''}]});
   return response({events});
  }
  const rows=Array.isArray(data)?data:[data],teams=rows.map(x=>normalizeTeam(x,year,event)).filter(x=>x!==null);
  return response({teams:[...new Map(teams.map(t=>[t.team,t])).values()].sort((a,b)=>a.team-b.team)});
 }catch{return response({error:'Não foi possível consultar o Statbotics. Confira a conexão e tente novamente.'},502)}
}
