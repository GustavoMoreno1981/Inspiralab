-- FriendLink Techoaerospace: contraseña, dependencias y personal.
-- Ejecutar en Supabase → SQL Editor (proyecto InspiralabOficial).
-- Las fotos usan el bucket público "uploads". Si todavía no existe,
-- ejecuta también supabase/add-storage-uploads.sql.

create table if not exists public.friendlink_settings (
  id text primary key default 'main',
  password text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.friendlink_dependencias (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.friendlink_employees (
  id text primary key,
  dependencia_id text not null references public.friendlink_dependencias (id) on delete cascade,
  first_name text not null,
  last_name text not null,
  started_on date not null,
  birthday date not null,
  phone text not null default '',
  email text not null default '',
  nationality text not null default '',
  photo text not null default '',
  note text not null default '',
  calamity text not null default '',
  greetings jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists friendlink_employees_dependencia_idx
  on public.friendlink_employees (dependencia_id);

alter table public.friendlink_settings enable row level security;
alter table public.friendlink_dependencias enable row level security;
alter table public.friendlink_employees enable row level security;

drop policy if exists "anon_all_friendlink_settings" on public.friendlink_settings;
drop policy if exists "anon_all_friendlink_dependencias" on public.friendlink_dependencias;
drop policy if exists "anon_all_friendlink_employees" on public.friendlink_employees;

create policy "anon_all_friendlink_settings"
  on public.friendlink_settings
  for all
  to anon, authenticated
  using (true)
  with check (true);

create policy "anon_all_friendlink_dependencias"
  on public.friendlink_dependencias
  for all
  to anon, authenticated
  using (true)
  with check (true);

create policy "anon_all_friendlink_employees"
  on public.friendlink_employees
  for all
  to anon, authenticated
  using (true)
  with check (true);

grant all on table public.friendlink_settings to anon, authenticated, service_role;
grant all on table public.friendlink_dependencias to anon, authenticated, service_role;
grant all on table public.friendlink_employees to anon, authenticated, service_role;
