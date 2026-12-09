const URL_BASE='https://xbhpiiihyyauzifxdsqc.supabase.co';
const KEY='sb_publishable_CAFWLOglJqytQrP-h1rVvw_vpa8Rune';
const $=id=>document.getElementById(id);
let session=null,working=false,refreshing=null,report=null,version=0,issued=null;
try{session=JSON.parse(sessionStorage.getItem('sharks-ponto-session')||'null')}catch{}
function remember(data){session=data;try{data?sessionStorage.setItem('sharks-ponto-session',JSON.stringify(data)):sessionStorage.removeItem('sharks-ponto-session')}catch{}}
function message(s){$('message').textContent=s}
async function auth(path,body){const r=await fetch(URL_BASE+'/auth/v1/'+path,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.msg||data.message||'Não foi possível autenticar.');return data}
async function token(){if(!session)throw Error('Entre novamente.');if(session.expires_at*1000>Date.now()+30000)return session.access_token;if(!refreshing)refreshing=auth('token?grant_type=refresh_token',{refresh_token:session.refresh_token}).then(data=>{remember({...data,expires_at:data.expires_at||Math.floor(Date.now()/1000)+data.expires_in});return session.access_token}).catch(e=>{remember(null);render();throw e}).finally(()=>refreshing=null);return refreshing}
async function rpc(name,body){const t=await token();const r=await fetch(URL_BASE+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.message||'Não foi possível concluir.');return data}
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const fmt=s=>new Date(s).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
const duration=n=>{const m=Math.floor(Math.max(0,n)/60);return Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'min'};
function clock(){const d=new Date();$('clock').textContent=d.toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'});$('date').textContent=d.toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'full'})}
clock();setInterval(clock,1000);
function render(){const signed=!!session;$('login').hidden=signed;$('dashboard').hidden=!signed;$('identity').textContent=session?.user?.email||'';const me=report?.people?.find(p=>p.id===session?.user?.id);const ready=/^[0-9A-F]{8}$/i.test($('presenceCode').value.trim());$('entry').disabled=working||!me||me.open||!ready;$('exit').disabled=working||!me||!me.open||!ready;renderStation();$('status').textContent=!me?'Aguardando confirmação do acesso':me.open?'Entrada aberta · em atividade':'Nenhuma entrada aberta';$('status').classList.toggle('present',!!me?.open);const entries=(report?.entries||[]).filter(e=>e.user_id===session?.user?.id);$('total').textContent=report?duration(entries.reduce((n,e)=>n+Number(e.seconds),0)):'—';$('records').replaceChildren();if(report&&!entries.length){const p=document.createElement('p');p.textContent='Nenhuma marcação neste mês.';$('records').append(p)}for(const e of entries){const row=document.createElement('div');row.className='record';const info=document.createElement('div');const entry=document.createElement('strong');entry.textContent='Entrada: '+fmt(e.entered_at);const exit=document.createElement('div');exit.textContent='Saída: '+(e.exited_at?fmt(e.exited_at):'Em aberto');info.append(entry,exit);const total=document.createElement('span');total.textContent=duration(e.seconds);row.append(info,total);$('records').append(row)}}
async function load(){if(!session)return;const id=++version;try{const d=day();const result=await rpc('sharks_punch_report',{p_start:d.slice(0,7)+'-01',p_end:d});if(id!==version||!session)return;report=result;render()}catch(e){if(id!==version)return;report=null;render();message(e.message)}}
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();if(working)return;working=true;$('loginButton').disabled=true;message('');try{const data=await auth('token?grant_type=password',{email:$('email').value.trim(),password:$('password').value});remember({...data,expires_at:data.expires_at||Math.floor(Date.now()/1000)+data.expires_in});$('password').value='';const access=await rpc('sharks_access',{});if(!access?.can_read){remember(null);throw Error('Conta sem autorização da equipe. Fale com um administrador.')}render();await load()}catch(e){remember(null);report=null;message(e.message)}finally{working=false;$('loginButton').disabled=false;render()}});
async function punch(action){if(working||!report)return;const code=$('presenceCode').value.trim().toUpperCase();if(!/^[0-9A-F]{8}$/.test(code)){message('Informe o código presencial.');return;}working=true;render();message('');try{const result=await rpc('sharks_punch',{p_action:action,p_code:code});$('presenceCode').value='';message(action==='entrada'?'Entrada registrada às '+fmt(result.entered_at):'Saída registrada às '+fmt(result.exited_at));await load()}catch(e){message(e.message);await load()}finally{working=false;render()}}
$('presenceCode').addEventListener('input',()=>{ $('presenceCode').value=$('presenceCode').value.toUpperCase().replace(/[^0-9A-F]/g,'').slice(0,8);render() });
function renderStation(){
 const admin=!!session&&report?.role==='admin';$('station').hidden=!admin;
 if(!admin){issued=null;$('issued').hidden=true;return}
 const select=$('stationPerson'),previous=select.value;
 select.replaceChildren(new Option('Selecione uma conta',''));
 for(const p of report.people.filter(p=>p.id!==session.user?.id))select.add(new Option(p.email+' · '+(p.open?'Saída':'Entrada'),p.id));
 select.value=previous;
 $('issueCode').disabled=working||!select.value;
 showIssued();
}
function showIssued(){
 const seconds=issued?Math.max(0,Math.ceil((Date.parse(issued.expires_at)-Date.now())/1000)):0;
 $('issued').hidden=!seconds;if(!seconds){issued=null;$('issuedCode').textContent='';return}
 $('issuedCode').textContent=issued.code;$('issuedAction').textContent=(issued.action==='entrada'?'Entrada':'Saída')+' · '+issued.email;$('issuedRemaining').textContent='Expira em '+seconds+' s';
}
$('stationPerson').addEventListener('change',()=>{issued=null;renderStation()});
$('issueCode').addEventListener('click',async()=>{
 const selected=report?.people?.find(p=>p.id===$('stationPerson').value);
 if(working||report?.role!=='admin'||!selected||!confirm('Confirma que esta pessoa está presencialmente no SENAI agora?'))return;
 working=true;issued=null;render();message('');
 try{const result=await rpc('sharks_presence_issue',{p_user_id:selected.id,p_action:selected.open?'saida':'entrada'});issued={...result,email:selected.email};showIssued();message('Código gerado. A pessoa deve digitá-lo na própria conta.')}catch(e){message(e.message);await load()}finally{working=false;render()}
});
setInterval(showIssued,500);
$('entry').onclick=()=>punch('entrada');$('exit').onclick=()=>punch('saida');$('refresh').onclick=()=>load();
$('logout').onclick=async()=>{if(working)return;const old=session;remember(null);report=null;issued=null;$('presenceCode').value='';++version;render();message('');if(old?.access_token)try{await fetch(URL_BASE+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+old.access_token}})}catch{}};
render();if(session)load();setInterval(()=>{if(session&&!working)load()},30000);
