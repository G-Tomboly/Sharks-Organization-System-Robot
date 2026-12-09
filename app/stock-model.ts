import type {Item,Board} from './model';
export function nonnegative(v?:string){const n=Number(v||0);return Number.isFinite(n)&&n>=0?n:0}
const code=(s?:string)=>(s||'').trim().toUpperCase();
export function linkedStock(p:Item,items:Item[]):Item|undefined{
 if(p.section!=='Compras')return;
 if(p.stockId)return items.find(i=>i.section==='Inventário'&&i.id===p.stockId);
 if(!code(p.code))return;
 const matches=items.filter(i=>i.section==='Inventário'&&code(i.code)===code(p.code));
 return matches.length===1?matches[0]:undefined;
}
export function stockPlan(items:Item[]){
 return items.filter(i=>i.section==='Inventário').map(item=>{
  const physical=Math.floor(nonnegative(item.quantity)),reserved=Math.ceil(nonnegative(item.reserved)),available=physical-reserved;
  const minimum=Math.ceil(nonnegative(item.minimum)),demand=nonnegative(item.weeklyUse),lead=Math.ceil(nonnegative(item.leadDays)),leadDemand=Math.ceil(demand*lead/7);
  const reorder=minimum+leadDemand,target=Math.max(reorder,Math.ceil(nonnegative(item.stockTarget))),pack=Math.max(1,Math.ceil(nonnegative(item.packSize)));
  const orders=items.filter(p=>p.section==='Compras'&&['Solicitado','Em compra'].includes(p.status)&&linkedStock(p,items)?.id===item.id);
  const pending=orders.reduce((s,p)=>s+Math.floor(nonnegative(p.quantity)),0),projected=available+pending;
  const tracked=!!(item.minimum?.trim()||item.stockTarget?.trim()||item.weeklyUse?.trim()||item.reserved?.trim());
  const critical=available<=0;
  const needs=critical||(tracked&&available<=reorder);
  const amount=needs?Math.ceil(Math.max(0,Math.max(target,critical?1:0)-projected)/pack)*pack:0;
  const state=critical?(amount?'Sem saldo':'Sem saldo · pedido pendente'):amount?'Comprar':needs?'Acompanhar reposição':!tracked?'Sem parâmetros':'Estoque adequado';
  return {item,physical,reserved,available,minimum,leadDemand,reorder,target,pack,pending,projected,amount,critical,needs,tracked,state,orders,cost:amount&&item.unitPrice?.trim()?amount*nonnegative(item.unitPrice):null};
 }).sort((a,b)=>Number(b.critical)-Number(a.critical)||Number(b.amount>0)-Number(a.amount>0)||b.amount-a.amount||a.item.title.localeCompare(b.item.title));
}
export function stockWarnings(items:Item[]){return stockPlan(items).filter(p=>p.needs)}
export function stockFieldsError(i:Item,items:Item[]):string|undefined{
 if(i.section==='Inventário'){
  for(const k of ['quantity','minimum','stockTarget','reserved','leadDays','packSize'] as const){const v=i[k];if(v!==undefined&&v!==''&&(!/^\d{1,8}$/.test(v)||Number(v)>99999999))return 'Informe quantidades e prazos inteiros não negativos.'}
  if(i.packSize&&Number(i.packSize)<1)return 'O lote mínimo deve ser maior que zero.';
  for(const k of ['weeklyUse','unitPrice'] as const){const v=i[k];if(v&&(!/^\d{1,8}(\.\d{1,4})?$/.test(v)||!Number.isFinite(Number(v))))return 'Consumo e preço devem ser números não negativos.'}
 }
 if(i.section==='Compras'&&i.stockId){
  if(!items.some(s=>s.section==='Inventário'&&s.id===i.stockId))return 'Selecione um componente válido do estoque.';
  if(!/^\d{1,8}$/.test(i.quantity||'')||Number(i.quantity)<1)return 'Informe a quantidade a comprar.';
 }
}
export function applyStockReceipt(board:Board,next:Item):Board{
 const previous=board.items.find(i=>i.id===next.id);
 const items=board.items.filter(i=>i.id!==next.id);
 if(next.section==='Compras'&&previous?.stockReceipt){
  if(next.status!=='Recebido'||next.quantity!==previous.quantity||next.stockId!==previous.stockId)throw new Error('Recebimento já lançado. Corrija o saldo diretamente no inventário, com justificativa.');
  next={...next,stockReceipt:previous.stockReceipt};
 }
 if(next.section==='Compras'&&next.status==='Recebido'&&previous&&['Solicitado','Em compra'].includes(previous.status)&&!previous.stockReceipt&&next.stockId){
  const stock=items.find(i=>i.id===next.stockId&&i.section==='Inventário');
  if(!stock)throw new Error('Componente vinculado não encontrado.');
  const q=Number(next.quantity),total=nonnegative(stock.quantity)+q;
  if(!Number.isSafeInteger(q)||q<=0||!Number.isSafeInteger(total)||total>99999999)throw new Error('Quantidade de recebimento inválida.');
  const updated={...stock,quantity:String(total),status:stock.status==='Indisponível'?'Disponível':stock.status};
  return {...board,items:[...items.map(i=>i.id===stock.id?updated:i),{...next,stockReceipt:new Date().toISOString()}]};
 }
 return {...board,items:[...items,next]};
}
