-- Planejamento de temporada (aplicado no projeto SOS)
create table if not exists public.sharks_season_plans (
 id uuid primary key default gen_random_uuid(),
 season integer not null check(season between 1992 and 2100),
 title text not null check(length(trim(title)) between 1 and 160),
 status text not null default 'Rascunho' check(status in ('Rascunho','Em revisão','Aprovado')),
 tournament_id text check(length(tournament_id)<=150),
 target_date date,
 content jsonb not null default '{}'::jsonb check(jsonb_typeof(content)='object' and octet_length(content::text)<=200000),
 revision integer not null default 0 check(revision>=0),
 updated_at timestamptz not null default now()
);
alter table public.sharks_season_plans enable row level security;
revoke all on public.sharks_season_plans from public, anon, authenticated;
grant select,insert,update,delete on public.sharks_season_plans to authenticated;
drop policy if exists "Equipe consulta planejamento" on public.sharks_season_plans;
drop policy if exists "Equipe cria planejamento" on public.sharks_season_plans;
drop policy if exists "Equipe atualiza planejamento" on public.sharks_season_plans;
drop policy if exists "Admin exclui planejamento" on public.sharks_season_plans;
create policy "Equipe consulta planejamento" on public.sharks_season_plans for select to authenticated using ((select public.sharks_access()->>'role') in ('admin','member'));
create policy "Equipe cria planejamento" on public.sharks_season_plans for insert to authenticated with check ((select public.sharks_access()->>'role') in ('admin','member'));
create policy "Equipe atualiza planejamento" on public.sharks_season_plans for update to authenticated using ((select public.sharks_access()->>'role') in ('admin','member')) with check ((select public.sharks_access()->>'role') in ('admin','member'));
create policy "Admin exclui planejamento" on public.sharks_season_plans for delete to authenticated using ((select public.sharks_access()->>'role')='admin');
notify pgrst, 'reload schema';