create schema if not exists sharks_private;
revoke all on schema sharks_private from public;
grant usage on schema sharks_private to authenticated;
create table public.sharks_doc_nodes(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('folder','file','document')),
 name text not null check(length(trim(name)) between 1 and 240 and name !~ '[[:cntrl:]]'),
 parent_id uuid references public.sharks_doc_nodes(id) on delete restrict,
 document_id text,
 object_path text unique,
 file_size bigint,
 mime text,
 ready boolean not null default true,
 created_by uuid not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 archived_at timestamptz,
 check((kind='folder' and document_id is null and object_path is null and file_size is null and ready) or (kind='document' and document_id is not null and object_path is null and file_size is null and ready) or (kind='file' and document_id is null and object_path is not null and file_size between 1 and 20971520))
);
alter table public.sharks_doc_nodes enable row level security;
revoke all on public.sharks_doc_nodes from public,anon,authenticated;
create index sharks_docs_parent_idx on public.sharks_doc_nodes(parent_id);
create unique index sharks_docs_document_idx on public.sharks_doc_nodes(document_id) where kind='document';
create unique index sharks_docs_folder_name_idx on public.sharks_doc_nodes(coalesce(parent_id,'00000000-0000-0000-0000-000000000000'::uuid),lower(trim(name))) where kind='folder' and archived_at is null;
create table public.sharks_doc_audit(id bigint generated always as identity primary key,node_id uuid not null,actor uuid not null,action text not null,at timestamptz not null default now(),detail jsonb not null default '{}'::jsonb);
alter table public.sharks_doc_audit enable row level security;
revoke all on public.sharks_doc_audit from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit) values('sharks-documents','sharks-documents',false,20971520);
create function sharks_private.doc_object_allowed(p_name text,p_op text) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.sharks_role() is not null and exists(select 1 from public.sharks_doc_nodes n where n.kind='file' and n.object_path=p_name and n.archived_at is null and case p_op when 'read' then n.ready or n.created_by=auth.uid() when 'write' then not n.ready and n.created_by=auth.uid() when 'cleanup' then not n.ready and n.created_by=auth.uid() else false end)
$$;
revoke all on function sharks_private.doc_object_allowed(text,text) from public,anon,authenticated;
grant execute on function sharks_private.doc_object_allowed(text,text) to authenticated;
create policy sharks_docs_read on storage.objects for select to authenticated using(bucket_id='sharks-documents' and sharks_private.doc_object_allowed(name,'read'));
create policy sharks_docs_upload on storage.objects for insert to authenticated with check(bucket_id='sharks-documents' and sharks_private.doc_object_allowed(name,'write'));
create policy sharks_docs_cleanup on storage.objects for delete to authenticated using(bucket_id='sharks-documents' and sharks_private.doc_object_allowed(name,'cleanup'));
create function sharks_private.doc_guard() returns void language plpgsql security definer set search_path='' as $$begin
 if auth.uid() is null or public.sharks_role() is null then raise exception 'Acesso restrito à equipe.' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(91992027);
end;$$;
create function sharks_private.doc_parent(p_parent uuid,p_node uuid default null) returns void language plpgsql security definer set search_path='' as $$begin
 if p_parent is null then return;end if;
 if not exists(select 1 from public.sharks_doc_nodes where id=p_parent and kind='folder' and archived_at is null) then raise exception 'Pasta não encontrada.';end if;
 if p_node is not null and exists(with recursive ancestors as (select id,parent_id from public.sharks_doc_nodes where id=p_parent union select x.id,x.parent_id from public.sharks_doc_nodes x join ancestors a on x.id=a.parent_id) select 1 from ancestors where id=p_node) then raise exception 'Não é possível mover uma pasta para dentro dela mesma.';end if;
end;$$;
create function sharks_private.doc_audit(p_id uuid,p_action text,p_detail jsonb default '{}'::jsonb) returns void language sql security definer set search_path='' as $$insert into public.sharks_doc_audit(node_id,actor,action,detail) values(p_id,auth.uid(),p_action,p_detail)$$;
revoke all on function sharks_private.doc_guard(),sharks_private.doc_parent(uuid,uuid),sharks_private.doc_audit(uuid,text,jsonb) from public,anon,authenticated;
create function public.sharks_docs_list() returns jsonb language plpgsql stable security definer set search_path='' as $$declare r text:=public.sharks_role();begin
 if auth.uid() is null or r is null then raise exception 'Acesso restrito.' using errcode='42501';end if;
 return jsonb_build_object('nodes',coalesce((select jsonb_agg(to_jsonb(n) order by n.name) from public.sharks_doc_nodes n where (n.archived_at is null and (n.ready or n.created_by=auth.uid())) or (r='admin' and n.archived_at is not null and n.ready)),'[]'::jsonb),'audit',case when r='admin' then coalesce((select jsonb_agg(to_jsonb(a) order by a.at desc) from (select x.id,x.node_id,x.action,x.at,x.detail,u.email as actor from public.sharks_doc_audit x left join auth.users u on u.id=x.actor order by x.at desc limit 100) a),'[]'::jsonb) else '[]'::jsonb end);
