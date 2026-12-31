-- Restrict supervisor leave decisions to Aravindh's supervisor login and
-- employees whose employee role is Balltracking. Run in Supabase SQL Editor.
create or replace function public.is_balltracking_employee(p_employee_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.app_records e
    where e.collection_name = 'employees'
      and e.record_id = p_employee_id
      and lower(regexp_replace(coalesce(e.data->>'role',''), '[[:space:]_-]+', '', 'g')) = 'balltracking'
  );
$$;

revoke all on function public.is_balltracking_employee(text) from public;
grant execute on function public.is_balltracking_employee(text) to authenticated;

drop policy if exists "Aravindh updates Balltracking leave requests" on public.app_records;
create policy "Aravindh updates Balltracking leave requests" on public.app_records
for update to authenticated
using (
  public.current_app_role() = 'supervisor'
  and auth.uid() = '88877938-72fe-4d51-86b4-b7df01555c50'::uuid
  and collection_name = 'leaves'
  and public.is_balltracking_employee(data->>'emp')
)
with check (
  public.current_app_role() = 'supervisor'
  and auth.uid() = '88877938-72fe-4d51-86b4-b7df01555c50'::uuid
  and collection_name = 'leaves'
  and public.is_balltracking_employee(data->>'emp')
);

drop policy if exists "Aravindh records Balltracking leave decisions" on public.app_records;
create policy "Aravindh records Balltracking leave decisions" on public.app_records
for insert to authenticated
with check (
  public.current_app_role() = 'supervisor'
  and auth.uid() = '88877938-72fe-4d51-86b4-b7df01555c50'::uuid
  and collection_name in ('approvals','attendance')
  and public.is_balltracking_employee(data->>'emp')
);

drop policy if exists "Aravindh updates Balltracking attendance" on public.app_records;
create policy "Aravindh updates Balltracking attendance" on public.app_records
for update to authenticated
using (
  public.current_app_role() = 'supervisor'
  and auth.uid() = '88877938-72fe-4d51-86b4-b7df01555c50'::uuid
  and collection_name = 'attendance'
  and public.is_balltracking_employee(data->>'emp')
)
with check (
  public.current_app_role() = 'supervisor'
  and auth.uid() = '88877938-72fe-4d51-86b4-b7df01555c50'::uuid
  and collection_name = 'attendance'
  and public.is_balltracking_employee(data->>'emp')
);

-- Perform supervisor decisions and their related approval/attendance writes
-- atomically through a tightly scoped security-definer function. This avoids
-- client-side RLS differences between the three records involved.
create or replace function public.decide_balltracking_leave(
  p_leave_id text,
  p_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_leave public.app_records%rowtype;
  v_day date;
  v_decided_at timestamptz := now();
  v_decided_by text;
begin
  if auth.uid() <> '88877938-72fe-4d51-86b4-b7df01555c50'::uuid
     or public.current_app_role() <> 'supervisor' then
    raise exception 'Only the Balltracking supervisor can decide these leave requests' using errcode = '42501';
  end if;
  if p_status not in ('Approved','Rejected','Waitlisted') then
    raise exception 'Invalid leave decision';
  end if;
  if p_status = 'Waitlisted' and coalesce(trim(p_note),'') = '' then
    raise exception 'A waitlist note is required';
  end if;

  select * into v_leave
  from public.app_records
  where collection_name = 'leaves' and record_id = p_leave_id
  for update;
  if not found then raise exception 'Leave request not found'; end if;
  if not public.is_balltracking_employee(v_leave.data->>'emp') then
    raise exception 'This supervisor can decide only Balltracking employee leave requests' using errcode = '42501';
  end if;
  if coalesce(v_leave.data->>'status','') not in ('Pending','Waitlisted') then
    raise exception 'This leave request has already been decided';
  end if;

  select full_name into v_decided_by from public.profiles where id = auth.uid();
  update public.app_records
  set data = data || jsonb_build_object('status',p_status,'decidedAt',v_decided_at,'decidedBy',coalesce(v_decided_by,'Supervisor'))
             || case when p_status = 'Waitlisted' then jsonb_build_object('managerNote',trim(p_note)) else '{}'::jsonb end,
      updated_at = v_decided_at
  where collection_name = 'leaves' and record_id = p_leave_id;

  insert into public.app_records(collection_name,data,created_by)
  values ('approvals',jsonb_build_object('leaveId',p_leave_id,'emp',v_leave.data->>'emp','decision',p_status,'decidedAt',v_decided_at,'decidedBy',coalesce(v_decided_by,'Supervisor'),'note',coalesce(p_note,'')),auth.uid());

  if p_status = 'Approved' then
    for v_day in
      select generate_series((v_leave.data->>'from')::date,(v_leave.data->>'to')::date,interval '1 day')::date
    loop
      insert into public.app_records(collection_name,record_id,data,created_by)
      values ('attendance',(v_leave.data->>'emp')||'_'||v_day::text,jsonb_build_object('emp',v_leave.data->>'emp','date',v_day::text,'status',v_leave.data->>'type','by','Leave request approved by '||coalesce(v_decided_by,'Supervisor'),'at',v_decided_at,'leaveId',p_leave_id),auth.uid())
      on conflict (collection_name,record_id) do update
      set data = excluded.data, updated_at = v_decided_at;
    end loop;
  end if;

  return jsonb_build_object('status',p_status,'leave_id',p_leave_id);
end;
$$;

revoke all on function public.decide_balltracking_leave(text,text,text) from public;
grant execute on function public.decide_balltracking_leave(text,text,text) to authenticated;
