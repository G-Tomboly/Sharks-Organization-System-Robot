'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpRight,ChevronDown,Download,Flag,FolderOpen,Maximize2,Minimize2,Pause,Play,RefreshCw,Route,Search,SkipBack,Trash2,Upload} from 'lucide-react';
import {getClient,errorMessage} from './supabase';
import {basename,frameAt,planAuto,validateFile,type AutoFile,type Plan,type Pose} from './autonomous-model';
import './autonomous-studio.css';

const table='sharks_autonomous_files';
const palette=['#ff9852','#73e4ff','#edc5ff','#b8ee7d','#ffe390','#ff829d'];
const fmt=(n:number,d=1)=>n.toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const keyOf=(f:AutoFile)=>f.collection+'\n'+f.filename;
const dateFmt=(v:string)=>new Date(v).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'});
const seedCollection='Swerve MK4i';
function RouteMap({plan,time,fit,active}:{plan:Plan;time:number;fit:boolean;active:number}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current;if(!canvas)return;
  const paint=()=>{
   const ctx=canvas.getContext('2d');if(!ctx)return;
   const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
   const dpr=Math.min(2,window.devicePixelRatio||1);
   if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
   ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
   ctx.fillStyle='#121b25';ctx.fillRect(0,0,w,h);
   const routePts=plan.routes.flatMap(r=>r.route.curves.flat());
   let x0=0,x1=16.54,y0=0,y1=8.21;
   if(routePts.length){
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(const p of routePts){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y)}
    if(fit){x0=minX-1.2;x1=maxX+1.2;y0=minY-1.2;y1=maxY+1.2}
    else{x0=Math.min(x0,minX-.6);x1=Math.max(x1,maxX+.6);y0=Math.min(y0,minY-.6);y1=Math.max(y1,maxY+.6)}
   }
   const scale=Math.min((w-66)/(x1-x0),(h-72)/(y1-y0));
   if(scale<=0)return;
   const X=(x:number)=>w/2+(x-(x0+x1)/2)*scale,Y=(y:number)=>h/2-(y-(y0+y1)/2)*scale;
   const line=(ax:number,ay:number,bx:number,by:number,color:string,width=1)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(X(ax),Y(ay));ctx.lineTo(X(bx),Y(by));ctx.stroke()};
   ctx.fillStyle='#1c2935';ctx.fillRect(X(0),Y(8.21),16.54*scale,8.21*scale);
   ctx.fillStyle='#193a5524';ctx.fillRect(X(0),Y(8.21),8.27*scale,8.21*scale);
   ctx.fillStyle='#a72c4320';ctx.fillRect(X(8.27),Y(8.21),8.27*scale,8.21*scale);
   const step=Math.max(.5,Math.pow(10,Math.ceil(Math.log10(24/scale))));
   ctx.font='10px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
   for(let x=Math.ceil(x0/step)*step;x<=x1;x+=step){line(x,y0,x,y1,'#ffffff13');ctx.fillStyle='#8fa6b6';ctx.fillText(fmt(x,step<1?1:0),X(x),h-14)}
   for(let y=Math.ceil(y0/step)*step;y<=y1;y+=step){line(x0,y,x1,y,'#ffffff13');ctx.fillStyle='#8fa6b6';ctx.fillText(fmt(y,step<1?1:0),19,Y(y))}
   ctx.strokeStyle='#8399a8';ctx.lineWidth=1.5;ctx.strokeRect(X(0),Y(8.21),16.54*scale,8.21*scale);
   ctx.setLineDash([5,6]);line(8.27,0,8.27,8.21,'#d4e0e64d');ctx.setLineDash([]);
   ctx.lineJoin='round';ctx.lineCap='round';
   for(let i=0;i<plan.routes.length;i++){
    const {route,step}=plan.routes[i],color=palette[i%palette.length];
    for(const [p0,p1,p2,p3] of route.curves){
     ctx.beginPath();ctx.moveTo(X(p0.x),Y(p0.y));ctx.bezierCurveTo(X(p1.x),Y(p1.y),X(p2.x),Y(p2.y),X(p3.x),Y(p3.y));
     ctx.strokeStyle='#0c121b';ctx.lineWidth=active===step?10:7;ctx.stroke();
     ctx.strokeStyle=color;ctx.lineWidth=active===step?5:3;ctx.stroke();
    }
    const middle=route.samples[Math.floor(route.samples.length/2)],next=route.samples[Math.min(route.samples.length-1,Math.floor(route.samples.length/2)+1)];
    ctx.save();ctx.translate(X(middle.x),Y(middle.y));ctx.rotate(Math.atan2(-(next.y-middle.y),next.x-middle.x));ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(8,0);ctx.lineTo(-5,-5);ctx.lineTo(-5,5);ctx.closePath();ctx.fill();ctx.restore();
    for(const p of route.anchors){ctx.beginPath();ctx.arc(X(p.x),Y(p.y),3.5,0,Math.PI*2);ctx.fillStyle='#15212b';ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke()}
    const start=route.anchors[0];ctx.fillStyle=color;ctx.font='bold 11px system-ui';ctx.fillText(String(i+1),X(start.x)+12,Y(start.y)-12);
    for(const ev of route.events){ctx.fillStyle='#ffe390';ctx.beginPath();ctx.moveTo(X(ev.point.x),Y(ev.point.y)-6);ctx.lineTo(X(ev.point.x)+6,Y(ev.point.y));ctx.lineTo(X(ev.point.x),Y(ev.point.y)+6);ctx.lineTo(X(ev.point.x)-6,Y(ev.point.y));ctx.closePath();ctx.fill()}
   }
   const pose:Pose|undefined=plan.playable?frameAt(plan,time).pose:plan.routes[0]?.route.samples[0];
   if(pose){ctx.save();ctx.translate(X(pose.x),Y(pose.y));ctx.rotate(-pose.heading*Math.PI/180);const size=Math.max(22,.86*scale);
    ctx.shadowColor='#ff8a48';ctx.shadowBlur=10;ctx.fillStyle='#843049';ctx.fillRect(-size/2,-size/2,size,size);ctx.shadowBlur=0;ctx.strokeStyle='#ffe6d3';ctx.lineWidth=2;ctx.strokeRect(-size/2,-size/2,size,size);
    ctx.fillStyle='#0c1520';for(const x of [-size*.40,size*.25])for(const y of [-size*.40,size*.25])ctx.fillRect(x,y,size*.15,size*.15);
    ctx.beginPath();ctx.moveTo(size*.28,0);ctx.lineTo(-size*.08,-size*.22);ctx.lineTo(-size*.08,size*.22);ctx.closePath();ctx.fillStyle='#fff';ctx.fill();ctx.restore();
   }
   ctx.fillStyle='#a9bfce';ctx.font='11px system-ui';ctx.textAlign='left';ctx.fillText('Y ↑  •  X →   /   metros',12,14);
   ctx.strokeStyle='#cbd9e2';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(w-18-scale,h-25);ctx.lineTo(w-18,h-25);ctx.stroke();ctx.textAlign='right';ctx.fillText('1 m',w-18,h-35);
  };
  const observer=new ResizeObserver(paint);observer.observe(canvas);paint();
  return()=>observer.disconnect();
 },[plan,time,fit,active]);
 return <canvas className="autoCanvas" ref={ref} role="img" aria-label="Mapa das trajetórias importadas, em coordenadas métricas, com posição e orientação do robô"/>;
}
export function AutonomousStudio({isAdmin,onScouting}:{isAdmin:boolean;onScouting:()=>void}){
 const [files,setFiles]=useState<AutoFile[]>([]),[loading,L]=useState(true),[busy,B]=useState(false),[error,E]=useState(''),[syncError,SE]=useState(''),[message,M]=useState('');
 const [collection,C]=useState(seedCollection),[newCollection,NC]=useState(''),[kind,K]=useState<'auto'|'path'>('auto'),[selected,S]=useState(''),[query,Q]=useState('');
 const [time,T]=useState(0),[playing,P]=useState(false),[speed,Speed]=useState(1),[fit,F]=useState(true),[present,Present]=useState(false);
 const sequence=useRef(0),mounted=useRef(false),lock=useRef(false);
 const load=useCallback(async()=>{
  const id=++sequence.current;
  try{
   const result:AutoFile[]=[];
   for(let offset=0;;offset+=50){
    const {data,error}=await getClient().from(table).select('collection,filename,kind,payload,source,updated_at').order('collection').order('filename').range(offset,offset+49);
    if(error)throw error;
    if(id!==sequence.current||!mounted.current)return;
    result.push(...(data||[]) as AutoFile[]);if((data||[]).length<50)break;
   }
   if(mounted.current&&id===sequence.current){
    setFiles(old=>old.length===result.length&&old.every((f,i)=>keyOf(f)===keyOf(result[i])&&f.updated_at===result[i].updated_at)?old:result);SE('');
   }
  }catch(e){if(mounted.current&&id===sequence.current)SE(errorMessage(e))}
  finally{if(mounted.current&&id===sequence.current)L(false)}
 },[]);
 useEffect(()=>{mounted.current=true;void load();const timer=window.setInterval(()=>{if(!lock.current)void load()},10000);return()=>{mounted.current=false;++sequence.current;window.clearInterval(timer)}},[load]);
 const collections=useMemo(()=>[...new Set([seedCollection,...files.map(f=>f.collection)])].sort(),[files]);
 const inCollection=useMemo(()=>files.filter(f=>f.collection===collection),[files,collection]);
 const category=useMemo(()=>inCollection.filter(f=>f.kind===kind),[inCollection,kind]);
 const visible=category.filter(f=>basename(f.filename).toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')));
 const current=category.find(f=>keyOf(f)===selected)||category[0];
 const plan=useMemo(()=>current?planAuto(current,inCollection):null,[current,inCollection]);
 useEffect(()=>{P(false);T(0)},[current?.filename,current?.collection,plan]);
 const duration=plan?.duration||0;
 useEffect(()=>{if(!playing||!plan?.playable)return;let id=0,last=performance.now();const tick=(now:number)=>{const elapsed=(now-last)/1000;last=now;T(t=>Math.min(duration,t+elapsed*speed));id=requestAnimationFrame(tick)};id=requestAnimationFrame(tick);return()=>cancelAnimationFrame(id)},[playing,duration,speed,plan?.playable]);
 useEffect(()=>{if(playing&&time>=duration)P(false)},[time,duration,playing]);
 useEffect(()=>{if(!present)return;const old=document.body.style.overflow;document.body.style.overflow='hidden';const fn=(e:KeyboardEvent)=>{if(e.key==='Escape')Present(false)};window.addEventListener('keydown',fn);return()=>{document.body.style.overflow=old;window.removeEventListener('keydown',fn)}},[present]);
 const active=plan?.playable?frameAt(plan,time).step:-1;
 async function importFiles(list:FileList|null,fileKind:'auto'|'path'){
  if(!isAdmin||lock.current||!list?.length)return;
  lock.current=true;B(true);E('');M('');
  const target=newCollection.trim()||collection,good:AutoFile[]=[],bad:string[]=[];
  try{
   if(target.length>100)throw new Error('O nome da coleção pode ter até 100 caracteres.');
   for(const f of Array.from(list)){
    try{
     if(!f.name.toLowerCase().endsWith('.'+fileKind))throw new Error('extensão incompatível');
     if(f.size>2*1024*1024)throw new Error('arquivo maior que 2 MB');
     const payload=validateFile(fileKind,JSON.parse(await f.text()));
     good.push({collection:target,filename:basename(f.name)+'.'+fileKind,kind:fileKind,payload,source:'Importado pela equipe',updated_at:new Date().toISOString()});
    }catch(e){bad.push(f.name+' — '+errorMessage(e))}
   }
   let count=0;const unique=[...new Map(good.map(f=>[keyOf(f),f])).values()];
   // Each original file is persisted separately; failed files never prevent valid siblings from being saved.
   for(const f of unique){const {error}=await getClient().from(table).upsert(f,{onConflict:'collection,filename'});if(error)bad.push(f.filename+' — '+error.message);else count++}
   if(count){C(target);NC('');K(fileKind);S(keyOf(unique[0]));Q('');await load()}
   M(count?count+' arquivo(s) salvo(s) no SOS.': 'Nenhum arquivo salvo.');
   if(bad.length)E(bad.join('\n'));
  }catch(e){E(errorMessage(e))}
  finally{lock.current=false;B(false)}
 }
 async function remove(){
  if(!isAdmin||!current||lock.current||!window.confirm('Remover '+current.filename+' da coleção '+current.collection+'?'))return;
  lock.current=true;B(true);E('');M('');
  try{const {data,error}=await getClient().from(table).delete().eq('collection',current.collection).eq('filename',current.filename).eq('updated_at',current.updated_at).select('filename');if(error||!data?.length)throw new Error(error?.message||'Arquivo alterado em outro aparelho. Atualize a biblioteca.');await load();M('Arquivo removido.')}catch(e){E(errorMessage(e))}finally{lock.current=false;B(false)}
 }
 function download(){if(!current)return;const url=URL.createObjectURL(new Blob([JSON.stringify(current.payload,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=current.filename;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
 return <section className={'autoStudio'+(present?' autoPresent':'')}>
  <header className="autoHero">
   <div><span className="autoEyebrow"><Flag size={14}/> SHARKS #9199 · PROGRAMAÇÃO</span><h2>Autonomous Lab</h2><p>Biblioteca de rotinas, trajetórias e estratégias do robô.</p></div>
   <div className="autoHeroActions">{!present&&<button onClick={onScouting}>Scouting <ArrowUpRight size={16}/></button>}<button className="autoPresentButton" disabled={!current||!plan?.routes.length} onClick={()=>Present(!present)}>{present?<Minimize2 size={17}/>:<Maximize2 size={17}/>} {present?'Sair da apresentação':'Apresentar'}</button></div>
  </header>
  <div className="autoWorkspace">
   {!present&&<div className="autoLibrary">
    <div className="autoLibraryHead"><h3>Biblioteca</h3><button title="Atualizar biblioteca" aria-label="Atualizar biblioteca" disabled={busy} onClick={()=>void load()}><RefreshCw size={17}/></button></div>
    <label className="autoLabel">Coleção<select value={collection} onChange={e=>{C(e.target.value);S('');Q('')}}>{[...new Set([...collections,collection])].map(c=><option key={c}>{c}</option>)}</select></label>
    <div className="autoTabs">{(['auto','path'] as const).map(k=><button key={k} type="button" className={kind===k?'active':''} onClick={()=>{K(k);S('');Q('')}}>{k==='auto'?'Autônomos':'Paths'} <span>{inCollection.filter(f=>f.kind===k).length}</span></button>)}</div>
    <label className="autoSearch"><Search size={15}/><input aria-label="Pesquisar arquivos" placeholder="Pesquisar..." value={query} onChange={e=>Q(e.target.value)}/></label>
    <div className="autoFiles">{loading?<p>Carregando...</p>:visible.length?visible.map(f=><button key={keyOf(f)} className={'autoFile'+(current===f?' active':'')} onClick={()=>S(keyOf(f))}><Route size={18}/><span><b>{basename(f.filename)}</b><small>.{f.kind} · {dateFmt(f.updated_at)}</small></span><ChevronDown size={13}/></button>):<p>Nenhum arquivo {kind==='auto'?' .auto':' .path'} nesta coleção.</p>}</div>
    {isAdmin&&<div className="autoUploadArea"><h4>Importação</h4><label className="autoLabel">Nova coleção (opcional)<input maxLength={100} value={newCollection} placeholder="Ex.: Shark Bot 2027" onChange={e=>NC(e.target.value)} disabled={busy}/></label><p>Arquivos com o mesmo nome na coleção serão atualizados.</p><label className={'autoUpload'+(busy?' disabled':'')}><Upload size={16}/><span><b>Importar .auto</b><small>Vários arquivos de uma vez</small></span><input type="file" multiple accept=".auto" disabled={busy} onChange={e=>{const f=e.currentTarget.files;void importFiles(f,'auto');e.currentTarget.value=''}}/></label><label className={'autoUpload'+(busy?' disabled':'')}><Upload size={16}/><span><b>Importar .path</b><small>Trajetórias originais</small></span><input type="file" multiple accept=".path" disabled={busy} onChange={e=>{const f=e.currentTarget.files;void importFiles(f,'path');e.currentTarget.value=''}}/></label>{busy&&<p role="status">Salvando arquivos...</p>}</div>}
    {message&&<p className="autoMessage" role="status">{message}</p>}
    {syncError&&<p className="autoError" role="alert">Falha na sincronização: {syncError}</p>}{error&&<p className="autoError" role="alert">{error}</p>}
   </div>}
   {current&&plan?<div className="autoViewer">
    <div className="autoRoutineHead"><div><span className="autoEyebrow">{current.collection} · {current.kind==='auto'?'AUTÔNOMO':'TRAJETÓRIA'}</span><h3>{basename(current.filename)}</h3><span className={'autoStatus '+(plan.missing.length?'incomplete':'')}>{plan.missing.length?'Faltam trajetórias':plan.routes.length?'Trajetórias carregadas':'Sem trajetórias'}</span></div>{!present&&<div className="autoFileActions"><button aria-label="Baixar arquivo original" title="Baixar arquivo original" onClick={download}><Download size={18}/></button>{isAdmin&&<button aria-label="Remover arquivo" title="Remover arquivo" disabled={busy} onClick={()=>void remove()}><Trash2 size={17}/></button>}</div>}</div>
    <div className="autoMetrics"><div><small>CAMINHOS</small><strong>{plan.routes.length}<span> / {plan.steps.filter(s=>s.type==='path').length}</span></strong></div><div><small>DISTÂNCIA {plan.missing.length?'PARCIAL':''}</small><strong>{fmt(plan.distance)} <span>m</span></strong></div><div><small>TEMPO {plan.missing.length?'PARCIAL':'ESTIMADO'}</small><strong>{fmt(duration)} <span>s</span></strong></div><div><small>COMANDOS</small><strong>{plan.steps.length}</strong></div></div>
    {plan.missing.length>0&&<div className="autoError"><b>Importe os arquivos .path que faltam nesta coleção:</b> {plan.missing.join(', ')}. A reprodução completa fica disponível quando todos os caminhos estiverem carregados.</div>}
    <div className="autoFieldCard">
     <div className="autoFieldHead"><div><h4>Mapa de trajetórias</h4><small>Coordenadas PathPlanner · escala em metros</small></div><div className="autoFit"><button className={fit?'active':''} onClick={()=>F(true)}>Ajustar rota</button><button className={!fit?'active':''} onClick={()=>F(false)}>Campo</button></div></div>
     <RouteMap plan={plan} time={time} fit={fit} active={active}/>
     <div className="autoPlayback"><button className="autoPlay" disabled={!plan.playable} aria-label={playing?'Pausar':'Reproduzir'} onClick={()=>{if(time>=duration)T(0);P(!playing)}}>{playing?<Pause size={21}/>:<Play size={21}/>}</button><button disabled={!plan.playable} title="Reiniciar" aria-label="Reiniciar" onClick={()=>{P(false);T(0)}}><SkipBack size={18}/></button><span className="autoTime">{fmt(time)} s</span><input aria-label="Tempo da reprodução" type="range" min={0} max={duration||1} step={.02} value={time} disabled={!plan.playable} onChange={e=>{P(false);T(Number(e.target.value))}}/><span className="autoTime">{fmt(duration)} s</span><select aria-label="Velocidade da reprodução" value={speed} onChange={e=>Speed(Number(e.target.value))}><option value={.5}>0,5×</option><option value={1}>1×</option><option value={2}>2×</option></select></div>
     <p className="autoMapNote">Grade de referência, sem obstáculos de temporada. A geometria das curvas vem dos arquivos .path. A reprodução estima velocidade e rotação, sem executar o código Java.</p>
    </div>
    <div className="autoDetails">
     <div className="autoProgram"><h4>Sequência do programa</h4><div className="autoSteps">{plan.steps.map((s,i)=>{const index=plan.routes.findIndex(r=>r.step===i);return <div key={i} className={'autoStep'+(i===active?' running':'')}><span className="autoStepNumber" style={{background:index>=0?palette[index%palette.length]:'#e9e3e0'}}>{String(i+1).padStart(2,'0')}</span><div><small>{s.type==='path'?'PATH':s.type==='named'?'NAMED COMMAND':s.type==='wait'?'WAIT':s.type.toUpperCase()} · {s.group}</small><b>{s.name}{s.type==='wait'?' · '+fmt(s.seconds||0)+' s':''}</b></div>{s.type==='path'&&index<0&&<em>Pendente</em>}</div>})}</div></div>
     <div className="autoInfo"><h4>Sobre esta rotina</h4><div className="autoMeta"><span>Origem</span>{current.source==='https://github.com/sharks9199/Swerve-MK4i'?<a href={current.source} target="_blank" rel="noreferrer">Repositório Sharks <ArrowUpRight size={13}/></a>:<b>Arquivo da equipe</b>}<span>Última atualização</span><b>{dateFmt(current.updated_at)}</b><span>Versão do arquivo</span><b>{String(current.payload.version||'Não informada')}</b></div>{plan.warnings.map(w=><p className="autoNotice" key={w}>{w}</p>)}{plan.routes.some(r=>r.route.events.length>0)&&<div className="autoEvents"><h4>Eventos do caminho</h4>{plan.routes.flatMap((r,i)=>r.route.events.map((e,j)=><p key={i+'-'+j}>{r.route.name} · {e.name}</p>))}</div>}</div>
    </div>
   </div>:<div className="autoEmpty"><FolderOpen size={40}/><h3>{loading?'Carregando...':'Selecione um autônomo'}</h3><p>Os arquivos salvos pela equipe aparecem na biblioteca. Importe a rotina e os caminhos referenciados para visualizar o robô.</p></div>}
  </div>
 </section>;
}
