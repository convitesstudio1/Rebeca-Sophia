-- Rebeca Sophia: confirmações públicas de presença e painel privado do anfitrião.
-- Execute este arquivo no SQL Editor do NOVO projeto Supabase.

create extension if not exists pgcrypto;

create table if not exists public.confirmations (
  id uuid primary key default gen_random_uuid(),
  names text not null check (char_length(trim(names)) between 2 and 200),
  confirmation_text text not null default 'Confirmo minha presença'
    check (confirmation_text = 'Confirmo minha presença'),
  created_at timestamptz not null default now()
);

create index if not exists confirmations_created_at_idx
  on public.confirmations (created_at asc);

-- Somente usuários explicitamente cadastrados nesta tabela podem abrir o painel.
create table if not exists public.host_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.confirmations enable row level security;
alter table public.host_access enable row level security;

drop policy if exists public_can_submit_confirmation on public.confirmations;
drop policy if exists authorized_host_can_read_confirmations on public.confirmations;
drop policy if exists host_can_read_own_access on public.host_access;

-- Convidados anônimos podem somente inserir uma confirmação válida.
create policy public_can_submit_confirmation
  on public.confirmations
  for insert
  to anon
  with check (
    char_length(trim(names)) between 2 and 200
    and confirmation_text = 'Confirmo minha presença'
  );

-- A leitura exige sessão autenticada E uma linha de autorização criada pelo anfitrião.
create policy authorized_host_can_read_confirmations
  on public.confirmations
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.host_access
      where host_access.user_id = auth.uid()
    )
  );

-- O usuário autenticado só pode consultar a própria autorização.
create policy host_can_read_own_access
  on public.host_access
  for select
  to authenticated
  using (user_id = auth.uid());

-- Permissões mínimas para a aplicação pública e o painel autenticado.
grant usage on schema public to anon, authenticated;
revoke all on public.confirmations from anon, authenticated;
grant insert (names) on public.confirmations to anon;
grant select on public.confirmations to authenticated;
revoke update, delete, truncate, references, trigger on public.confirmations from anon, authenticated;

revoke all on public.host_access from anon, authenticated;
grant select on public.host_access to authenticated;

-- Proteção adicional: mesmo um comando UPDATE/DELETE executado por engano é recusado.
create or replace function public.prevent_confirmation_changes()
returns trigger
language plpgsql
as $$
begin
  raise exception 'As confirmações são permanentes e não podem ser alteradas ou apagadas.';
end;
$$;

revoke all on function public.prevent_confirmation_changes() from public;
drop trigger if exists confirmations_are_immutable on public.confirmations;
create trigger confirmations_are_immutable
  before update or delete on public.confirmations
  for each row execute function public.prevent_confirmation_changes();

-- Habilita os eventos INSERT para o painel em tempo real, se a publicação existir.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'confirmations'
    ) then
    alter publication supabase_realtime add table public.confirmations;
  end if;
end $$;
