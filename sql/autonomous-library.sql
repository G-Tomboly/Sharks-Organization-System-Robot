create table public.sharks_autonomous_files (
 collection text not null check (length(trim(collection)) between 1 and 100),
 filename text not null check (length(filename) between 6 and 240 and filename ~* '\.(auto|path)$'),
 kind text not null check (kind in ('auto','path')),
 payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 2097152),
 source text not null default '',
 updated_at timestamptz not null default now(),
 primary key (collection, filename),
 check (lower(right(filename,5)) = '.' || kind)
);
alter table public.sharks_autonomous_files enable row level security;
revoke all on public.sharks_autonomous_files from anon, public;
grant select, insert, update, delete on public.sharks_autonomous_files to authenticated;
create policy "autonomous team read" on public.sharks_autonomous_files for select to authenticated using ((select public.sharks_access()->>'role') in ('admin','member'));
create policy "autonomous admin insert" on public.sharks_autonomous_files for insert to authenticated with check ((select public.sharks_access()->>'role') = 'admin');
create policy "autonomous admin update" on public.sharks_autonomous_files for update to authenticated using ((select public.sharks_access()->>'role') = 'admin') with check ((select public.sharks_access()->>'role') = 'admin');
create policy "autonomous admin delete" on public.sharks_autonomous_files for delete to authenticated using ((select public.sharks_access()->>'role') = 'admin');
