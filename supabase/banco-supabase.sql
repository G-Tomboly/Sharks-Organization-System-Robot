-- Execute uma vez no SQL Editor do Supabase. Reexecutar não apaga os dados.
begin;
create table if not exists public.sharks_workspace (
  id integer primary key check(id=1), revision integer not null default 0 check(revision>=0), body jsonb not null
);
create table if not exists public.sharks_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check(role in ('admin','member'))
);
create table if not exists public.sharks_settings (
  id integer primary key check(id=1), public_read boolean not null default false
);
insert into public.sharks_settings(id) values(1) on conflict do nothing;
create table if not exists public.sharks_audit (
 revision integer primary key, actor uuid, saved_at timestamptz not null default now(), previous_body jsonb not null
);
alter table public.sharks_audit enable row level security;
revoke all on public.sharks_audit from public,anon,authenticated;
update public.sharks_settings set public_read=false where id=1;
alter table public.sharks_workspace enable row level security;
alter table public.sharks_roles enable row level security;
alter table public.sharks_settings enable row level security;
-- Nenhuma leitura/escrita direta pelo navegador. Só RPCs verificadas abaixo.
revoke all on public.sharks_workspace, public.sharks_roles, public.sharks_settings from public, anon, authenticated;

create or replace function public.sharks_role() returns text language sql stable security definer set search_path='' as $$
  select r.role from public.sharks_roles r join auth.users u on u.id=r.user_id
  where r.user_id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null;
$$;
create or replace function public.sharks_access() returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('signed_in',auth.uid() is not null,'email',(select email from auth.users where id=auth.uid()),'role',public.sharks_role(),'can_edit',public.sharks_role() is not null,'can_read',public.sharks_role() is not null,'public_read',false) from public.sharks_settings s where id=1;
$$;
create or replace function public.sharks_members() returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if public.sharks_role() is distinct from 'admin' then raise exception 'Ação não autorizada.' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('user_id',r.user_id,'email',u.email,'role',r.role) order by u.email),'[]'::jsonb) from public.sharks_roles r join auth.users u on u.id=r.user_id);
end; $$;
create or replace function public.sharks_grant_member(p_email text) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid;
begin
  if public.sharks_role() is distinct from 'admin' then raise exception 'Ação não autorizada.' using errcode='42501'; end if;
  select id into uid from auth.users where lower(email)=lower(trim(p_email)) and email_confirmed_at is not null and deleted_at is null;
  if uid is null then raise exception 'Crie e confirme a conta em Authentication → Users primeiro.'; end if;
  insert into public.sharks_roles(user_id,role) values(uid,'member') on conflict(user_id) do nothing;
