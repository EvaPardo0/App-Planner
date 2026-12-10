-- Ejecuta esto UNA vez en Supabase → SQL Editor → New query → Run.
-- Crea la tabla donde se guardan tus tareas, con seguridad por usuario.

create table if not exists public.items (
  user_id    uuid        not null default auth.uid() references auth.users on delete cascade,
  id         text        not null,
  data       jsonb       not null,
  updated_at bigint      not null,
  deleted    boolean     not null default false,
  server_ts  timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists items_user_ts on public.items (user_id, server_ts);

-- Solo tú puedes leer y escribir tus filas.
alter table public.items enable row level security;
drop policy if exists "own rows" on public.items;
create policy "own rows" on public.items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Marca de tiempo del servidor + "gana el cambio más reciente" entre dispositivos.
create or replace function public.items_before_write() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null; -- ignora escrituras más antiguas que lo guardado
  end if;
  new.server_ts := clock_timestamp();
  return new;
end $$;

drop trigger if exists items_before_write on public.items;
create trigger items_before_write before insert or update on public.items
  for each row execute function public.items_before_write();

-- Tiempo real (cambios del móvil aparecen al instante en el ordenador y viceversa).
do $$ begin
  alter publication supabase_realtime add table public.items;
exception when duplicate_object then null; end $$;
