const URL_BASE='https://xbhpiiihyyauzifxdsqc.supabase.co';
const KEY='sb_publishable_CAFWLOglJqytQrP-h1rVvw_vpa8Rune';
const $=id=>document.getElementById(id);
let session=null,working=false,refreshing=null,report=null,version=0,stream=null,action=null,extraData=null,weekReport=null,requestBusy=false;
try{session=JSON.parse(sessionStorage.getItem('sharks-ponto-session')||'null')}catch{}
function remember(data){session=data;try{data?sessionStorage.setItem('sharks-ponto-session',JSON.stringify(data)):sessionStorage.removeItem('sharks-ponto-session')}catch{}}
function message(s){$('message').textContent=s;$('pointFeedback').textContent=session?s:''}
async function auth(path,body){const r=await fetch(URL_BASE+'/auth/v1/'+path,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.msg||data.message||'Não foi possível autenticar.');return data}
async function token(){if(!session)throw Error('Entre novamente.');if(session.expires_at*1000>Date.now()+30000)return session.access_token;if(!refreshing)refreshing=auth('token?grant_type=refresh_token',{refresh_token:session.refresh_token}).then(data=>{remember({...data,expires_at:data.expires_at||Math.floor(Date.now()/1000)+data.expires_in});return session.access_token}).catch(e=>{remember(null);report=null;closeCamera();render();throw e}).finally(()=>refreshing=null);return refreshing}
async function rpc(name,body){const t=await token();const r=await fetch(URL_BASE+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.message||'Não foi possível concluir.');return data}
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const fmt=s=>new Date(s).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
const duration=n=>{const m=Math.floor(Math.max(0,n)/60);return Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'min'};
function clock(){const d=new Date();$('clock').textContent=d.toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'});$('date').textContent=d.toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'full'})}
clock();setInterval(clock,1000);
function closeCamera(){if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;action=null;$('camera').srcObject=null;$('cameraPanel').hidden=true;$('capture').disabled=true}
function render(){
 const signed=!!session;$('login').hidden=signed;$('dashboard').hidden=!signed;$('identity').textContent=session?.user?.email||'';
 const me=report?.people?.find(p=>p.id===session?.user?.id);
 const ready=!!me&&!working&&!action;
 $('entry').disabled=!ready||me?.open;$('exit').disabled=!ready||!me?.open;
 $('status').textContent=!me?'Aguardando confirmação do acesso':me.open?'Entrada registrada · saída disponível':'Sem entrada registrada · registre a entrada primeiro';$('status').classList.toggle('present',!!me?.open);
 $('logout').disabled=working||requestBusy;
 const entries=(report?.entries||[]).filter(e=>e.user_id===session?.user?.id);$('total').textContent=report?duration(entries.reduce((n,e)=>n+Number(e.seconds),0)):'—';
 $('records').replaceChildren();if(report&&!entries.length){const p=document.createElement('p');p.textContent='Nenhuma marcação neste mês.';$('records').append(p)}
 for(const e of entries){const row=document.createElement('div');row.className='record';const info=document.createElement('div');const entry=document.createElement('strong');entry.textContent='Entrada: '+fmt(e.entered_at);const exit=document.createElement('div');exit.textContent='Saída: '+(e.exited_at?fmt(e.exited_at):'Em aberto');info.append(entry,exit);const total=document.createElement('span');total.textContent=duration(e.seconds);row.append(info,total);$('records').append(row)}
}
async function load(){if(!session)return;const id=++version;try{const d=day();const r=await rpc('sharks_punch_report',{p_start:d.slice(0,7)+'-01',p_end:d});if(id!==version||!session)return;report=r;render();void loadExtras(id)}catch(e){if(id!==version)return;report=null;closeCamera();render();message(e.message)}}
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();if(working)return;working=true;$('loginButton').disabled=true;message('');try{const data=await auth('token?grant_type=password',{email:$('email').value.trim(),password:$('password').value});remember({...data,expires_at:data.expires_at||Math.floor(Date.now()/1000)+data.expires_in});$('password').value='';const access=await rpc('sharks_access',{});if(!access?.can_read){remember(null);throw Error('Conta sem autorização da equipe. Fale com um administrador.')}render();await load()}catch(e){remember(null);report=null;message(e.message)}finally{working=false;$('loginButton').disabled=false;render()}});
async function openCamera(kind){
 if(working||action||!report)return;
 if(!navigator.mediaDevices?.getUserMedia){message('Câmera indisponível. Abra este site no navegador do celular.');return}
 action=kind;working=true;message('');render();$('cameraTitle').textContent=kind==='entrada'?'Registrar entrada':'Registrar saída';
 try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false});$('camera').srcObject=stream;$('cameraPanel').hidden=false;await $('camera').play();$('capture').disabled=false}
 catch(e){closeCamera();message('Não foi possível abrir a câmera. Confira a permissão e tente novamente.')}
 finally{working=false;render()}
}
async function confirmPunch(){
 if(working||!action||!stream)return;
 const kind=action,video=$('camera');if(!video.videoWidth||!video.videoHeight){message('Aguarde a imagem da câmera.');return}
 working=true;$('capture').disabled=true;$('cancelCamera').disabled=true;render();message('Enviando foto e registrando ponto…');
 try{
 const canvas=document.createElement('canvas');const scale=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight));canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
 let photo=canvas.toDataURL('image/jpeg',.75).split(',')[1];if(photo.length>465000)photo=canvas.toDataURL('image/jpeg',.5).split(',')[1];if(photo.length>465000)throw Error('A foto ficou muito grande. Tente novamente.');
 closeCamera();
 const result=await rpc('sharks_punch_photo',{p_action:kind,p_photo:photo});photo='';
 const me=report?.people?.find(p=>p.id===session?.user?.id);if(me)me.open=!result.exited_at;render();message((kind==='entrada'?'Entrada registrada às ':'Saída registrada às ')+fmt(kind==='entrada'?result.entered_at:result.exited_at));await load()
 }catch(e){message(e.message);await load()}finally{working=false;closeCamera();$('cancelCamera').disabled=false;render()}
}
$('entry').onclick=()=>openCamera('entrada');$('exit').onclick=()=>openCamera('saida');$('capture').onclick=confirmPunch;$('cancelCamera').onclick=()=>{if(!working){closeCamera();render()}};
$('refresh').onclick=()=>{if(!working&&!action)load()};
$('logout').onclick=async()=>{if(working||requestBusy)return;const old=session;remember(null);report=null;extraData=null;weekReport=null;$('requestList').replaceChildren();$('calendarGrid').replaceChildren();$('requestForm').reset();$('requestDate').value=day();
$('downloadMonth').onclick=()=>{if(!session||!report)return;const uid=session.user?.id;const records=report.entries.filter(e=>e.user_id===uid);const quote=v=>'"'+String(v).replace(/"/g,'""')+'"';const csv=[['Entrada','Saída','Horas no mês'],...records.map(e=>[fmt(e.entered_at),e.exited_at?fmt(e.exited_at):'Em aberto',duration(Number(e.seconds))])].map(r=>r.map(quote).join(';')).join('\r\n');const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='sharks-meu-ponto-'+day().slice(0,7)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};closeCamera();++version;render();message('');if(old?.access_token)try{await fetch(URL_BASE+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+old.access_token}})}catch{}};
const shift=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const weekStart=d=>shift(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7));
const node=(tag,value)=>{const el=document.createElement(tag);el.textContent=value;return el};
function renderExtras(){
 if(!session)return;
 const uid=session.user?.id,d=day(),goal=extraData?.goals?.find(g=>g.user_id===uid),entries=(report?.entries||[]).filter(e=>e.user_id===uid),weekly=(weekReport?.entries||[]).filter(e=>e.user_id===uid).reduce((n,e)=>n+Number(e.seconds),0);
 $('weekGoal').textContent=goal?(duration(weekly)+' de '+goal.hours+'h nesta semana'):'Meta semanal ainda não configurada.';
 $('goalProgress').style.width=goal?.hours?Math.min(100,weekly/(Number(goal.hours)*3600)*100)+'%':'0%';
 const open=entries.find(e=>!e.exited_at);$('forgotWarning').textContent=open&&Date.parse(report.now)-Date.parse(open.entered_at)>8*3600000?'Existe uma entrada aberta há mais de 8 horas. Confira se esqueceu de registrar a saída.':'';
 const grid=$('calendarGrid');grid.replaceChildren();const first=d.slice(0,7)+'-01',n=new Date(Date.UTC(Number(d.slice(0,4)),Number(d.slice(5,7)),0)).getUTCDate(),offset=(new Date(first+'T12:00:00Z').getUTCDay()+6)%7;$('calendarMonth').textContent=new Date(first+'T12:00:00Z').toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
 for(const w of ['S','T','Q','Q','S','S','D'])grid.append(node('small',w));for(let i=0;i<offset;i++)grid.append(node('span',''));
 for(let i=1;i<=n;i++){const date=first.slice(0,8)+String(i).padStart(2,'0'),lo=Date.parse(date+'T00:00:00-03:00'),hi=lo+86400000;const marked=entries.some(e=>Date.parse(e.entered_at)<hi&&Date.parse(e.exited_at||report.now)>lo);const cell=node('span',String(i));if(marked)cell.className='marked';if(date===d)cell.classList.add('today');grid.append(cell)}
 const sel=$('requestRecord'),old=sel.value;sel.replaceChildren(new Option('Ponto esquecido / novo registro',''));for(const e of entries)sel.add(new Option(fmt(e.entered_at)+' → '+(e.exited_at?fmt(e.exited_at):'Em aberto'),e.id));sel.value=old;
 const list=$('requestList');list.replaceChildren();const mine=(extraData?.requests||[]).filter(r=>r.user_id===uid&&r.kind!=='exclusao');if(!mine.length)list.append(node('p','Nenhuma solicitação.'));for(const r of mine){const row=document.createElement('div');row.className='requestRow';row.append(node('strong',(r.kind==='ausencia'?'Ausência':'Correção')+' · '+r.request_date+' · '+r.status),node('p',r.reason));if(r.review_note)row.append(node('small','Decisão: '+r.review_note));list.append(row)}
}
async function loadExtras(id=version){if(!session)return;try{const d=day(),[x,w]=await Promise.all([rpc('sharks_point_requests_read',{}),rpc('sharks_punch_report',{p_start:weekStart(d),p_end:d})]);if(id!==version||!session)return;extraData=x;weekReport=w;renderExtras()}catch(e){if(id===version)$('requestMessage').textContent=e.message}}
$('requestDate').value=day();
$('requestKind').onchange=()=>{const correction=$('requestKind').value==='correcao';$('correctionFields').hidden=!correction;$('requestEntry').required=correction};
$('requestForm').onsubmit=async ev=>{ev.preventDefault();if(requestBusy||!session)return;requestBusy=true;$('requestSend').disabled=true;$('logout').disabled=true;$('requestMessage').textContent='Enviando…';try{const kind=$('requestKind').value;await rpc('sharks_point_request',{p_kind:kind,p_date:$('requestDate').value,p_reason:$('requestReason').value,p_id:kind==='correcao'?$('requestRecord').value||null:null,p_entry:kind==='correcao'?$('requestEntry').value:null,p_exit:kind==='correcao'?$('requestExit').value||null:null});$('requestReason').value='';$('requestMessage').textContent='Solicitação enviada para análise.';await loadExtras()}catch(e){$('requestMessage').textContent=e.message}finally{requestBusy=false;$('requestSend').disabled=false;$('logout').disabled=working}};
window.addEventListener('pagehide',closeCamera);
render();if(session)load();setInterval(()=>{if(session&&!working&&!action)load()},30000);