end; $$;
create or replace function public.sharks_revoke_member(p_user_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  if public.sharks_role() is distinct from 'admin' then raise exception 'Ação não autorizada.' using errcode='42501'; end if;
  delete from public.sharks_roles where user_id=p_user_id and role='member';
end; $$;
create or replace function public.sharks_set_public(p_public boolean) returns void language plpgsql security definer set search_path='' as $$
begin
  if public.sharks_role() is distinct from 'admin' then raise exception 'Ação não autorizada.' using errcode='42501'; end if;
  if p_public then raise exception 'O SOS é privado para a equipe de robô.'; end if;
  update public.sharks_settings set public_read=false where id=1;
end; $$;

create or replace function public.sharks_valid_date(v text) returns boolean language plpgsql immutable set search_path='' as $$
begin
  if v is null or v !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
  return to_char(v::date,'YYYY-MM-DD')=v;
exception when others then return false;
end; $$;
create or replace function public.sharks_archived(i jsonb) returns boolean language sql immutable set search_path='' as $$
  select coalesce(i->>'section'='Impact' or i->>'area'='Impact' or i->>'section'='Habilidades' or (i->>'section'='Competição' and coalesce(i->>'matchKind','')<>'Torneio'),false);
$$;
create or replace function public.sharks_validate(b jsonb) returns text language plpgsql set search_path='' as $$
declare i jsonb; k text; opts jsonb := '{"Tarefas":["Planejado","Pronto","Em execução","Em validação","Concluído"],"Agenda do robô":["Reservado"],"Testes":["Planejado","Aprovado","Reprovado"],"Pessoas":["Ativo","Inativo"],"Compras":["Solicitado","Em compra","Recebido"],"Competição":["Pendente","Verificado"],"Subsistemas":["Ativo"],"Falhas":["Aberta","Em correção","Aguardando teste","Resolvida"],"Inventário":["Disponível","Em uso","Manutenção","Indisponível"],"Documentação":["Rascunho","Em revisão","Publicado"]}';
  lookup jsonb := '{}'::jsonb; pred text;
begin
  if b is null or jsonb_typeof(b) is distinct from 'object' or jsonb_typeof(b->'goal') is distinct from 'string' or trim(b->>'goal')='' or not public.sharks_valid_date(b->>'week') or jsonb_typeof(b->'items') is distinct from 'array' then return 'Confira a meta e a semana de referência.'; end if;
  if octet_length(b::text)>2000000 or jsonb_array_length(b->'items')>1000 then return 'Limite de 1000 registros ou 2 MB por painel.'; end if;
  for i in select value from jsonb_array_elements(b->'items') loop
    if jsonb_typeof(i) is distinct from 'object' or not coalesce(opts->(i->>'section') ? (i->>'status'),false) or not coalesce(i->>'area' in ('Programação','CAD','Mecânica',''),false) then return 'Confira a seção, a área e a etapa do registro.'; end if;
    if (i->>'section' in ('Subsistemas','Competição') or (i->>'section'='Pessoas' and i->>'personKind'='Técnico')) and i->>'area'<>'' then return 'Esta seção não possui área.'; end if;
    if i->>'section'='Competição' and (coalesce(i->>'matchKind','')<>'Torneio' or coalesce(i->>'owner','')<>'') then return 'Cadastre um torneio sem responsável.'; end if;
    if i->>'section'='Pessoas' and coalesce(i->>'personKind','Membro') not in ('Membro','Técnico') then return 'Tipo de pessoa inválido.'; end if;
    foreach k in array array['id','title','owner','block','start','end','note'] loop
      if jsonb_typeof(i->k) is distinct from 'string' then return 'Título ou identificador inválido.'; end if;
    end loop;
    if i->>'id'='' or trim(i->>'title')='' or lookup ? (i->>'id') then return 'Título ou identificador inválido.'; end if;
    lookup:=lookup || jsonb_build_object(i->>'id',i->>'section');
    if not public.sharks_valid_date(i->>'date') or not public.sharks_valid_date(i->>'week') then return 'Informe uma data válida.'; end if;
    foreach k in array array['begin','why','place','method','cost','unit','version','environment','evidence','predecessors','person','cause','fix','matchKind','matchTime','gravity','urgency','trend','occurrence','detection','quantity','minimum','location','personKind','code','category','manufacturer','supplier','legacyArea','priority','quadrant','until','staffKind','tournament'] loop
      if i ? k and jsonb_typeof(i->k) is distinct from 'string' then return 'Campo de planejamento inválido.'; end if;
    end loop;
    foreach k in array array['gravity','urgency','trend','occurrence','detection'] loop
      if coalesce(i->>k,'')<>'' and i->>k !~ '^[1-5]$' then return 'Avaliações GUT e FMEA devem estar entre 1 e 5.'; end if;
    end loop;
    if i->>'section'='Inventário' and (coalesce(i->>'quantity','') !~ '^\d{1,8}$' or (coalesce(i->>'minimum','')<>'' and i->>'minimum' !~ '^\d{1,8}$')) then return 'Informe quantidades inteiras não negativas.'; end if;
    if coalesce(i->>'begin','')<>'' and (not public.sharks_valid_date(i->>'begin') or i->>'begin'>i->>'date') then return 'O início planejado precisa ocorrer até o prazo.'; end if;
    if i->>'section'='Competição' and coalesce(i->>'until','')<>'' and (not public.sharks_valid_date(i->>'until') or i->>'until'<i->>'date') then return 'A data de término do torneio não pode ser anterior ao início.'; end if;
    if coalesce(i->>'cost','')<>'' and i->>'cost' !~ '^\d+(\.\d{1,2})?$' then return 'Informe um custo em reais com até duas casas decimais.'; end if;
    if coalesce(i->>'evidence','')<>'' and i->>'evidence' !~* '^https?://' then return 'Informe um link de evidência HTTP ou HTTPS.'; end if;
    if i->>'section'='Agenda do robô' and (i->>'start' !~ '^([01]\d|2[0-3]):[0-5]\d$' or i->>'end' !~ '^([01]\d|2[0-3]):[0-5]\d$' or i->>'start'>=i->>'end') then return 'Horário indisponível. Confira o início e o fim.'; end if;
  end loop;
  for i in select value from jsonb_array_elements(b->'items') loop
    if coalesce(i->>'unit','')<>'' and (lookup->>(i->>'unit')) is distinct from 'Subsistemas' then return 'Revise o vínculo com o subsistema.'; end if;
    if coalesce(i->>'person','')<>'' and (lookup->>(i->>'person')) is distinct from 'Pessoas' then return 'Revise o vínculo com o integrante.'; end if;
    foreach pred in array string_to_array(coalesce(i->>'predecessors',''),'|') loop
      if pred<>'' and (lookup->>pred) is distinct from 'Tarefas' then return 'Revise as tarefas predecessoras.'; end if;
    end loop;
  end loop;
  if exists(with reservations as (select x->>'date' as d,x->>'start' as s,x->>'end' as e from jsonb_array_elements(b->'items') x where x->>'section'='Agenda do robô'), ordered as (select *,max(e) over(partition by d order by s,e rows between unbounded preceding and 1 preceding) as previous_end from reservations) select 1 from ordered where previous_end>s) then return 'Horário indisponível. Confira as outras reservas.'; end if;
  if exists(with recursive edges as (select x->>'id' as src,p as dst from jsonb_array_elements(b->'items') x cross join lateral unnest(string_to_array(coalesce(x->>'predecessors',''),'|')) p where x->>'section'='Tarefas' and p<>''), reach(src,dst) as (select src,dst from edges union select r.src,e.dst from reach r join edges e on e.src=r.dst) select 1 from reach where src=dst) then return 'As dependências formam um ciclo. Revise as predecessoras.'; end if;
  return null;
end; $$;

create or replace function public.sharks_read() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if public.sharks_role() is null then return jsonb_build_object('error','Entre com sua conta para continuar.','status',401); end if;
  select jsonb_build_object('revision',w.revision,'data',jsonb_set(w.body,'{items}',coalesce((select jsonb_agg(x order by n) from jsonb_array_elements(w.body->'items') with ordinality as t(x,n) where not public.sharks_archived(x)),'[]'::jsonb))) into result from public.sharks_workspace w where id=1;
  return result;
end; $$;
create or replace function public.sharks_save(p_body jsonb,p_revision integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare current_row public.sharks_workspace%rowtype; problem text; history jsonb; new_revision integer;
begin
  if public.sharks_role() is null then return jsonb_build_object('error','Acesso de edição não autorizado.','status',401); end if;
  if p_revision is null then return jsonb_build_object('error','Versão inválida.','status',400); end if;
  problem:=public.sharks_validate(p_body);
  if problem is not null then return jsonb_build_object('error',problem,'status',422); end if;
  select * into current_row from public.sharks_workspace where id=1 for update;
  if current_row.revision is distinct from p_revision then return jsonb_build_object('error','Outra pessoa salvou uma alteração. Reabra o registro atualizado antes de editar.','status',409); end if;
  if public.sharks_role() is distinct from 'admin' and exists(select 1 from jsonb_array_elements(current_row.body->'items') old where not public.sharks_archived(old) and not exists(select 1 from jsonb_array_elements(p_body->'items') fresh where fresh->>'id'=old->>'id' and fresh->>'section'=old->>'section')) then return jsonb_build_object('error','Apenas administradores podem excluir registros ou mudar sua seção.','status',403); end if;
  if exists(select 1 from jsonb_array_elements(p_body->'items') t where t->>'section'='Tarefas' and t->>'status'='Concluído' and (coalesce(t->>'block','')<>'' or exists(select 1 from unnest(string_to_array(coalesce(t->>'predecessors',''),'|')) as dep(id) join lateral jsonb_array_elements(p_body->'items') as p(x) on p.x->>'id'=dep.id where p.x->>'status'<>'Concluído')) and not exists(select 1 from jsonb_array_elements(current_row.body->'items') old where old=t)) then return jsonb_build_object('error','Conclua as dependências e remova impedimentos antes de concluir a tarefa.','status',422); end if;
  insert into public.sharks_audit(revision,actor,previous_body) values(current_row.revision+1,auth.uid(),current_row.body);
  select coalesce(jsonb_agg(x order by n),'[]'::jsonb) into history from jsonb_array_elements(current_row.body->'items') with ordinality as t(x,n) where public.sharks_archived(x);
  update public.sharks_workspace set body=jsonb_set(p_body,'{items}',(p_body->'items')||history),revision=revision+1 where id=1 returning revision into new_revision;
  return jsonb_build_object('revision',new_revision);
end; $$;

create or replace function public.sharks_audit_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.sharks_role() is distinct from 'admin' then raise exception 'Ação não autorizada.' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(a) order by a.revision desc),'[]'::jsonb) from (select h.revision,h.saved_at,u.email as actor from public.sharks_audit h left join auth.users u on u.id=h.actor order by h.revision desc limit 50) a);
end; $$;
revoke all on function public.sharks_audit_list() from public,anon,authenticated;
grant execute on function public.sharks_audit_list() to authenticated;

