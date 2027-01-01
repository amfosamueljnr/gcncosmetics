create table public.routines (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null,
  description text not null default '',
  tags text[] not null default '{}',
  steps text[] not null default '{}',
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index routines_published_category_idx on public.routines(is_published, category);
create trigger routines_set_updated_at before update on public.routines
for each row execute function public.set_updated_at();

alter table public.routines enable row level security;

create policy "published routines are public"
on public.routines for select
using (is_published = true);

create policy "admins manage routines"
on public.routines for all to authenticated
using (public.is_admin())
with check (public.is_admin());
