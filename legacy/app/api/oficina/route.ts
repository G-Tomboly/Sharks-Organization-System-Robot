import {env} from 'cloudflare:workers';
import {linkError,seed,sections,areas,options,type Board,type Item} from '../../model';

export const dynamic='force-dynamic';
const respond=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
type Row={body:string,revision:number};
const read=()=>env.DB!.prepare('SELECT body,revision FROM workspace WHERE id=1').first<Row>();
const archived=(item:Item)=>item.section==='Impact'||item.area==='Impact';

function isDate(value:unknown):value is string {
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const time=Date.parse(value+'T12:00:00Z');
 return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
}

function checkBoard(board:Board):string|undefined {
 if(!board||typeof board.goal!=='string'||!board.goal.trim()||!isDate(board.week)||!Array.isArray(board.items))return 'Confira a meta e a semana de referência.';
 const ids=new Set<string>();
 for(const item of board.items){
  if(!item||!sections.includes(item.section)||!areas.includes(item.area)||!options[item.section].includes(item.status))return 'Confira a seção, a área e a etapa do registro.';
  if(!['id','title','owner','block','start','end','note'].every(key=>typeof item[key as keyof Item]==='string')||!item.id||!item.title.trim()||ids.has(item.id))return 'Título ou identificador inválido.';
  ids.add(item.id);
  if(!isDate(item.date)||!isDate(item.week))return 'Informe uma data válida.';
  if([item.begin,item.why,item.place,item.method,item.cost,item.unit,item.version,item.environment,item.evidence,item.predecessors,item.person,item.cause,item.fix,item.matchKind,item.matchTime].some(v=>v!==undefined&&typeof v!=='string'))return 'Campo de planejamento inválido.';
  if(item.begin&&(!isDate(item.begin)||item.begin>item.date))return 'O início planejado precisa ocorrer até o prazo.';
  if(item.cost&&!/^\d+(\.\d{1,2})?$/.test(item.cost))return 'Informe um custo em reais com até duas casas decimais.';
 }
 const relationshipError=linkError(board.items);if(relationshipError)return relationshipError;
 const bookings=board.items.filter(i=>i.section==='Agenda do robô').sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
 const time=/^([01]\d|2[0-3]):[0-5]\d$/;
 if(bookings.some((i,n)=>!time.test(i.start)||!time.test(i.end)||i.start>=i.end||(n>0&&bookings[n-1].date===i.date&&bookings[n-1].end>i.start)))return 'Horário indisponível. Confira o início, o fim e as outras reservas.';
}

export async function GET(){
 let row=await read();
 if(!row){
  await env.DB!.prepare('INSERT OR IGNORE INTO workspace(id,revision,body) VALUES(1,0,?)').bind(JSON.stringify(seed())).run();
  row=await read();
 }
 const data:Board=JSON.parse(row!.body);
 return respond({data:{...data,items:data.items.filter(i=>!archived(i))},revision:row!.revision});
}
export async function PUT(req:Request){
 if(req.headers.get('origin')&&new URL(req.headers.get('origin')!).host!==new URL(req.url).host)return respond({},403);
 let input;try{input=await req.json() as {data:Board,revision:number}|null}catch{return respond({error:'Formato de dados inválido.'},400)}
 if(!input||!Number.isInteger(input.revision))return respond({error:'Versão inválida. Atualize o painel.'},400);
 const board:Board=input.data;
 const error=checkBoard(board);
 if(error)return respond({error},422);
 const conflict=()=>respond({error:'Outra pessoa salvou uma alteração. Reabra o registro atualizado antes de editar.'},409);
 const row=await read();
 if(!row||row.revision!==input.revision)return conflict();
 const historical:Item[]=JSON.parse(row.body).items.filter(archived);
 const data={...board,items:[...board.items,...historical]};
 const result=await env.DB!.prepare('UPDATE workspace SET body=?,revision=revision+1 WHERE id=1 AND revision=?').bind(JSON.stringify(data),input.revision).run();
 return result.meta.changes?respond({revision:input.revision+1}):conflict();
}
