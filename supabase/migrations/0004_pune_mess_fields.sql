alter table public.messes
  add column if not exists area text;

alter table public.messes
  add column if not exists food_type text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.messes'::regclass
      and conname = 'messes_food_type_check'
  ) then
    alter table public.messes
      add constraint messes_food_type_check
      check (food_type is null or food_type in ('veg', 'non_veg', 'both'));
  end if;
end;
$$;

create unique index if not exists messes_name_area_key
  on public.messes (name, area);
