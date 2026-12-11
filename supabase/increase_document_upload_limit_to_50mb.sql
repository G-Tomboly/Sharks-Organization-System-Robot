-- Increase SOS RobotTeam document library uploads from 20 MB to 50 MB.
alter table public.sharks_doc_nodes drop constraint sharks_doc_nodes_check;
alter table public.sharks_doc_nodes add constraint sharks_doc_nodes_check check (
 (kind='folder' and document_id is null and object_path is null and file_size is null and ready)
 or (kind='document' and document_id is not null and object_path is null and file_size is null and ready)
 or (kind='file' and document_id is null and object_path is not null and file_size between 1 and 52428800)
);
update storage.buckets set file_size_limit=52428800 where id='sharks-documents';

create or replace function public.sharks_docs_reserve(p_name text,p_size bigint,p_mime text,p_parent uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n public.sharks_doc_nodes; new_id uuid:=gen_random_uuid();
begin
 perform sharks_private.doc_guard();perform sharks_private.doc_parent(p_parent,null);
 if p_name is null or length(trim(p_name)) not between 1 and 240 or p_name ~ '[[:cntrl:]/]' or p_name !~* '\\.(pdf|docx?|xlsx?|pptx?|csv|txt|md|png|jpe?g|webp|zip|stl|step|stp|dxf|json|java|py|cpp|h|log)$' then raise exception 'Tipo ou nome de arquivo não permitido.';end if;
 if p_size is null or p_size<1 or p_size>52428800 then raise exception 'Limite de 50 MB por arquivo.';end if;
 if (select count(*) from public.sharks_doc_nodes where created_by=auth.uid() and not ready and archived_at is null)>=20 then raise exception 'Conclua ou cancele os uploads pendentes antes de continuar.';end if;
 insert into public.sharks_doc_nodes(id,kind,name,parent_id,object_path,file_size,mime,ready,created_by) values(new_id,'file',trim(p_name),p_parent,auth.uid()::text||'/'||new_id::text,p_size,left(coalesce(p_mime,'application/octet-stream'),150),false,auth.uid()) returning * into n;
 perform sharks_private.doc_audit(n.id,'Preparar upload',jsonb_build_object('name',n.name,'size',p_size));return to_jsonb(n);
end;$$;