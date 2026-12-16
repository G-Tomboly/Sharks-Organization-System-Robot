/** PathPlanner file viewer. Geometry is in meters, in the original WPILib coordinate system. */
export type XY={x:number;y:number};
export type Pose=XY & {heading:number};
export type AutoFile={collection:string;filename:string;kind:'auto'|'path';payload:Record<string,any>;source:string;updated_at:string};
export type Step={type:string;name:string;group:string;seconds?:number;depth:number};
export type Sample=Pose & {s:number;pos:number;t:number;speed:number};
export type Route={name:string;curves:[XY,XY,XY,XY][];anchors:XY[];samples:Sample[];distance:number;duration:number;events:{name:string;point:XY}[];warnings:string[]};
export type Leg={kind:'path'|'wait';start:number;end:number;route?:Route;pose?:Pose;step:number};
export type Plan={steps:Step[];routes:{route:Route;step:number}[];legs:Leg[];missing:string[];warnings:string[];distance:number;duration:number;playable:boolean};
const isObject=(v:unknown):v is Record<string,any>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const isPoint=(v:unknown):v is XY=>isObject(v)&&typeof v.x==='number'&&Number.isFinite(v.x)&&typeof v.y==='number'&&Number.isFinite(v.y);
const finite=(v:unknown,fallback=0)=>typeof v==='number'&&Number.isFinite(v)?v:fallback;
const positive=(v:unknown,fallback:number)=>finite(v)>0?Number(v):fallback;
const distance=(a:XY,b:XY)=>Math.hypot(b.x-a.x,b.y-a.y);
export const basename=(name:string)=>name.replace(/\.(auto|path)$/i,'');
const delta=(a:number,b:number)=>((b-a+180)%360+360)%360-180;
export function validateFile(kind:'auto'|'path',payload:unknown):Record<string,any>{
 if(!isObject(payload))throw new Error('JSON inválido.');
 if(kind==='auto'){
  if(payload.choreoAuto)throw new Error('Autônomo Choreo: este visualizador recebe caminhos .path do PathPlanner.');
  if(!isObject(payload.command)||typeof payload.command.type!=='string')throw new Error('Arquivo .auto sem comando PathPlanner.');
 }else{
  if(!Array.isArray(payload.waypoints)||payload.waypoints.length<2||payload.waypoints.some((w:any)=>!isObject(w)||!isPoint(w.anchor)||(w.prevControl!=null&&!isPoint(w.prevControl))||(w.nextControl!=null&&!isPoint(w.nextControl))))throw new Error('Arquivo .path sem waypoints e controles Bézier válidos.');
 }
 return payload;
}
export function readSteps(node:unknown,depth=0,group='Sequencial'):Step[]{
 if(!isObject(node)||depth>40)return [{type:'unknown',name:'Comando não reconhecido',group,depth}];
 const data=isObject(node.data)?node.data:{};
 const type=String(node.type||'unknown').toLowerCase();
 if(type==='path')return [{type,name:String(data.pathName||''),group,depth}];
 if(type==='named')return [{type,name:String(data.name||'Comando nomeado'),group,depth}];
 if(type==='wait')return [{type,name:'Aguardar',seconds:Math.max(0,finite(data.waitTime)),group,depth}];
 if(Array.isArray(data.commands)){
  const label:Record<string,string>={sequential:'Sequencial',parallel:'Paralelo',race:'Race',deadline:'Deadline'};
  return data.commands.flatMap((child:unknown)=>readSteps(child,depth+1,label[type]||type));
 }
 return [{type,name:type,group,depth}];
}
function groupWarnings(node:unknown,out=new Set<string>(),depth=0):Set<string>{
 if(!isObject(node)||depth>40)return out;
 const type=String(node.type).toLowerCase();
 if(['parallel','race','deadline'].includes(type))out.add('Grupos '+type+': a ordem e a duração reais dependem dos comandos executados no robô.');
 if(Array.isArray(node.data?.commands))for(const child of node.data.commands)groupWarnings(child,out,depth+1);
 return out;
}
export function makeRoute(name:string,payload:Record<string,any>):Route{
 const file=validateFile('path',payload),wp=file.waypoints;
 const curves:[XY,XY,XY,XY][]=[],anchors:XY[]=wp.map((w:any)=>w.anchor);
 const warnings=new Set<string>();
 const rotations:{pos:number;deg:number}[]=[];
 const addRotation=(pos:number,value:unknown)=>{if(typeof value==='number'&&Number.isFinite(value))rotations.push({pos,deg:value})};
 addRotation(0,file.idealStartingState?.rotation??file.previewStartingState?.rotation);
 for(const r of Array.isArray(file.rotationTargets)?file.rotationTargets:[])if(typeof r?.waypointRelativePos==='number')addRotation(r.waypointRelativePos,r.rotationDegrees);
 addRotation(wp.length-1,file.goalEndState?.rotation);
 rotations.sort((a,b)=>a.pos-b.pos);
 function headingAt(pos:number,tangent:number){
  if(!rotations.length)return tangent;
  if(pos<=rotations[0].pos)return rotations[0].deg;
  for(let i=1;i<rotations.length;i++){const a=rotations[i-1],b=rotations[i];if(pos<=b.pos)return a.deg+delta(a.deg,b.deg)*(pos-a.pos)/Math.max(1e-9,b.pos-a.pos)}
  return rotations[rotations.length-1].deg;
 }
 if(!rotations.length)warnings.add('Rotação não informada: direção tangente usada como referência.');
 if(file.pointTowardsZones?.length)warnings.add('Zonas Point Towards exigem a geração de trajetória original do PathPlanner.');
 const global=file.globalConstraints||{};
 if(global.unlimited||!positive(global.maxVelocity,0)||!positive(global.maxAcceleration,0))warnings.add('Limites incompletos: velocidade estimada com valores de referência.');
 const constraints=(pos:number)=>{
  let v=positive(global.maxVelocity,2),a=positive(global.maxAcceleration,2),omega=positive(global.maxAngularVelocity,360);
  for(const z of Array.isArray(file.constraintZones)?file.constraintZones:[])if(pos>=z.minWaypointRelativePos&&pos<=z.maxWaypointRelativePos&&!z.constraints?.unlimited){
   v=Math.min(v,positive(z.constraints?.maxVelocity,v));a=Math.min(a,positive(z.constraints?.maxAcceleration,a));omega=Math.min(omega,positive(z.constraints?.maxAngularVelocity,omega));
  }
  return {v,a,omega};
 };
 const samples:Sample[]=[];
 for(let i=0;i<wp.length-1;i++){
  const p0=anchors[i],p3=anchors[i+1],p1:XY=wp[i].nextControl||p0,p2:XY=wp[i+1].prevControl||p3;
  curves.push([p0,p1,p2,p3]);
  const n=Math.max(24,Math.min(500,Math.ceil((distance(p0,p1)+distance(p1,p2)+distance(p2,p3))/.035)));
  for(let j=i===0?0:1;j<=n;j++){
   const t=j/n,u=1-t,pos=i+t;
   const x=u*u*u*p0.x+3*u*u*t*p1.x+3*u*t*t*p2.x+t*t*t*p3.x,y=u*u*u*p0.y+3*u*u*t*p1.y+3*u*t*t*p2.y+t*t*t*p3.y;
   const dx=3*u*u*(p1.x-p0.x)+6*u*t*(p2.x-p1.x)+3*t*t*(p3.x-p2.x),dy=3*u*u*(p1.y-p0.y)+6*u*t*(p2.y-p1.y)+3*t*t*(p3.y-p2.y);
   const last=samples.at(-1),s=(last?.s||0)+(last?distance(last,{x,y}):0);
   samples.push({x,y,heading:headingAt(pos,Math.atan2(dy,dx)*180/Math.PI),s,pos,t:0,speed:constraints(pos).v});
  }
 }
 const first=samples[0],last=samples[samples.length-1];
 first.speed=Math.min(first.speed,Math.max(0,finite(file.idealStartingState?.velocity)));
 last.speed=Math.min(last.speed,Math.max(0,finite(file.goalEndState?.velocity)));
 for(let i=1;i<samples.length;i++){const a=samples[i-1],b=samples[i],acc=Math.min(constraints(a.pos).a,constraints(b.pos).a);b.speed=Math.min(b.speed,Math.sqrt(a.speed*a.speed+2*acc*(b.s-a.s)))}
 for(let i=samples.length-2;i>=0;i--){const a=samples[i],b=samples[i+1],acc=Math.min(constraints(a.pos).a,constraints(b.pos).a);a.speed=Math.min(a.speed,Math.sqrt(b.speed*b.speed+2*acc*(b.s-a.s)))}
 for(let i=1;i<samples.length;i++){const a=samples[i-1],b=samples[i],ds=b.s-a.s;const travel=ds>0?2*ds/Math.max(.001,a.speed+b.speed):0;const rotate=Math.abs(delta(a.heading,b.heading))/Math.min(constraints(a.pos).omega,constraints(b.pos).omega);b.t=a.t+Math.max(travel,rotate)}
 const events:{name:string;point:XY}[]=[];
 for(const e of Array.isArray(file.eventMarkers)?file.eventMarkers:[]){const pos=e?.waypointRelativePos;if(typeof pos!=='number'||!Number.isFinite(pos))continue;const near=samples.reduce((a,b)=>Math.abs(b.pos-pos)<Math.abs(a.pos-pos)?b:a);events.push({name:String(e.name||e.command?.data?.name||'Evento'),point:near})}
 return {name,curves,anchors,samples,distance:last.s,duration:last.t,events,warnings:[...warnings]};
}
export function planAuto(auto:AutoFile,files:AutoFile[]):Plan{
 const steps=auto.kind==='path'?[{type:'path',name:basename(auto.filename),group:'Trajetória',depth:0}]:readSteps(auto.payload.command);
 const routes:Plan['routes']=[],legs:Leg[]=[],missing=new Set<string>(),warnings=auto.kind==='auto'?groupWarnings(auto.payload.command):new Set<string>();
 let total=0,time=0,last:Pose|undefined;
 const cache=new Map<string,Route>();
 const paths=new Map(files.filter(f=>f.collection===auto.collection&&f.kind==='path').map(f=>[basename(f.filename),f]));
 for(let i=0;i<steps.length;i++){
  const step=steps[i];
  if(step.type==='path'){
   const file=paths.get(step.name);
   if(!file){missing.add(step.name||'(sem nome)');continue}
   try{
    let route=cache.get(step.name);if(!route){route=makeRoute(step.name,file.payload);cache.set(step.name,route)}
    routes.push({route,step:i});route.warnings.forEach(w=>warnings.add(w));
    if(last&&distance(last,route.samples[0])>.05)warnings.add('Existem caminhos com pontos inicial e final diferentes. O visor não desenha conexões inexistentes.');
    const end=time+route.duration;legs.push({kind:'path',start:time,end,route,step:i});time=end;total+=route.distance;last=route.samples.at(-1);
   }catch{missing.add(step.name+' (arquivo inválido)')}
  }else if(step.type==='wait'){const end=time+(step.seconds||0);legs.push({kind:'wait',start:time,end,pose:last,step:i});time=end}
  else if(step.type==='named')warnings.add('Comandos nomeados aparecem na sequência. A duração e os movimentos programados em Java não estão contidos nos arquivos.');
  else warnings.add('Há comandos cujo comportamento não está disponível nos arquivos importados.');
 }
 const complicated=auto.kind==='auto'&&groupWarnings(auto.payload.command).size>0;
 return {steps,routes,legs,missing:[...missing],warnings:[...warnings],distance:total,duration:time,playable:routes.length>0&&!missing.size&&!complicated&&time>0};
}
export function poseAt(route:Route,time:number):Pose{
 const p=route.samples;
 if(time<=0)return p[0];if(time>=route.duration)return p[p.length-1];
 let lo=0,hi=p.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(p[mid].t<time)lo=mid;else hi=mid}
 const a=p[lo],b=p[hi],k=(time-a.t)/Math.max(1e-9,b.t-a.t);
 return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,heading:a.heading+delta(a.heading,b.heading)*k};
}
export function frameAt(plan:Plan,time:number):{pose:Pose|undefined;step:number}{
 const leg=plan.legs.find(l=>time<l.end)||plan.legs.at(-1);
 if(!leg)return {pose:undefined,step:-1};
 return {pose:leg.route?poseAt(leg.route,time-leg.start):leg.pose||plan.routes[0]?.route.samples[0],step:leg.step};
}
