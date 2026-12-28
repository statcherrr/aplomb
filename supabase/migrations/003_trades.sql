-- M3a: instruments, trades, trade_revisions, RPC-only writes
-- Errors: TR001 invalid input, TR002 unknown instrument, TR003 stale revision,
--         TR004 not found, TR005 currency mismatch, TR006 wrong state
begin;

create table public.instruments (
  id uuid primary key default gen_random_uuid(),
  asset_class text not null check (asset_class in ('futures','forex')),
  symbol text not null,
  name text not null,
  point_value numeric not null check (point_value > 0),
  currency text not null default 'USD',
  unique (asset_class, symbol)
);

-- futures: USD per 1.00 price move per contract. forex: units per 1.00 lot.
insert into public.instruments (asset_class, symbol, name, point_value) values
  ('futures','ES','E-mini S&P 500',50),
  ('futures','MES','Micro E-mini S&P 500',5),
  ('futures','NQ','E-mini Nasdaq-100',20),
  ('futures','MNQ','Micro E-mini Nasdaq-100',2),
  ('futures','YM','E-mini Dow',5),
  ('futures','MYM','Micro E-mini Dow',0.5),
  ('futures','RTY','E-mini Russell 2000',50),
  ('futures','M2K','Micro E-mini Russell 2000',5),
  ('futures','CL','Crude Oil',1000),
  ('futures','MCL','Micro Crude Oil',100),
  ('futures','GC','Gold',100),
  ('futures','MGC','Micro Gold',10),
  ('futures','SI','Silver',5000),
  ('futures','NG','Natural Gas',10000),
  ('futures','ZN','10-Year T-Note',1000),
  ('futures','ZB','30-Year T-Bond',1000),
  ('futures','6E','Euro FX',125000),
  ('futures','6B','British Pound',62500),
  ('forex','EURUSD','Euro / US Dollar',100000),
  ('forex','GBPUSD','British Pound / US Dollar',100000),
  ('forex','AUDUSD','Australian Dollar / US Dollar',100000),
  ('forex','NZDUSD','New Zealand Dollar / US Dollar',100000);

create table public.trades (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.trading_accounts(id) on delete cascade,
  instrument_id uuid references public.instruments(id),
  asset_class text not null check (asset_class in ('futures','forex','equities')),
  symbol text not null,
  side text not null check (side in ('long','short')),
  size numeric not null check (size > 0),
  entry_time timestamptz not null,
  entry_price numeric not null check (entry_price > 0),
  exit_time timestamptz,
  exit_price numeric check (exit_price > 0),
  stop_price numeric check (stop_price > 0),
  fees numeric not null default 0 check (fees >= 0),
  point_value numeric not null check (point_value > 0),
  pnl numeric,
  r_multiple numeric,
  setup text check (char_length(setup) <= 100),
  notes text check (char_length(notes) <= 5000),
  external_id text check (char_length(external_id) <= 200),
  revision int not null default 1 check (revision >= 1),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trades_exit_pair check ((exit_time is null) = (exit_price is null)),
  constraint trades_exit_order check (exit_time is null or exit_time >= entry_time)
);
create index trades_account_entry_idx on public.trades (account_id, entry_time desc);
create unique index trades_external_id_unique on public.trades (account_id, external_id)
  where external_id is not null;

create table public.trade_revisions (
  id bigint generated always as identity primary key,
  trade_id uuid not null references public.trades(id) on delete cascade,
  revision int not null,
  action text not null check (action in ('create','update','delete','restore')),
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique (trade_id, revision)
);

alter table public.instruments enable row level security;
alter table public.trades enable row level security;
alter table public.trade_revisions enable row level security;
revoke all on public.instruments, public.trades, public.trade_revisions from anon, authenticated;
grant select on public.instruments, public.trades, public.trade_revisions to authenticated;

create policy instruments_read on public.instruments for select to authenticated using (true);
create policy trades_select_own on public.trades for select to authenticated
using (exists (select 1 from public.trading_accounts a
  where a.id = trades.account_id and a.user_id = (select auth.uid())));
create policy trade_revisions_select_own on public.trade_revisions for select to authenticated
using (exists (select 1 from public.trades t join public.trading_accounts a on a.id = t.account_id
  where t.id = trade_revisions.trade_id and a.user_id = (select auth.uid())));

create function public._trade_bad(msg text) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'invalid_input: %', msg using errcode = 'TR001';
end $$;

create function public._trade_number(p jsonb, k text, required boolean, min_zero boolean)
returns numeric language plpgsql set search_path = public, pg_temp as $$
declare n numeric;
begin
  if p->k is null or jsonb_typeof(p->k) = 'null' then
    if required then perform public._trade_bad(k || ' is required'); end if;
    return null;
  end if;
  if jsonb_typeof(p->k) <> 'number' then perform public._trade_bad(k || ' must be a number'); end if;
  n := (p->>k)::numeric;
  if n < 0 or (n = 0 and not min_zero) or n > 1000000000000 then
    perform public._trade_bad(k || ' is out of range');
  end if;
  return n;
