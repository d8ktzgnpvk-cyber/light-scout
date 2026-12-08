-- Light Scout: user accounts + package sync.
-- Paste this whole file into Supabase → SQL Editor → New query, then Run. Safe to run again.

-- One row per saved package. Times are the app's edit times in milliseconds,
-- so devices can tell which copy is newer. Deleted packages stay as "deleted"
-- rows so the deletion reaches the user's other devices.
create table if not exists public.packages (
  user_id  uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  id       text    not null,
  name     text    not null default '',
  notes    text    not null default '',
  items    jsonb   not null default '[]'::jsonb,
  created  bigint  not null default 0,
  updated  bigint  not null default 0,
  deleted  boolean not null default false,
  primary key (user_id, id)
);

-- Row-level security: each signed-in user can only see and change their own packages.
alter table public.packages enable row level security;

-- Let signed-in users reach the table through the Data API (RLS above still limits them to their own rows).
grant select, insert, update, delete on public.packages to authenticated;

-- Projects (v79): each package can belong to a project, keeps saved versions and a log of when it was shared.
alter table public.packages add column if not exists project  text  not null default '';
alter table public.packages add column if not exists versions jsonb not null default '[]'::jsonb;
alter table public.packages add column if not exists shares   jsonb not null default '[]'::jsonb;

create table if not exists public.projects (
  user_id  uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  id       text    not null,
  name     text    not null default '',
  notes    text    not null default '',
  created  bigint  not null default 0,
  updated  bigint  not null default 0,
  deleted  boolean not null default false,
  primary key (user_id, id)
);
alter table public.projects enable row level security;
grant select, insert, update, delete on public.projects to authenticated;

drop policy if exists "Users read own projects" on public.projects;
create policy "Users read own projects" on public.projects
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users add own projects" on public.projects;
create policy "Users add own projects" on public.projects
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Users change own projects" on public.projects;
create policy "Users change own projects" on public.projects
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Users remove own projects" on public.projects;
create policy "Users remove own projects" on public.projects
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Users read own packages" on public.packages;
create policy "Users read own packages" on public.packages
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Users add own packages" on public.packages;
create policy "Users add own packages" on public.packages
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "Users change own packages" on public.packages;
create policy "Users change own packages" on public.packages
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "Users remove own packages" on public.packages;
create policy "Users remove own packages" on public.packages
  for delete to authenticated using (user_id = (select auth.uid()));

-- In-app "Delete account" (required by the App Store): removes the user and,
-- through the foreign keys above, all of their projects and packages.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Production details per project (v104): company, PO / quote numbers, shoot dates, pickup or delivery.
alter table public.projects add column if not exists info jsonb not null default '{}'::jsonb;

-- Favorites (v116): lights the user hearted, one row per light; unhearting marks the row deleted.
create table if not exists public.favorites (
  user_id  uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  id       text    not null,
  created  bigint  not null default 0,
  updated  bigint  not null default 0,
  deleted  boolean not null default false,
  primary key (user_id, id)
);
alter table public.favorites enable row level security;
grant select, insert, update, delete on public.favorites to authenticated;
drop policy if exists "Users read own favorites" on public.favorites;
create policy "Users read own favorites" on public.favorites
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users add own favorites" on public.favorites;
create policy "Users add own favorites" on public.favorites
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Users change own favorites" on public.favorites;
create policy "Users change own favorites" on public.favorites
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Users remove own favorites" on public.favorites;
create policy "Users remove own favorites" on public.favorites
  for delete to authenticated using (user_id = (select auth.uid()));
