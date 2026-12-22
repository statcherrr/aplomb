-- M2: rules (versioned, RPC-only writes)
-- Error codes: RL001 invalid_parameters, RL002 rule_type_exists, RL003 stale_rule_version,
--              RL004 rule_not_found, RL006 rules_immutable

create extension if not exists btree_gist;

create type public.rule_type as enum (
  'max_position_size','max_risk_per_trade','daily_loss_limit','max_trades_per_day',
  'trading_window','stop_required','cooldown_after_losses','no_adding_to_losers'
);

create table public.rules (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.trading_accounts(id) on delete cascade,
  rule_key uuid not null,
  type public.rule_type not null,
  parameters jsonb not null,
  active boolean not null default true,
  version int not null check (version >= 1),
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  created_at timestamptz not null default now(),
  constraint rules_effective_range check (effective_to is null or effective_to > effective_from),
  constraint rules_key_version_unique unique (rule_key, version),
  constraint rules_no_overlap exclude using gist (
    rule_key with =,
    tstzrange(effective_from, effective_to) with &&
  )
);

create index rules_account_idx on public.rules (account_id, effective_from desc);
create unique index rules_one_current_per_type on public.rules (account_id, type) where effective_to is null;

alter table public.rules enable row level security;
revoke all on public.rules from anon, authenticated;
grant select on public.rules to authenticated;

create policy rules_select_own on public.rules for select to authenticated
using (exists (
  select 1 from public.trading_accounts a
  where a.id = rules.account_id and a.user_id = (select auth.uid())
));

-- Append-only: the only allowed update is closing an open version (setting effective_to).
create function public.rules_guard_update() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if old.effective_to is not null then
    raise exception 'rules_immutable: closed versions cannot change' using errcode = 'RL006';
  end if;
  if new.effective_to is null
     or new.id is distinct from old.id
     or new.account_id is distinct from old.account_id
     or new.rule_key is distinct from old.rule_key
     or new.type is distinct from old.type
     or new.parameters is distinct from old.parameters
     or new.active is distinct from old.active
     or new.version is distinct from old.version
     or new.effective_from is distinct from old.effective_from
     or new.created_at is distinct from old.created_at then
    raise exception 'rules_immutable: only effective_to may be set' using errcode = 'RL006';
  end if;
  return new;
end $$;

create trigger rules_guard_update before update on public.rules
for each row execute function public.rules_guard_update();

create function public._rule_bad(msg text) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'invalid_parameters: %', msg using errcode = 'RL001';
end $$;

create function public.validate_rule_parameters(p_type public.rule_type, p_params jsonb)
returns void language plpgsql stable set search_path = public, pg_temp as $$
declare
  allowed text[];
  n numeric;
  d jsonb;
  i int;
  seen int[] := '{}';
