alter table public.messes
  add column if not exists is_sample boolean not null default false;

alter table public.menus
  add column if not exists is_sample boolean not null default false;

alter table public.ratings
  add column if not exists is_sample boolean not null default false;

alter table public.feedback
  add column if not exists is_sample boolean not null default false;

alter table public.reports
  add column if not exists is_sample boolean not null default false;
