import {areaLabel} from './model';
import {areas,options,monday,type Item,type Board} from './model';
export type ImportSection='Inventário'|'Compras'|'Testes';
export const isImportSection=(s:string):s is ImportSection=>['Inventário','Compras','Testes'].includes(s);
export type Sheet={name:string;rows:string[][]};
export const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
type Field=keyof Item|'unitCost';
const common:Partial<Record<Field,string[]>>={title:['nome','titulo','item','produto','componente','peca','material','descricao','name','product','item name'],area:['area','setor','departamento'],owner:['responsavel','solicitante','executor','owner'],date:['data','date','data do teste','data da compra','prazo'],status:['status','situacao','etapa','estado'],note:['observacoes','observacao','detalhes','notas','comentarios','descricao adicional'],code:['codigo','sku','part number','pn','referencia','cod','id do produto'],category:['categoria','tipo','grupo'],supplier:['fornecedor','loja','vendor','supplier'],evidence:['link','url','link do produto','evidencia','link de evidencia'],quantity:['quantidade','qtd','qtde','estoque','qty','quantity','saldo','unidades']};
const maps:Record<ImportSection,Partial<Record<Field,string[]>>>={
 'Inventário':{...common,minimum:['estoque minimo','minimo','min','qtd minima'],location:['local','localizacao','prateleira','armario','location'],manufacturer:['fabricante','marca','brand','manufacturer']},
 'Compras':{...common,cost:['valor total','custo total','total','custo previsto','custo','valor','preco total','total r'],unitCost:['valor unitario','preco unitario','custo unitario','unit price','preco','preco un','valor un']},
 'Testes':{title:['teste','nome do teste','titulo','nome','test','descricao','cenario','caso de teste'],area:common.area,owner:common.owner,date:common.date,status:['resultado','status','situacao','etapa','pass fail','result'],note:['observacoes','detalhes','procedimento','resultado detalhado','notas','comentarios','criterio de aceitacao'],unit:['subsistema','sistema','subsystem'],version:['versao','configuracao','version'],environment:['ambiente','environment','local do teste'],evidence:common.evidence}
};
const headerKey=(v:string)=>norm(v).replace(/\s+(?:brl|r|rs|un|unidades)\s*$/,'').trim();
export function guessColumns(section:ImportSection,row:string[]):(Field|'')[]{return row.map(h=>{const n=headerKey(h);if(!n)return '';return (Object.entries(maps[section]).find(([,aliases])=>aliases.some(a=>headerKey(a)===n))?.[0]||'') as Field|''})}
export function findHeader(section:ImportSection,rows:string[][]){let best=-1,score=0;rows.slice(0,30).forEach((r,i)=>{const m=new Set(guessColumns(section,r).filter(Boolean));const n=m.size+(m.has('title')?4:0);if(m.has('title')&&n>score){score=n;best=i}});return best;}
export const fieldLabels:Record<string,string>={title:'Nome / título',area:'Área',owner:'Responsável',date:'Data',status:'Situação / resultado',note:'Observações',code:'Código',category:'Categoria',supplier:'Fornecedor',evidence:'Link',quantity:'Quantidade',minimum:'Estoque mínimo',location:'Localização',manufacturer:'Fabricante',cost:'Valor total',unitCost:'Preço unitário',unit:'Subsistema',version:'Versão',environment:'Ambiente'};
export const fieldChoices=(section:ImportSection)=>Object.keys(maps[section]) as Field[];
function dateValue(v:string){let s=v.trim();const m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);if(m)s=`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;else if(/^\d{4,6}(\.\d+)?$/.test(s)&&Number(s)>10000&&Number(s)<100000)s=new Date(Date.UTC(1899,11,30)+Math.floor(Number(s))*86400000).toISOString().slice(0,10);else if(/^\d{4}-\d{2}-\d{2}T/.test(s))s=s.slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s?s:'';}
function numberValue(v:string){let s=v.trim().replace(/R\$|\s/g,'');if(s.includes(',')&&s.includes('.'))s=s.lastIndexOf(',')>s.lastIndexOf('.')?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'');else s=s.replace(',','.');return /^\d+(\.\d+)?$/.test(s)&&Number.isFinite(Number(s))?Number(s):NaN;}
const statusAliases:Record<ImportSection,Record<string,string>>={'Inventário':{'ok':'Disponível','em estoque':'Disponível','available':'Disponível','sem estoque':'Indisponível','emprestado':'Em uso'},'Compras':{'pendente':'Solicitado','solicitada':'Solicitado','comprado':'Em compra','comprada':'Em compra','entregue':'Recebido','recebida':'Recebido','pago':'Em compra'},'Testes':{'pass':'Aprovado','passou':'Aprovado','ok':'Aprovado','sucesso':'Aprovado','aprovada':'Aprovado','fail':'Reprovado','falhou':'Reprovado','falha':'Reprovado','reprovada':'Reprovado','pendente':'Planejado','nao realizado':'Planejado'}};
export type ImportRow={source:string;item:Item;errors:string[];warnings:string[];provided:Field[]};
export function convertRows(section:ImportSection,sheet:Sheet,header:number,mapping:(Field|'')[],board:Board,today:string,id:()=>string):ImportRow[]{
 const result:ImportRow[]=[];
 for(let n=header+1;n<sheet.rows.length;n++){
 const r=sheet.rows[n];if(!r.some(v=>v.trim()))continue;
 const v:Partial<Record<Field,string>>={};mapping.forEach((k,i)=>{if(k&&r[i]?.trim())v[k]=[v[k],r[i].trim()].filter(Boolean).join(k==='note'?' | ':' ')});
 if(!v.title&&Object.keys(v).length===0)continue;
 if(v.title&&['total','subtotal','total geral'].includes(norm(v.title)))continue;
 const errors:string[]=[],warnings:string[]=[];const date=v.date?dateValue(v.date):today;
 const item:Item={id:id(),section,title:v.title||'',area:'',status:options[section][0],owner:v.owner||'',date:date||today,week:monday(date||today),start:'',end:'',note:v.note||'',block:''};
 if(!item.title)errors.push('Nome ausente');if(!date)errors.push('Data inválida');if(!v.date)warnings.push('Data de importação usada');
 if(v.area){item.area=areas.find(a=>[a,areaLabel(a)].some(label=>norm(label)===norm(v.area!)))||'';if(!item.area)warnings.push('Área não reconhecida: '+v.area)}
 if(v.status){const status=options[section].find(a=>norm(a)===norm(v.status!))||statusAliases[section][norm(v.status)];if(status)item.status=status;else errors.push('Situação desconhecida: '+v.status);}
 for(const k of ['code','category','supplier','manufacturer','location','version','evidence'] as const)if(v[k])item[k]=v[k];
 if(item.evidence&&!/^https?:\/\//i.test(item.evidence))errors.push('Link deve começar com http:// ou https://');
 for(const k of ['quantity','minimum'] as const){if(v[k]){const q=numberValue(v[k]!);if(!Number.isSafeInteger(q)||q<0||q>99999999)errors.push('Quantidade inválida: '+v[k]);else item[k]=String(q)}}
 if(section==='Inventário'&&item.quantity===undefined){item.quantity='0';warnings.push('Quantidade ausente: 0 (somente catálogo)')}
 if(section==='Inventário'&&!v.status)item.status=Number(item.quantity)>0?'Disponível':'Indisponível';
 if(section==='Compras'&&(v.cost||v.unitCost)){const value=v.cost?numberValue(v.cost):numberValue(v.unitCost!)*Number(item.quantity??1);if(!Number.isFinite(value)||value<0||value>1e12)errors.push('Valor monetário inválido');else item.cost=value.toFixed(2);if(!v.cost&&item.quantity===undefined)warnings.push('Preço unitário considerado para 1 unidade');}
 if(section==='Testes'){
 if(v.unit){const units=board.items.filter(i=>i.section==='Subsistemas'&&norm(i.title)===norm(v.unit!));if(units.length===1){item.unit=units[0].id;if(!item.version&&item.status==='Planejado') {item.version=units[0].version||'';warnings.push('Versão atual do subsistema utilizada')}}else errors.push('Subsistema não encontrado ou ambíguo: '+v.unit);}
 if(v.environment){const aliases:Record<string,string>={'real':'Robô real','robo':'Robô real','sim':'Simulação','simulator':'Simulação','bench':'Bancada'};item.environment=['Robô real','Simulação','Bancada'].find(a=>norm(a)===norm(v.environment!))||aliases[norm(v.environment)]||'';if(!item.environment)errors.push('Ambiente desconhecido');}
 if((item.unit||item.status!=='Planejado')&&!item.environment)errors.push('Informe o ambiente do teste');if(item.unit&&!item.version)errors.push('Informe a versão do subsistema');
 }
 result.push({source:`${sheet.name} · linha ${n+1}`,item,errors,warnings,provided:Object.keys(v) as Field[]});
 }
 return result;
}
export function identity(i:Item){return [i.section,i.section==='Inventário'?(i.code?`codigo:${norm(i.code)}`:`nome:${norm(i.title)}|${norm(i.location||'')}`):`${norm(i.title)}|${i.date}|${i.section==='Testes'?`${i.unit||''}|${norm(i.version||'')}|${norm(i.environment||'')}`:`${norm(i.code||'')}|${norm(i.supplier||'')}`} `].join('|')}
export function parseCsv(text:string):string[][]{const sample=text.split(/\r?\n/).filter(x=>x.trim()).slice(0,10).map(x=>x.replace(/"(?:[^"]|"")*"/g,''));const scores=[';','\t',','].map(sep=>({sep,score:sample.reduce((n,r)=>n+(r.includes(sep)?1:0),0)}));const sep=scores.sort((a,b)=>b.score-a.score)[0].sep;let q=false,v='',r:string[]=[],out:string[][]=[];for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(q&&text[i+1]==='"'){v+='"';i++}else q=!q;}else if(!q&&c===sep){r.push(v);v=''}else if(!q&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;r.push(v);out.push(r);r=[];v=''}else v+=c;}if(q)throw Error('CSV com aspas não fechadas.');if(r.length||v){r.push(v);out.push(r)}return out;}
