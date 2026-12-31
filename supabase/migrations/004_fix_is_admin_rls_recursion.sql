-- The profiles RLS policy calls public.is_admin(). When this helper runs as
-- the caller, its query of profiles is subject to that same policy and can
-- recurse until PostgreSQL raises "stack depth limit exceeded".
-- Run the helper with its owner privileges so policy checks can safely ask it
-- whether the current user is an administrator.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_admin = true
  );
$$;
