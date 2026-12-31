-- Kadamba Technology Leave Management Tool
-- Run in Supabase Dashboard > SQL Editor. Never expose service_role keys.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  employee_id text,
  role text not null check (role in ('manager','team')),
  created_at timestamptz not null default now()
);

create table if not exists public.app_records (
  collection_name text not null check (collection_name in ('employees','leaves','attendance','approvals')),
  record_id text not null default gen_random_uuid()::text,
  data jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (collection_name, record_id)
);

create index if not exists app_records_collection_created_idx
  on public.app_records(collection_name, created_at);

create or replace function public.current_app_role()
returns text language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = auth.uid() $$;

alter table public.profiles enable row level security;
alter table public.app_records enable row level security;

drop policy if exists "users can read own profile" on public.profiles;
create policy "users can read own profile" on public.profiles
for select to authenticated
using (id = auth.uid() or public.current_app_role() = 'manager');

drop policy if exists "authenticated users read records" on public.app_records;
create policy "authenticated users read records" on public.app_records
for select to authenticated
using (public.current_app_role() in ('manager','team'));

drop policy if exists "team members create own leave requests" on public.app_records;
create policy "team members create own leave requests" on public.app_records
for insert to authenticated
with check (
  public.current_app_role() = 'manager'
  or (
    public.current_app_role() = 'team'
    and collection_name = 'leaves'
    and coalesce(data->>'by','') = coalesce((select full_name from public.profiles where id=auth.uid()),'')
    and coalesce(data->>'emp','') = coalesce((select employee_id from public.profiles where id=auth.uid()),'')
  )
  or (
    public.current_app_role() = 'supervisor'
    and auth.uid() = '88877938-72fe-4d51-86b4-b7df01555c50'::uuid
    and created_by = auth.uid()
    and collection_name = 'leaves'
    and coalesce(data->>'by','') = coalesce((select full_name from public.profiles where id=auth.uid()),'')
    and coalesce(data->>'emp','') = coalesce((select employee_id from public.profiles where id=auth.uid()),'')
  )
);
-- Enable Realtime for app_records if it is not already enabled.
do $$
begin
  alter publication supabase_realtime add table public.app_records;
exception when duplicate_object then null;
when undefined_object then
  raise notice 'Enable Realtime for app_records in the Supabase dashboard.';
end $$;

-- Create accounts in Authentication > Users, then insert their profiles using
-- each user's actual UUID:
-- insert into public.profiles (id, full_name, role)
-- values ('AUTH-USER-UUID-HERE', 'Manager Name', 'manager');
-- insert into public.profiles (id, full_name, role)
-- values ('AUTH-USER-UUID-HERE', 'Employee Name', 'team');



