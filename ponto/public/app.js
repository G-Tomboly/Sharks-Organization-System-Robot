const URL_BASE='https://xbhpiiihyyauzifxdsqc.supabase.co';
const KEY='sb_publishable_CAFWLOglJqytQrP-h1rVvw_vpa8Rune';
const $=id=>document.getElementById(id);
let session=null,working=false,refreshing=null,report=null,version=0,stream=null,action=null,adminReport=null,editing=null,adminBusy=false,adminVersion=0,auditVersion=0,photoVersion=0;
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
 $('adminRecords').hidden=!(signed&&report?.role==='admin');if(signed&&report?.role==='admin'&&!adminReport&&!adminBusy)void loadAdmin();
 const me=report?.people?.find(p=>p.id===session?.user?.id);
 const ready=!!me&&!working&&!action;
 $('entry').disabled=!ready||me?.open;$('exit').disabled=!ready||!me?.open;
 $('status').textContent=!me?'Aguardando confirmação do acesso':me.open?'Entrada registrada · saída disponível':'Sem entrada registrada · registre a entrada primeiro';$('status').classList.toggle('present',!!me?.open);
 $('logout').disabled=working||adminBusy;
 const entries=(report?.entries||[]).filter(e=>e.user_id===session?.user?.id);$('total').textContent=report?duration(entries.reduce((n,e)=>n+Number(e.seconds),0)):'—';
 $('records').replaceChildren();if(report&&!entries.length){const p=document.createElement('p');p.textContent='Nenhuma marcação neste mês.';$('records').append(p)}
 for(const e of entries){const row=document.createElement('div');row.className='record';const info=document.createElement('div');const entry=document.createElement('strong');entry.textContent='Entrada: '+fmt(e.entered_at);const exit=document.createElement('div');exit.textContent='Saída: '+(e.exited_at?fmt(e.exited_at):'Em aberto');info.append(entry,exit);const total=document.createElement('span');total.textContent=duration(e.seconds);row.append(info,total);$('records').append(row)}
}
async function load(){if(!session)return;const id=++version;try{const d=day();const r=await rpc('sharks_punch_report',{p_start:d.slice(0,7)+'-01',p_end:d});if(id!==version||!session)return;report=r;render()}catch(e){if(id!==version)return;report=null;closeCamera();render();message(e.message)}}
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
$('logout').onclick=async()=>{if(working||adminBusy)return;const old=session;remember(null);report=null;adminReport=null;editing=null;++adminVersion;++auditVersion;++photoVersion;$('adminEdit').hidden=true;$('adminPhoto').hidden=true;$('adminImage').removeAttribute('src');$('adminList').replaceChildren();closeCamera();++version;render();message('');if(old?.access_token)try{await fetch(URL_BASE+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+old.access_token}})}catch{}};
const localTime=s=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(s)).replace(' ','T');
$('adminStart').value=day().slice(0,7)+'-01';$('adminEnd').value=day();
function adminMessage(s){$('adminMessage').textContent=s}
function node(tag,content){const el=document.createElement(tag);el.textContent=content;return el}
function btn(label,click){const b=node('button',label);b.type='button';b.onclick=click;return b}
function renderAdmin(){
 const list=$('adminList');list.replaceChildren();if(!adminReport)return;
 const sel=$('adminPerson'),selected=sel.value;sel.replaceChildren(new Option('Toda a equipe',''));
 for(const p of adminReport.people)sel.add(new Option(p.email,p.id));sel.value=selected;
 const rows=adminReport.entries.filter(e=>!sel.value||e.user_id===sel.value);
 if(!rows.length)list.append(node('p','Nenhum registro no período.'));
 for(const e of rows){const row=document.createElement('div');row.className='adminRecord';row.append(node('strong',e.email),node('span','Entrada: '+fmt(e.entered_at)),node('span','Saída: '+(e.exited_at?fmt(e.exited_at):'Em aberto')),node('small',duration(e.seconds)+(e.entry_method==='ajuste_admin'||e.exit_method==='ajuste_admin'?' · Ajuste administrativo':'')));
 const actions=document.createElement('div');actions.className='adminActions';actions.append(btn('Editar / histórico',()=>openEdit(e)));if(e.entry_photo)actions.append(btn('Foto entrada',()=>showPhoto(e,'entrada')));if(e.exit_photo)actions.append(btn('Foto saída',()=>showPhoto(e,'saida')));row.append(actions);list.append(row)}
}
async function loadAdmin(){if(!session||report?.role!=='admin'||adminBusy)return;const id=++adminVersion;adminBusy=true;$('adminRefresh').disabled=true;try{const r=await rpc('sharks_punch_report',{p_start:$('adminStart').value,p_end:$('adminEnd').value});if(id!==adminVersion||!session)return;adminReport=r;renderAdmin()}catch(e){if(id===adminVersion)adminMessage(e.message)}finally{adminBusy=false;$('adminRefresh').disabled=false;$('logout').disabled=working}}
async function openEdit(e){if(adminBusy)return;editing=e;const id=++auditVersion;$('adminEdit').hidden=false;$('adminEditTitle').textContent='Editar · '+e.email;$('editEntry').value=localTime(e.entered_at);$('editExit').value=e.exited_at?localTime(e.exited_at):'';$('editReason').value='';$('adminAudit').textContent='Carregando histórico…';$('adminEdit').scrollIntoView({block:'start'});try{const rows=await rpc('sharks_punch_edit_history',{p_id:e.id});if(id!==auditVersion)return;$('adminAudit').replaceChildren();if(!rows.length)$('adminAudit').append(node('p','Nenhuma alteração registrada.'));for(const h of rows){const div=document.createElement('div');div.className='adminRecord';div.append(node('strong',fmt(h.edited_at)+' · '+h.editor),node('p',h.reason),node('small','Antes: '+fmt(h.before_entry)+' → '+(h.before_exit?fmt(h.before_exit):'Em aberto')),node('small','Depois: '+fmt(h.after_entry)+' → '+(h.after_exit?fmt(h.after_exit):'Em aberto')));$('adminAudit').append(div)}}catch(err){if(id===auditVersion)$('adminAudit').textContent=err.message}}
$('adminEdit').onsubmit=async ev=>{ev.preventDefault();if(!editing||adminBusy||report?.role!=='admin')return;const e=editing;adminBusy=true;$('editSave').disabled=true;$('editCancel').disabled=true;$('logout').disabled=true;try{await rpc('sharks_punch_edit',{p_id:e.id,p_entered:$('editEntry').value,p_exited:$('editExit').value||null,p_expected_entry:e.entered_at,p_expected_exit:e.exited_at,p_reason:$('editReason').value});editing=null;++auditVersion;$('adminEdit').hidden=true;adminMessage('Correção salva. Histórico preservado.');adminBusy=false;await loadAdmin();await load()}catch(err){adminMessage(err.message)}finally{adminBusy=false;$('editSave').disabled=false;$('editCancel').disabled=false;render()}};
$('editCancel').onclick=()=>{if(!adminBusy){editing=null;++auditVersion;$('adminEdit').hidden=true}};
$('adminRefresh').onclick=()=>{adminMessage('');void loadAdmin()};
$('adminPerson').onchange=renderAdmin;
async function showPhoto(e,kind){const id=++photoVersion;try{const data=await rpc('sharks_point_photo',{p_attendance_id:e.id,p_action:kind});if(id!==photoVersion||!session||report?.role!=='admin')return;if(typeof data!=='string'||!/^[A-Za-z0-9+/=]+$/.test(data))throw Error('Foto indisponível.');$('adminImage').src='data:image/jpeg;base64,'+data;$('adminPhoto').hidden=false;$('adminPhoto').scrollIntoView({block:'start'})}catch(err){adminMessage(err.message)}}
$('photoClose').onclick=()=>{++photoVersion;$('adminPhoto').hidden=true;$('adminImage').removeAttribute('src')};
window.addEventListener('pagehide',closeCamera);
render();if(session)load();setInterval(()=>{if(session&&!working&&!action)load()},30000);
