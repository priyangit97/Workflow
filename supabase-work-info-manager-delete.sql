-- Allow manager accounts to delete work_info records.
-- The policy grants delete access only when RLS is enabled on work_info.
grant delete on table public.work_info to authenticated;

drop policy if exists "managers delete work info" on public.work_info;
create policy "managers delete work info" on public.work_info
for delete to authenticated
using (public.current_app_role() = 'manager');

notify pgrst, 'reload schema';
