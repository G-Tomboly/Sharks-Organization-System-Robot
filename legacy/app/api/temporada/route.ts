import seasons from '../../seasons.json';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 const year=new URL(req.url).searchParams.get('ano')||'2026';
 if(!Object.hasOwn(seasons,year))return Response.json({error:'Temporada indisponível.'},{status:400});
 const snapshot=seasons[year as keyof typeof seasons];
 let epa=snapshot.epa,live=false;
 try{
  const r=await fetch('https://api.statbotics.io/v3/team_year/9199/'+year,{signal:AbortSignal.timeout(4000)});
  if(r.ok){const body=await r.json() as {team:number,year:number,epa?:{total_points:number}};if(body.team===9199&&String(body.year)===year&&typeof body.epa?.total_points==='number'){epa=body.epa.total_points;live=true}}
 }catch{}
 return Response.json({epa,live},{headers:{'Cache-Control':live?'public, max-age=900':'no-store'}});
}