-- Os helpers não podem ser chamados diretamente pelo navegador.
revoke all on function public.sharks_role(), public.sharks_valid_date(text), public.sharks_archived(jsonb), public.sharks_validate(jsonb), public.sharks_access(), public.sharks_members(), public.sharks_grant_member(text), public.sharks_revoke_member(uuid), public.sharks_set_public(boolean), public.sharks_read(), public.sharks_save(jsonb,integer) from public, anon, authenticated;
grant execute on function public.sharks_access(), public.sharks_read() to anon, authenticated;
grant execute on function public.sharks_members(), public.sharks_grant_member(text), public.sharks_revoke_member(uuid), public.sharks_set_public(boolean), public.sharks_save(jsonb,integer) to authenticated;

-- Registros iniciais da versão original, com as datas da instalação.
with dates as (select (now() at time zone 'America/Sao_Paulo')::date as d, date_trunc('week',now() at time zone 'America/Sao_Paulo')::date as w),
 seed_rows(id,section,title,area,status,note,start_time,end_time,ord) as (values
 ('t1','Tarefas','Ajustar o tracking de gamepiece','Programação','Em execução','Soltar o RB e verificar a retomada do joystick em cinco tentativas.','','',1),
 ('t2','Tarefas','Revisar o suporte da câmera','Mecânica','Em validação','','','',2),
 ('t3','Tarefas','Organizar o chicote do swerve','','Pronto','','','',3),
 ('t4','Tarefas','Preparar percurso de teste','','Concluído','','','',4),
 ('r1','Agenda do robô','Calibração da câmera','Programação','Reservado','','14:00','14:45',5),
 ('r2','Agenda do robô','Treino de aproximação','','Reservado','','15:00','16:00',6))