begin
  if p_params is null or jsonb_typeof(p_params) is distinct from 'object' then
    perform public._rule_bad('parameters must be a JSON object');
  end if;

  allowed := case p_type
    when 'max_position_size'     then array['max_size','unit']
    when 'max_risk_per_trade'    then array['mode','value']
    when 'daily_loss_limit'      then array['mode','value']
    when 'max_trades_per_day'    then array['max_trades']
    when 'trading_window'        then array['start','end','timezone','days']
    when 'cooldown_after_losses' then array['consecutive_losses','cooldown_minutes']
    else array[]::text[]
  end;

  if (select array_agg(k order by k) from jsonb_object_keys(p_params) as k)
     is distinct from (select array_agg(a order by a) from unnest(allowed) as a) then
    perform public._rule_bad('unexpected or missing keys for ' || p_type::text);
  end if;

  if p_type = 'max_position_size' then
    if jsonb_typeof(p_params->'max_size') is distinct from 'number' then
      perform public._rule_bad('max_size must be a number');
    end if;
    n := (p_params->>'max_size')::numeric;
    if n <= 0 or n > 1000000000 then perform public._rule_bad('max_size out of range'); end if;
    if jsonb_typeof(p_params->'unit') is distinct from 'string'
       or (p_params->>'unit') not in ('contracts','lots','shares') then
      perform public._rule_bad('unit must be contracts, lots or shares');
    end if;

  elsif p_type in ('max_risk_per_trade','daily_loss_limit') then
    if jsonb_typeof(p_params->'mode') is distinct from 'string'
       or (p_params->>'mode') not in ('amount','percent') then
      perform public._rule_bad('mode must be amount or percent');
    end if;
    if jsonb_typeof(p_params->'value') is distinct from 'number' then
      perform public._rule_bad('value must be a number');
    end if;
    n := (p_params->>'value')::numeric;
    if n <= 0 or n > 1000000000 then perform public._rule_bad('value out of range'); end if;
    if (p_params->>'mode') = 'percent' and n > 100 then
      perform public._rule_bad('percent value must be at most 100');
    end if;

  elsif p_type = 'max_trades_per_day' then
    if jsonb_typeof(p_params->'max_trades') is distinct from 'number' then
      perform public._rule_bad('max_trades must be a number');
    end if;
    n := (p_params->>'max_trades')::numeric;
    if n <> trunc(n) or n < 1 or n > 1000 then
      perform public._rule_bad('max_trades must be an integer from 1 to 1000');
    end if;

  elsif p_type = 'trading_window' then
    if jsonb_typeof(p_params->'start') is distinct from 'string'
       or (p_params->>'start') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      perform public._rule_bad('start must be HH:MM (24h)');
    end if;
    if jsonb_typeof(p_params->'end') is distinct from 'string'
       or (p_params->>'end') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      perform public._rule_bad('end must be HH:MM (24h)');
    end if;
    if (p_params->>'start') = (p_params->>'end') then
      perform public._rule_bad('start and end must differ');
    end if;
    if jsonb_typeof(p_params->'timezone') is distinct from 'string'
       or not exists (select 1 from pg_timezone_names z where z.name = (p_params->>'timezone')) then
      perform public._rule_bad('timezone is not valid');
    end if;
    if jsonb_typeof(p_params->'days') is distinct from 'array' then
      perform public._rule_bad('days must be an array');
    end if;
    if jsonb_array_length(p_params->'days') not between 1 and 7 then
      perform public._rule_bad('days must have 1 to 7 entries');
    end if;
    for d in select value from jsonb_array_elements(p_params->'days') loop
      if jsonb_typeof(d) is distinct from 'number' then
        perform public._rule_bad('days must be integers');
      end if;
      n := (d #>> '{}')::numeric;
      if n <> trunc(n) or n < 1 or n > 7 then
        perform public._rule_bad('days must be integers from 1 to 7');
      end if;
      i := n::int;
      if i = any(seen) then perform public._rule_bad('days must be unique'); end if;
      seen := seen || i;
    end loop;

  elsif p_type = 'cooldown_after_losses' then
    if jsonb_typeof(p_params->'consecutive_losses') is distinct from 'number' then
      perform public._rule_bad('consecutive_losses must be a number');
    end if;
    n := (p_params->>'consecutive_losses')::numeric;
    if n <> trunc(n) or n < 2 or n > 20 then
      perform public._rule_bad('consecutive_losses must be an integer from 2 to 20');
    end if;
    if jsonb_typeof(p_params->'cooldown_minutes') is distinct from 'number' then
      perform public._rule_bad('cooldown_minutes must be a number');
    end if;
    n := (p_params->>'cooldown_minutes')::numeric;
    if n <> trunc(n) or n < 1 or n > 1440 then
      perform public._rule_bad('cooldown_minutes must be an integer from 1 to 1440');
    end if;
  end if;
end $$;

create function public.add_rule(p_account_id uuid, p_type public.rule_type, p_parameters jsonb)
returns public.rules language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_row public.rules;
begin
  if v_uid is null then raise exception 'rule_not_found' using errcode = 'RL004'; end if;
  perform public.validate_rule_parameters(p_type, p_parameters);
  perform 1 from public.trading_accounts a
    where a.id = p_account_id and a.user_id = v_uid and a.archived_at is null for update;
  if not found then raise exception 'rule_not_found' using errcode = 'RL004'; end if;
  if exists (select 1 from public.rules r
             where r.account_id = p_account_id and r.type = p_type and r.effective_to is null) then
    raise exception 'rule_type_exists' using errcode = 'RL002';
  end if;
  insert into public.rules (account_id, rule_key, type, parameters, active, version, effective_from)
  values (p_account_id, gen_random_uuid(), p_type, p_parameters, true, 1, clock_timestamp())
  returning * into v_row;
  return v_row;
end $$;

create function public.replace_rule(p_rule_key uuid, p_expected_version int, p_parameters jsonb, p_active boolean)
returns public.rules language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_cur public.rules;
  v_new public.rules;
  v_now timestamptz;
begin
  if v_uid is null then raise exception 'rule_not_found' using errcode = 'RL004'; end if;
  select r.* into v_cur
    from public.rules r join public.trading_accounts a on a.id = r.account_id
    where r.rule_key = p_rule_key and a.user_id = v_uid and a.archived_at is null
    order by r.version desc limit 1 for update of r;
  if not found then raise exception 'rule_not_found' using errcode = 'RL004'; end if;
  if v_cur.effective_to is not null or v_cur.version <> p_expected_version then
    raise exception 'stale_rule_version' using errcode = 'RL003';
  end if;
  if p_active is null then perform public._rule_bad('active is required'); end if;
  perform public.validate_rule_parameters(v_cur.type, p_parameters);
  v_now := greatest(clock_timestamp(), v_cur.effective_from + interval '1 microsecond');
  update public.rules set effective_to = v_now where id = v_cur.id;
  insert into public.rules (account_id, rule_key, type, parameters, active, version, effective_from)
  values (v_cur.account_id, v_cur.rule_key, v_cur.type, p_parameters, p_active, v_cur.version + 1, v_now)
  returning * into v_new;
  return v_new;
end $$;

create function public.remove_rule(p_rule_key uuid, p_expected_version int)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_cur public.rules;
begin
  if v_uid is null then raise exception 'rule_not_found' using errcode = 'RL004'; end if;
  select r.* into v_cur
    from public.rules r join public.trading_accounts a on a.id = r.account_id
    where r.rule_key = p_rule_key and a.user_id = v_uid and a.archived_at is null
    order by r.version desc limit 1 for update of r;
  if not found then raise exception 'rule_not_found' using errcode = 'RL004'; end if;
  if v_cur.effective_to is not null or v_cur.version <> p_expected_version then
    raise exception 'stale_rule_version' using errcode = 'RL003';
  end if;
  update public.rules
    set effective_to = greatest(clock_timestamp(), v_cur.effective_from + interval '1 microsecond')
    where id = v_cur.id;
end $$;

revoke all on function public._rule_bad(text) from public, anon, authenticated;
revoke all on function public.validate_rule_parameters(public.rule_type, jsonb) from public, anon, authenticated;
revoke all on function public.add_rule(uuid, public.rule_type, jsonb) from public, anon;
revoke all on function public.replace_rule(uuid, int, jsonb, boolean) from public, anon;
revoke all on function public.remove_rule(uuid, int) from public, anon;
grant execute on function public.add_rule(uuid, public.rule_type, jsonb) to authenticated;
grant execute on function public.replace_rule(uuid, int, jsonb, boolean) to authenticated;
grant execute on function public.remove_rule(uuid, int) to authenticated;
