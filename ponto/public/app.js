const URL_BASE='https://xbhpiiihyyauzifxdsqc.supabase.co';
const KEY='sb_publishable_CAFWLOglJqytQrP-h1rVvw_vpa8Rune';
const $=id=>document.getElementById(id);
let session=null,working=false,refreshing=null,report=null,config=null,version=0,stream=null,action=null;
try{session=JSON.parse(sessionStorage.getItem('sharks-ponto-session')||'null')}catch{}
function remember(data){session=data;try{data?sessionStorage.setItem('sharks-ponto-session',JSON.stringify(data)):sessionStorage.removeItem('sharks-ponto-session')}catch{}}
function message(s){$('message').textContent=s;$('pointFeedback').textContent=session?s:''}
async function auth(path,body){const r=await fetch(URL_BASE+'/auth/v1/'+path,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.msg||data.message||'Não foi possível autenticar.');return data}
async function token(){if(!session)throw Error('Entre novamente.');if(session.expires_at*1000>Date.now()+30000)return session.access_token;if(!refreshing)refreshing=auth('token?grant_type=refresh_token',{refresh_token:session.refresh_token}).then(data=>{remember({...data,expires_at:data.expires_at||Math.floor(Date.now()/1000)+data.expires_in});return session.access_token}).catch(e=>{remember(null);report=null;config=null;closeCamera();render();throw e}).finally(()=>refreshing=null);return refreshing}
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
 const ready=!!me&&!!config?.configured&&!working&&!action;
 $('entry').disabled=!ready||me?.open;$('exit').disabled=!ready||!me?.open;
 $('status').textContent=!me?'Aguardando confirmação do acesso':me.open?'Entrada registrada · saída disponível':'Sem entrada registrada · registre a entrada primeiro';$('status').classList.toggle('present',!!me?.open);
 $('siteStatus').textContent=!config?'Verificando local autorizado…':config.configured?'Local autorizado configurado · foto + GPS':'Local não configurado. Solicite a configuração inicial a um administrador.';
 $('station').hidden=!(signed&&config?.role==='admin');$('configStatus').textContent=config?.configured?'Local configurado · raio de '+config.radius_m+' m':'Nenhum local configurado.';
 $('setSite').disabled=working||!!action;$('logout').disabled=working;
 const entries=(report?.entries||[]).filter(e=>e.user_id===session?.user?.id);$('total').textContent=report?duration(entries.reduce((n,e)=>n+Number(e.seconds),0)):'—';
 $('records').replaceChildren();if(report&&!entries.length){const p=document.createElement('p');p.textContent='Nenhuma marcação neste mês.';$('records').append(p)}
 for(const e of entries){const row=document.createElement('div');row.className='record';const info=document.createElement('div');const entry=document.createElement('strong');entry.textContent='Entrada: '+fmt(e.entered_at);const exit=document.createElement('div');exit.textContent='Saída: '+(e.exited_at?fmt(e.exited_at):'Em aberto');info.append(entry,exit);const total=document.createElement('span');total.textContent=duration(e.seconds);row.append(info,total);$('records').append(row)}
}
async function load(){if(!session)return;const id=++version;try{const d=day();const [r,c]=await Promise.all([rpc('sharks_punch_report',{p_start:d.slice(0,7)+'-01',p_end:d}),rpc('sharks_point_config',{})]);if(id!==version||!session)return;if(!config)$('radius').value=String(c.radius_m);report=r;config=c;render()}catch(e){if(id!==version)return;report=null;config=null;closeCamera();render();message(e.message)}}
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();if(working)return;working=true;$('loginButton').disabled=true;message('');try{const data=await auth('token?grant_type=password',{email:$('email').value.trim(),password:$('password').value});remember({...data,expires_at:data.expires_at||Math.floor(Date.now()/1000)+data.expires_in});$('password').value='';const access=await rpc('sharks_access',{});if(!access?.can_read){remember(null);throw Error('Conta sem autorização da equipe. Fale com um administrador.')}render();await load()}catch(e){remember(null);report=null;config=null;message(e.message)}finally{working=false;$('loginButton').disabled=false;render()}});
function position(maxAccuracy=80){
 return new Promise((resolve,reject)=>{
  if(!navigator.geolocation){reject(Error('Localização indisponível neste navegador.'));return}
  let best=null,watch=null,finished=false,timer;
  function finish(error,coords){if(finished)return;finished=true;clearTimeout(timer);if(watch!==null)navigator.geolocation.clearWatch(watch);error?reject(error):resolve(coords)}
  timer=setTimeout(()=>finish(Error(best?'GPS impreciso ('+Math.round(best.accuracy)+' m; máximo '+maxAccuracy+' m). Use o celular com localização precisa, próximo a uma janela ou área aberta.':'Não foi possível obter o GPS. Ative a localização precisa do celular e tente novamente.')),25000);
  watch=navigator.geolocation.watchPosition(p=>{
   if(finished)return;
   if(!best||p.coords.accuracy<best.accuracy)best=p.coords;
   if(p.coords.accuracy<=maxAccuracy){finish(null,p.coords);return}
   message('Buscando localização mais precisa… precisão atual: '+Math.round(best.accuracy)+' m (máximo '+maxAccuracy+' m).');
  },e=>{if(e.code===1)finish(Error('Permita o acesso à localização precisa do navegador.'));},{enableHighAccuracy:true,maximumAge:0,timeout:24000});
 });
}
async function openCamera(kind){
 if(working||action||!config?.configured)return;
 if(!navigator.mediaDevices?.getUserMedia){message('Câmera indisponível. Abra este site no navegador do celular.');return}
 action=kind;working=true;message('');render();$('cameraTitle').textContent=kind==='entrada'?'Registrar entrada':'Registrar saída';
 try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false});$('camera').srcObject=stream;$('cameraPanel').hidden=false;await $('camera').play();$('capture').disabled=false}
 catch(e){closeCamera();message('Não foi possível abrir a câmera. Confira a permissão e tente novamente.')}
 finally{working=false;render()}
}
async function confirmPunch(){
 if(working||!action||!stream)return;
 const kind=action,video=$('camera');if(!video.videoWidth||!video.videoHeight){message('Aguarde a imagem da câmera.');return}
 working=true;$('capture').disabled=true;$('cancelCamera').disabled=true;render();message('Validando foto e localização…');
 try{
 const canvas=document.createElement('canvas');const scale=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight));canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
 let photo=canvas.toDataURL('image/jpeg',.75).split(',')[1];if(photo.length>465000)photo=canvas.toDataURL('image/jpeg',.5).split(',')[1];if(photo.length>465000)throw Error('A foto ficou muito grande. Tente novamente.');
 closeCamera();
 const p=await position();const result=await rpc('sharks_punch_photo',{p_action:kind,p_lat:p.latitude,p_lon:p.longitude,p_accuracy:p.accuracy,p_photo:photo});photo='';
 const me=report?.people?.find(p=>p.id===session?.user?.id);if(me)me.open=!result.exited_at;render();message((kind==='entrada'?'Entrada registrada às ':'Saída registrada às ')+fmt(kind==='entrada'?result.entered_at:result.exited_at));await load()
 }catch(e){message(e.message);await load()}finally{working=false;closeCamera();$('cancelCamera').disabled=false;render()}
}
$('entry').onclick=()=>openCamera('entrada');$('exit').onclick=()=>openCamera('saida');$('capture').onclick=confirmPunch;$('cancelCamera').onclick=()=>{if(!working){closeCamera();render()}};
$('setSite').onclick=async()=>{if(working||action||config?.role!=='admin')return;const radius=Number($('radius').value);if(!Number.isInteger(radius)||radius<50||radius>300){message('Escolha um raio entre 50 e 300 metros.');return}if(!confirm('Confirma que está fisicamente na oficina do SENAI e deseja definir este local para toda a equipe?'))return;working=true;render();message('Obtendo localização precisa…');try{const p=await position(50);config=await rpc('sharks_point_set_site',{p_lat:p.latitude,p_lon:p.longitude,p_accuracy:p.accuracy,p_radius:radius});message('Local do SENAI configurado. A equipe já pode registrar o ponto.');await load()}catch(e){message(e.message)}finally{working=false;render()}};
$('refresh').onclick=()=>{if(!working&&!action)load()};
$('logout').onclick=async()=>{if(working)return;const old=session;remember(null);report=null;config=null;closeCamera();++version;render();message('');if(old?.access_token)try{await fetch(URL_BASE+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+old.access_token}})}catch{}};
window.addEventListener('pagehide',closeCamera);
render();if(session)load();setInterval(()=>{if(session&&!working&&!action)load()},30000);
