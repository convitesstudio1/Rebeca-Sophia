-- Rebeca Sophia: confirmações públicas e painel privado da anfitriã.
-- Execute este arquivo no SQL Editor do projeto Supabase Rebeca-Sophia.
create extension if not exists pgcrypto;
create table if not exists public.confirmations (
  id uuid primary key default gen_random_uuid(),
  names text not null check (char_length(trim(names)) between 2 and 200),
  confirmation_text text not null default 'Confirmo minha presença' check (confirmation_text = 'Confirmo minha presença'),
  created_at timestamptz not null default now()
);
create index if not exists confirmations_created_at_idx on public.confirmations (created_at asc);
create table if not exists public.host_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Ana',
  created_at timestamptz not null default now()
);
alter table public.confirmations enable row level security;
alter table public.host_access enable row level security;
create or replace function public.is_rebeca_host()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.host_access h where h.user_id = (select auth.uid())); $$;
revoke all on function public.is_rebeca_host() from public;
grant execute on function public.is_rebeca_host() to authenticated;
drop policy if exists public_can_submit_confirmation on public.confirmations;
drop policy if exists host_can_read_confirmations on public.confirmations;
drop policy if exists host_can_read_own_access on public.host_access;
drop policy if exists public_can_read_confirmations on public.confirmations;
create policy public_can_submit_confirmation on public.confirmations for insert to anon, authenticated
  with check (char_length(trim(names)) between 2 and 200 and confirmation_text = 'Confirmo minha presença');
create policy host_can_read_confirmations on public.confirmations for select to authenticated using (public.is_rebeca_host());
create policy host_can_read_own_access on public.host_access for select to authenticated using (user_id = auth.uid());
grant insert on public.confirmations to anon, authenticated;
grant select on public.confirmations to authenticated;
revoke select on public.confirmations from anon;
revoke update, delete, truncate, references, trigger on public.confirmations from anon, authenticated;
revoke all on public.host_access from anon, authenticated;
grant select on public.host_access to authenticated;
create or replace function public.prevent_confirmation_changes()
returns trigger language plpgsql as $$ begin raise exception 'As confirmações são permanentes e não podem ser alteradas ou apagadas.'; end; $$;
revoke all on function public.prevent_confirmation_changes() from public;
drop trigger if exists confirmations_are_immutable on public.confirmations;
create trigger confirmations_are_immutable before update or delete on public.confirmations for each row execute function public.prevent_confirmation_changes();
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='confirmations') then
    alter publication supabase_realtime add table public.confirmations;
  end if;
end $$;
-- Depois de criar o usuário Ana em Authentication > Users, execute:
-- insert into public.host_access (user_id, display_name)
-- select id, 'Ana' from auth.users where email = 'ana@rebeca-sophia.test'
-- on conflict (user_id) do update set display_name = excluded.display_name;
