import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

const cors = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const json = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
Deno.serve(async (req:Request)=>{
  if(req.method==='OPTIONS') return new Response(null,{headers:cors});
  if(req.method!=='POST') return json({error:'Método inválido.'},405);
  const auth=req.headers.get('Authorization')||'';
  const token=auth.match(/^Bearer\s+(\S+)$/i)?.[1];
  if(!token) return json({error:'Entre novamente no SOS.'},401);
  const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!url||!anon||!service) return json({error:'Serviço de cadastro indisponível.'},503);
  const opts={auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}};
  try {
    const caller=createClient(url,anon,{...opts,global:{headers:{Authorization:'Bearer '+token}}});
    const {data:identity,error:identityError}=await caller.auth.getUser(token);
    if(identityError||!identity.user||identity.user.is_anonymous||!identity.user.email_confirmed_at) return json({error:'Sessão inválida.'},401);
    const {data:access,error:accessError}=await caller.rpc('sharks_access');
    if(accessError||!access?.signed_in||access.role!=='admin') return json({error:'Apenas administradores podem criar contas.'},403);
    const raw=await req.text();
    if(raw.length>4096) return json({error:'Dados muito longos.'},413);
    let body;try{body=JSON.parse(raw)}catch{return json({error:'Dados inválidos.'},400)}
    const email=typeof body?.email==='string'?body.email.trim().toLowerCase():'';
    const password=typeof body?.password==='string'?body.password:'';
    const role=body?.role;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254) return json({error:'Informe um e-mail válido.'},400);
    if(password.length<8||new TextEncoder().encode(password).length>72) return json({error:'A senha deve ter pelo menos 8 caracteres e no máximo 72 bytes.'},400);
    if(role!=='member'&&role!=='admin') return json({error:'Nível de acesso inválido.'},400);
    const admin=createClient(url,service,opts);
    const {data:created,error:createError}=await admin.auth.admin.createUser({email,password,email_confirm:true});
    if(createError||!created.user) {
      if(createError?.code==='email_exists'||createError?.code==='user_already_exists'||/already|registered|exists/i.test(createError?.message||'')) return json({error:'Esse e-mail já possui conta. Use Autorizar conta existente ou altere o acesso na lista.'},409);
      if(createError?.code==='weak_password') return json({error:'Senha rejeitada pela política de segurança. Escolha uma mais forte.'},400);
      return json({error:'Não foi possível criar a conta. Confira o e-mail e a senha.'},400);
    }
    const {error:grantError}=await caller.rpc('sharks_grant_member',{p_email:email});
    if(grantError) return json({error:'Conta criada, mas o acesso não foi concedido. Use Autorizar conta existente para concluir.'},409);
    if(role==='admin'){
      const {error:roleError}=await caller.rpc('sharks_change_role',{p_user_id:created.user.id,p_role:'admin'});
      if(roleError) return json({error:'Conta criada como integrante. Para concluir, use Tornar admin na lista.'},409);
    }
    return json({ok:true,email,role},201);
  }catch{return json({error:'Não foi possível concluir. Confira a lista de contas antes de tentar novamente.'},500)}
});