end;$$;
create function public.sharks_docs_folder(p_name text,p_parent uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$declare n public.sharks_doc_nodes;begin
 perform sharks_private.doc_guard();perform sharks_private.doc_parent(p_parent,null);
 if p_name is null or length(trim(p_name)) not between 1 and 160 or p_name ~ '[[:cntrl:]/]' or trim(p_name) in ('.','..') then raise exception 'Nome de pasta inválido.';end if;
 insert into public.sharks_doc_nodes(kind,name,parent_id,created_by) values('folder',trim(p_name),p_parent,auth.uid()) returning * into n;
 perform sharks_private.doc_audit(n.id,'Criar pasta',jsonb_build_object('name',n.name));return to_jsonb(n);
end;$$;
create function public.sharks_docs_reserve(p_name text,p_size bigint,p_mime text,p_parent uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$declare n public.sharks_doc_nodes; new_id uuid:=gen_random_uuid();begin
 perform sharks_private.doc_guard();perform sharks_private.doc_parent(p_parent,null);
 if p_name is null or length(trim(p_name)) not between 1 and 240 or p_name ~ '[[:cntrl:]/]' or p_name !~* '\.(pdf|docx?|xlsx?|pptx?|csv|txt|md|png|jpe?g|webp|zip|stl|step|stp|dxf|json|java|py|cpp|h|log)$' then raise exception 'Tipo ou nome de arquivo não permitido.';end if;
 if p_size is null or p_size<1 or p_size>20971520 then raise exception 'Limite de 20 MB por arquivo.';end if;
 if (select count(*) from public.sharks_doc_nodes where created_by=auth.uid() and not ready and archived_at is null)>=20 then raise exception 'Conclua ou cancele os uploads pendentes antes de continuar.';end if;
 insert into public.sharks_doc_nodes(id,kind,name,parent_id,object_path,file_size,mime,ready,created_by) values(new_id,'file',trim(p_name),p_parent,auth.uid()::text||'/'||new_id::text,p_size,left(coalesce(p_mime,'application/octet-stream'),150),false,auth.uid()) returning * into n;
 perform sharks_private.doc_audit(n.id,'Preparar upload',jsonb_build_object('name',n.name,'size',p_size));return to_jsonb(n);
end;$$;
create function public.sharks_docs_finish(p_id uuid) returns void language plpgsql security definer set search_path='' as $$declare n public.sharks_doc_nodes; actual bigint;begin
 perform sharks_private.doc_guard();select * into n from public.sharks_doc_nodes where id=p_id and kind='file' and created_by=auth.uid() and archived_at is null for update;
 if not found then raise exception 'Upload não encontrado.';end if;if n.ready then return;end if;
 select (o.metadata->>'size')::bigint into actual from storage.objects o where o.bucket_id='sharks-documents' and o.name=n.object_path;
 if actual is null or actual<>n.file_size then raise exception 'Arquivo incompleto. Tente concluir ou cancelar o envio.';end if;
 update public.sharks_doc_nodes set ready=true,updated_at=now() where id=p_id;
 perform sharks_private.doc_audit(p_id,'Concluir upload',jsonb_build_object('name',n.name,'size',actual));
end;$$;
create function public.sharks_docs_cancel(p_id uuid) returns void language plpgsql security definer set search_path='' as $$declare n public.sharks_doc_nodes;begin
 perform sharks_private.doc_guard();select * into n from public.sharks_doc_nodes where id=p_id and kind='file' and not ready and created_by=auth.uid() and archived_at is null for update;
 if not found then raise exception 'Upload pendente não encontrado.';end if;
 if exists(select 1 from storage.objects where bucket_id='sharks-documents' and name=n.object_path) then raise exception 'Remova o arquivo pendente pelo armazenamento primeiro.';end if;
 update public.sharks_doc_nodes set archived_at=now(),updated_at=now() where id=p_id;
 perform sharks_private.doc_audit(p_id,'Cancelar upload',jsonb_build_object('name',n.name));
end;$$;
create function public.sharks_docs_move(p_id uuid,p_parent uuid,p_name text default null) returns void language plpgsql security definer set search_path='' as $$declare n public.sharks_doc_nodes;begin
 perform sharks_private.doc_guard();select * into n from public.sharks_doc_nodes where id=p_id and archived_at is null and ready and kind in ('folder','file') for update;
 if not found then raise exception 'Item indisponível.';end if;perform sharks_private.doc_parent(p_parent,p_id);
 if p_name is not null and (length(trim(p_name)) not between 1 and 240 or p_name ~ '[[:cntrl:]/]' or trim(p_name) in ('.','..')) then raise exception 'Nome inválido.';end if;
 if n.kind='file' and p_name is not null and lower(substring(p_name from '\.[^.]+$')) is distinct from lower(substring(n.name from '\.[^.]+$')) then raise exception 'Preserve a extensão do arquivo.';end if;
 update public.sharks_doc_nodes set parent_id=p_parent,name=coalesce(trim(p_name),name),updated_at=now() where id=p_id;
 perform sharks_private.doc_audit(p_id,'Mover / renomear',jsonb_build_object('name',coalesce(trim(p_name),n.name),'parent_id',p_parent,'previous_parent',n.parent_id));
end;$$;
create function public.sharks_docs_place(p_document text,p_parent uuid) returns void language plpgsql security definer set search_path='' as $$declare title text;n public.sharks_doc_nodes;begin
 perform sharks_private.doc_guard();perform sharks_private.doc_parent(p_parent,null);
 select x->>'title' into title from public.sharks_workspace w cross join lateral jsonb_array_elements(w.body->'items') x where w.id=1 and x->>'section'='Documentação' and x->>'id'=p_document and not public.sharks_archived(x);
 if title is null then raise exception 'Documento não encontrado.';end if;
 insert into public.sharks_doc_nodes(kind,name,document_id,parent_id,created_by) values('document',left(title,240),p_document,p_parent,auth.uid()) on conflict(document_id) where kind='document' do update set parent_id=excluded.parent_id,name=excluded.name,updated_at=now(),archived_at=null returning * into n;
 perform sharks_private.doc_audit(n.id,'Organizar documento',jsonb_build_object('name',n.name,'parent_id',p_parent));
end;$$;
create function public.sharks_docs_archive(p_id uuid,p_restore boolean,p_reason text) returns void language plpgsql security definer set search_path='' as $$declare n public.sharks_doc_nodes;begin
 perform sharks_private.doc_guard();if public.sharks_role() is distinct from 'admin' then raise exception 'Somente administradores.' using errcode='42501';end if;
 if p_restore is null or p_reason is null or length(trim(p_reason)) not between 5 and 500 then raise exception 'Informe uma justificativa.';end if;
 select * into n from public.sharks_doc_nodes where id=p_id and ready and kind in ('file','folder') for update;
 if not found or (p_restore and n.archived_at is null) or (not p_restore and n.archived_at is not null) then raise exception 'Item alterado.';end if;
 if not p_restore and exists(select 1 from public.sharks_doc_nodes where parent_id=p_id and archived_at is null and (kind<>'document' or exists(select 1 from public.sharks_workspace w cross join lateral jsonb_array_elements(w.body->'items') x where x->>'id'=document_id and x->>'section'='Documentação' and not public.sharks_archived(x)))) then raise exception 'Mova o conteúdo da pasta antes de arquivá-la.';end if;
 if p_restore then perform sharks_private.doc_parent(n.parent_id,null);end if;
 update public.sharks_doc_nodes set archived_at=case when p_restore then null else now() end,updated_at=now() where id=p_id;
 perform sharks_private.doc_audit(p_id,case when p_restore then 'Restaurar' else 'Arquivar' end,jsonb_build_object('name',n.name,'reason',trim(p_reason)));
end;$$;
revoke all on function public.sharks_docs_list(),public.sharks_docs_folder(text,uuid),public.sharks_docs_reserve(text,bigint,text,uuid),public.sharks_docs_finish(uuid),public.sharks_docs_cancel(uuid),public.sharks_docs_move(uuid,uuid,text),public.sharks_docs_place(text,uuid),public.sharks_docs_archive(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.sharks_docs_list(),public.sharks_docs_folder(text,uuid),public.sharks_docs_reserve(text,bigint,text,uuid),public.sharks_docs_finish(uuid),public.sharks_docs_cancel(uuid),public.sharks_docs_move(uuid,uuid,text),public.sharks_docs_place(text,uuid),public.sharks_docs_archive(uuid,boolean,text) to authenticated;
notify pgrst,'reload schema';