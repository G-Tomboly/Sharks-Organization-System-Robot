create or replace function public.sharks_save_robot_phase(p_phase text,p_expected jsonb,p_value jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); w public.sharks_workspace%rowtype; old_plan jsonb; base jsonb; merged jsonb; active_body jsonb; full_body jsonb; problem text; k text; conflicts text[]:='{}'; rev integer;
 blank constant jsonb:='{"start":"","end":"","status":"Planejado","owners":[],"goal":"","scope":"","deliverables":"","criteria":"","risks":"","budget":"","decisions":"","cad":"","checks":[]}'::jsonb;
begin
 if uid is null or public.sharks_role() not in ('admin','member') or public.sharks_role() is null then return jsonb_build_object('error','Acesso de edição não autorizado.','status',403);end if;
 if p_phase is null or p_phase not in ('baby','kid','bot') or jsonb_typeof(p_value) is distinct from 'object' or (p_expected is not null and p_expected<>'null'::jsonb and jsonb_typeof(p_expected)<>'object') or octet_length(p_value::text)>40000 or coalesce(octet_length(p_expected::text),0)>40000 then return jsonb_build_object('error','Planejamento inválido.','status',422);end if;
 if exists(select 1 from jsonb_object_keys(p_value) f where not blank ? f) or exists(select 1 from jsonb_object_keys(blank) f where not p_value ? f) then return jsonb_build_object('error','Campos da fase inválidos.','status',422);end if;
 select * into w from public.sharks_workspace where id=1 for update;
 if not found then return jsonb_build_object('error','Painel indisponível.','status',404);end if;
 old_plan:=coalesce(w.body->'robotRoadmap'->p_phase,blank);
 base:=coalesce(nullif(p_expected,'null'::jsonb),blank);
 merged:=old_plan;
 for k in select jsonb_object_keys(blank) loop
  if p_value->k is distinct from base->k then
   if old_plan->k is distinct from base->k and old_plan->k is distinct from p_value->k then conflicts:=array_append(conflicts,k);
   else merged:=jsonb_set(merged,array[k],p_value->k,true);end if;
  end if;
 end loop;
 if cardinality(conflicts)>0 then return jsonb_build_object('error','Outra pessoa alterou os mesmos campos. Revise o rascunho antes de salvar.','status',409,'conflicts',to_jsonb(conflicts),'current',old_plan);end if;
 full_body:=jsonb_set(w.body,'{robotRoadmap}',coalesce(w.body->'robotRoadmap','{}'::jsonb)||jsonb_build_object(p_phase,merged),true);
 active_body:=jsonb_set(full_body,'{items}',coalesce((select jsonb_agg(x order by n) from jsonb_array_elements(full_body->'items') with ordinality as t(x,n) where not public.sharks_archived(x)),'[]'::jsonb));
 problem:=public.sharks_validate(active_body);
 if problem is not null then return jsonb_build_object('error',problem,'status',422);end if;
 rev:=w.revision;
 if full_body is distinct from w.body then
  insert into public.sharks_audit(revision,actor,previous_body) values(w.revision+1,uid,w.body);
  update public.sharks_workspace set body=full_body,revision=revision+1 where id=1 returning revision into rev;
 end if;
 return jsonb_build_object('revision',rev,'data',active_body,'plan',merged);
end;$$;
revoke all on function public.sharks_save_robot_phase(text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.sharks_save_robot_phase(text,jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