end $$;

create function public._trade_time(p jsonb, k text, required boolean)
returns timestamptz language plpgsql set search_path = public, pg_temp as $$
declare v timestamptz;
begin
  if p->k is null or jsonb_typeof(p->k) = 'null' then
    if required then perform public._trade_bad(k || ' is required'); end if;
    return null;
  end if;
  if jsonb_typeof(p->k) <> 'string' or (p->>k) !~
     '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$' then
    perform public._trade_bad(k || ' must be ISO 8601 with an offset');
  end if;
  begin
    v := (p->>k)::timestamptz;
  exception when others then
    perform public._trade_bad(k || ' is not a real date');
  end;
  if v > now() + interval '5 minutes' then perform public._trade_bad(k || ' is in the future'); end if;
  return v;
end $$;

create function public._trade_text(p jsonb, k text, max_len int)
returns text language plpgsql set search_path = public, pg_temp as $$
declare v text;
begin
  if p->k is null or jsonb_typeof(p->k) = 'null' then return null; end if;
  if jsonb_typeof(p->k) <> 'string' then perform public._trade_bad(k || ' must be text'); end if;
  v := btrim(p->>k, E' \t\r\n');
  if char_length(v) > max_len then perform public._trade_bad(k || ' is too long'); end if;
  return nullif(v, '');
end $$;

-- Validates input and computes derived fields. p_prev keeps the stored point value
-- when the instrument is unchanged.
create function public._trade_build(p jsonb, p_currency text, p_prev public.trades)
returns public.trades language plpgsql set search_path = public, pg_temp as $$
declare
  r public.trades;
  i public.instruments;
  v_risk numeric;
begin
  if p is null or jsonb_typeof(p) is distinct from 'object' then
    perform public._trade_bad('trade must be a JSON object');
  end if;
  if exists (select 1 from jsonb_object_keys(p) k where k <> all (array[
      'asset_class','symbol','side','size','entry_time','entry_price','exit_time',
      'exit_price','stop_price','fees','setup','notes','external_id'])) then
    perform public._trade_bad('unexpected field');
  end if;

  r.asset_class := public._trade_text(p, 'asset_class', 10);
  if r.asset_class is null or r.asset_class not in ('futures','forex','equities') then
    perform public._trade_bad('asset_class must be futures, forex or equities');
  end if;
  r.symbol := upper(public._trade_text(p, 'symbol', 15));
  if r.symbol is null or r.symbol !~ '^[A-Z0-9][A-Z0-9.\-]*$' then
    perform public._trade_bad('symbol is invalid');
  end if;
  r.side := public._trade_text(p, 'side', 5);
  if r.side is null or r.side not in ('long','short') then
    perform public._trade_bad('side must be long or short');
  end if;

  r.size        := public._trade_number(p, 'size', true, false);
  r.entry_price := public._trade_number(p, 'entry_price', true, false);
  r.exit_price  := public._trade_number(p, 'exit_price', false, false);
  r.stop_price  := public._trade_number(p, 'stop_price', false, false);
  r.fees        := coalesce(public._trade_number(p, 'fees', false, true), 0);
  r.entry_time  := public._trade_time(p, 'entry_time', true);
  r.exit_time   := public._trade_time(p, 'exit_time', false);
  r.setup       := public._trade_text(p, 'setup', 100);
  r.notes       := public._trade_text(p, 'notes', 5000);
  r.external_id := public._trade_text(p, 'external_id', 200);

  if (r.exit_time is null) <> (r.exit_price is null) then
    perform public._trade_bad('exit_time and exit_price must be given together');
  end if;
  if r.exit_time < r.entry_time then perform public._trade_bad('exit_time is before entry_time'); end if;
  if r.asset_class = 'futures' and r.size <> trunc(r.size) then
    perform public._trade_bad('futures size must be whole contracts');
  end if;

  if r.asset_class = 'equities' then
    r.instrument_id := null;
    r.point_value := 1;
  else
    select * into i from public.instruments x
      where x.asset_class = r.asset_class and x.symbol = r.symbol;
    if not found then raise exception 'unknown_instrument' using errcode = 'TR002'; end if;
    if i.currency <> p_currency then raise exception 'currency_mismatch' using errcode = 'TR005'; end if;
    r.instrument_id := i.id;
    r.point_value := case when p_prev.instrument_id = i.id then p_prev.point_value else i.point_value end;
  end if;

  if r.exit_price is not null then
    r.pnl := round((r.exit_price - r.entry_price) * (case r.side when 'long' then 1 else -1 end)
             * r.size * r.point_value - r.fees, 2);
    v_risk := abs(r.entry_price - r.stop_price) * r.size * r.point_value;
    if v_risk > 0 then r.r_multiple := round(r.pnl / v_risk, 4); end if;
  end if;
  return r;
end $$;

