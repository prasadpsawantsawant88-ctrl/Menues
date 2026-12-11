-- Transitional single-restaurant snapshot storage. No browser access.
create table if not exists public.menues_state (
  restaurant_id text primary key,
  revision bigint not null check (revision >= 0),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.menues_state enable row level security;
revoke all on public.menues_state from anon, authenticated;
grant select, insert, update on public.menues_state to service_role;

-- Atomic compare-and-swap prevents silent overwrites by stale processes.
create or replace function public.menues_save_state(
  p_restaurant_id text, p_expected_revision bigint, p_snapshot jsonb
) returns bigint
language plpgsql security invoker set search_path = ''
as $$
declare v_revision bigint;
begin
  if p_expected_revision = -1 then
    insert into public.menues_state(restaurant_id, revision, snapshot)
    values (p_restaurant_id, 0, p_snapshot)
    on conflict (restaurant_id) do nothing
    returning revision into v_revision;
  else
    update public.menues_state
    set revision = revision + 1, snapshot = p_snapshot, updated_at = now()
    where restaurant_id = p_restaurant_id and revision = p_expected_revision
    returning revision into v_revision;
  end if;
  if v_revision is null then
    raise exception 'Menues state revision conflict' using errcode = '40001';
  end if;
  return v_revision;
end;
$$;
revoke all on function public.menues_save_state(text,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.menues_save_state(text,bigint,jsonb) to service_role;