insert into public.sharks_workspace(id,body)
select 1,jsonb_build_object('week',w,'goal','Validar o rastreamento de peças em movimento','items',jsonb_agg(jsonb_build_object('id',id,'section',section,'title',title,'area',area,'status',status,'note',note,'start',start_time,'end',end_time,'owner','','block','','date',d,'week',w) order by ord)) from seed_rows cross join dates group by w on conflict(id) do nothing;
-- Atualiza o painel existente sem apagar dados ou alterar permissões.
-- Registros antigos de habilidades/partidas/checklists permanecem no JSON histórico.
do $$
declare w public.sharks_workspace%rowtype; migrated jsonb;
begin
 select * into w from public.sharks_workspace where id=1 for update;
 if not found then return; end if;
 select jsonb_set(w.body,'{items}',coalesce(jsonb_agg(
   case when public.sharks_archived(x) then x else
    (case when x->>'area' not in ('Programação','CAD','Mecânica','') or x->>'section' in ('Subsistemas','Competição') or (x->>'section'='Pessoas' and coalesce(x->>'personKind',x->>'staffKind')='Técnico') then
     case when coalesce(x->>'area','')<>'' then x||jsonb_build_object('legacyArea',x->>'area','area','') else x||jsonb_build_object('area','') end
    else x end)
    || case when x->>'section'='Pessoas' then jsonb_build_object('status',case when x->>'status'='Inativo' then 'Inativo' else 'Ativo' end,'personKind',case when coalesce(x->>'personKind',x->>'staffKind')='Técnico' then 'Técnico' else 'Membro' end) else '{}'::jsonb end
    || case when x->>'section'='Competição' then jsonb_build_object('owner','') else '{}'::jsonb end
   end order by n),'[]'::jsonb)) into migrated
 from jsonb_array_elements(w.body->'items') with ordinality t(x,n);
 if migrated is distinct from w.body then
   insert into public.sharks_audit(revision,actor,previous_body) values(w.revision+1,null,w.body);
   update public.sharks_workspace set body=migrated,revision=w.revision+1 where id=1;
 end if;
end $$;

notify pgrst, 'reload schema';
commit;