-- Locks and returns the caller's trade, enforcing ownership and revision.
create function public._trade_lock(p_trade_id uuid, p_expected_revision int)
returns public.trades language plpgsql set search_path = public, pg_temp as $$
declare v public.trades;
begin
  select t.* into v from public.trades t join public.trading_accounts a on a.id = t.account_id
    where t.id = p_trade_id and a.user_id = auth.uid() and a.archived_at is null
    for update of t;
  if not found then raise exception 'trade_not_found' using errcode = 'TR004'; end if;
  if v.revision is distinct from p_expected_revision then
    raise exception 'stale_revision' using errcode = 'TR003';
  end if;
  return v;
end $$;

create function public._trade_snapshot(p public.trades, p_action text)
returns void language sql set search_path = public, pg_temp as $$
  insert into public.trade_revisions (trade_id, revision, action, snapshot)
  values (p.id, p.revision, p_action, to_jsonb(p));
$$;

create function public.create_trade(p_account_id uuid, p_trade jsonb)
returns public.trades language plpgsql security definer set search_path = public, pg_temp as $$
declare v_currency text; r public.trades;
begin
  select currency into v_currency from public.trading_accounts
    where id = p_account_id and user_id = auth.uid() and archived_at is null for share;
  if not found then raise exception 'trade_not_found' using errcode = 'TR004'; end if;
  r := public._trade_build(p_trade, v_currency, null);
  r.id := gen_random_uuid();
  r.account_id := p_account_id;
  r.revision := 1;
  r.created_at := clock_timestamp();
  r.updated_at := r.created_at;
  begin
    insert into public.trades select r.*;
  exception when unique_violation then
    perform public._trade_bad('external_id already exists');
  end;
  perform public._trade_snapshot(r, 'create');
  return r;
end $$;

create function public.update_trade(p_trade_id uuid, p_expected_revision int, p_trade jsonb)
returns public.trades language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old public.trades; r public.trades; v_currency text;
begin
  v_old := public._trade_lock(p_trade_id, p_expected_revision);
  if v_old.deleted_at is not null then raise exception 'wrong_state' using errcode = 'TR006'; end if;
  select currency into v_currency from public.trading_accounts where id = v_old.account_id;
  r := public._trade_build(p_trade, v_currency, v_old);
  r.id := v_old.id;
  r.account_id := v_old.account_id;
  r.revision := v_old.revision + 1;
  r.created_at := v_old.created_at;
  r.updated_at := clock_timestamp();
  begin
    update public.trades set
      (instrument_id, asset_class, symbol, side, size, entry_time, entry_price, exit_time,
       exit_price, stop_price, fees, point_value, pnl, r_multiple, setup, notes, external_id,
       revision, updated_at)
    = (r.instrument_id, r.asset_class, r.symbol, r.side, r.size, r.entry_time, r.entry_price,
       r.exit_time, r.exit_price, r.stop_price, r.fees, r.point_value, r.pnl, r.r_multiple,
       r.setup, r.notes, r.external_id, r.revision, r.updated_at)
    where id = r.id;
  exception when unique_violation then
    perform public._trade_bad('external_id already exists');
  end;
  perform public._trade_snapshot(r, 'update');
  return r;
end $$;

create function public.delete_trade(p_trade_id uuid, p_expected_revision int)
returns public.trades language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.trades;
begin
  r := public._trade_lock(p_trade_id, p_expected_revision);
  if r.deleted_at is not null then raise exception 'wrong_state' using errcode = 'TR006'; end if;
  update public.trades set deleted_at = clock_timestamp(), updated_at = clock_timestamp(),
    revision = revision + 1 where id = r.id returning * into r;
  perform public._trade_snapshot(r, 'delete');
  return r;
end $$;

create function public.restore_trade(p_trade_id uuid, p_expected_revision int)
returns public.trades language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.trades;
begin
  r := public._trade_lock(p_trade_id, p_expected_revision);
  if r.deleted_at is null then raise exception 'wrong_state' using errcode = 'TR006'; end if;
  update public.trades set deleted_at = null, updated_at = clock_timestamp(),
    revision = revision + 1 where id = r.id returning * into r;
  perform public._trade_snapshot(r, 'restore');
  return r;
end $$;

revoke all on function
  public._trade_bad(text),
  public._trade_number(jsonb, text, boolean, boolean),
  public._trade_time(jsonb, text, boolean),
  public._trade_text(jsonb, text, int),
  public._trade_build(jsonb, text, public.trades),
  public._trade_lock(uuid, int),
  public._trade_snapshot(public.trades, text)
  from public, anon, authenticated;
revoke all on function
  public.create_trade(uuid, jsonb), public.update_trade(uuid, int, jsonb),
  public.delete_trade(uuid, int), public.restore_trade(uuid, int)
  from public, anon;
grant execute on function
  public.create_trade(uuid, jsonb), public.update_trade(uuid, int, jsonb),
  public.delete_trade(uuid, int), public.restore_trade(uuid, int)
  to authenticated;

commit;
