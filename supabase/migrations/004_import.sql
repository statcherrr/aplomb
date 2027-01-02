-- M4b: CSV import batches, atomic import, undo
begin;

create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.trading_accounts(id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 200),
  inserted int not null default 0,
  skipped int not null default 0,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
create index import_batches_account_idx on public.import_batches (account_id, created_at desc);

alter table public.trades
  add column import_batch_id uuid references public.import_batches(id) on delete set null;
create index trades_import_batch_idx on public.trades (import_batch_id) where import_batch_id is not null;

alter table public.import_batches enable row level security;
revoke all on public.import_batches from anon, authenticated;
grant select on public.import_batches to authenticated;
create policy import_batches_select_own on public.import_batches for select to authenticated
using (exists (select 1 from public.trading_accounts a
  where a.id = import_batches.account_id and a.user_id = (select auth.uid())));

-- All rows are saved or none. Rows whose external_id already exists are skipped.
create function public.import_trades(p_account_id uuid, p_file_name text, p_rows jsonb)
returns public.import_batches language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_currency text;
  v_batch public.import_batches;
  v_row jsonb;
  v_n int := 0;
  r public.trades;
begin
  select currency into v_currency from public.trading_accounts
    where id = p_account_id and user_id = auth.uid() and archived_at is null for update;
  if not found then raise exception 'trade_not_found' using errcode = 'TR004'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    perform public._trade_bad('rows must be an array');
  end if;
  if jsonb_array_length(p_rows) not between 1 and 2000 then
    perform public._trade_bad('between 1 and 2000 rows');
  end if;
  if p_file_name is null or char_length(btrim(p_file_name)) not between 1 and 200 then
    perform public._trade_bad('file name is invalid');
  end if;

  insert into public.import_batches (account_id, file_name)
    values (p_account_id, btrim(p_file_name)) returning * into v_batch;

  for v_row in select value from jsonb_array_elements(p_rows) with ordinality order by ordinality loop
    v_n := v_n + 1;
    begin
      r := public._trade_build(v_row, v_currency, null);
      if r.external_id is null then perform public._trade_bad('external_id is required'); end if;
    exception when sqlstate 'TR001' or sqlstate 'TR002' or sqlstate 'TR005' then
      raise exception 'row %: %', v_n, sqlerrm using errcode = sqlstate;
    end;
    if exists (select 1 from public.trades t
        where t.account_id = p_account_id and t.external_id = r.external_id) then
      v_batch.skipped := v_batch.skipped + 1;
      continue;
    end if;
    r.id := gen_random_uuid();
    r.account_id := p_account_id;
    r.import_batch_id := v_batch.id;
    r.revision := 1;
    r.created_at := clock_timestamp();
    r.updated_at := r.created_at;
    insert into public.trades select r.*;
    perform public._trade_snapshot(r, 'create');
    v_batch.inserted := v_batch.inserted + 1;
  end loop;

  update public.import_batches set inserted = v_batch.inserted, skipped = v_batch.skipped
    where id = v_batch.id;
  return v_batch;
end $$;

-- Soft-deletes the batch's untouched trades. Edited, deleted or restored ones are kept.
-- external_id is released so the file can be imported again.
create function public.undo_import(p_batch_id uuid)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.trades; v_batch public.import_batches; v_n int := 0;
begin
  select b.* into v_batch from public.import_batches b
    join public.trading_accounts a on a.id = b.account_id
    where b.id = p_batch_id and a.user_id = auth.uid() and a.archived_at is null
    for update of b;
  if not found then raise exception 'batch_not_found' using errcode = 'TR004'; end if;
  if v_batch.undone_at is not null then raise exception 'wrong_state' using errcode = 'TR006'; end if;

  for r in update public.trades set deleted_at = clock_timestamp(), updated_at = clock_timestamp(),
      revision = revision + 1, external_id = null
      where import_batch_id = p_batch_id and revision = 1 and deleted_at is null
      returning * loop
    perform public._trade_snapshot(r, 'delete');
    v_n := v_n + 1;
  end loop;
  update public.import_batches set undone_at = clock_timestamp() where id = p_batch_id;
  return v_n;
end $$;

revoke all on function public.import_trades(uuid, text, jsonb), public.undo_import(uuid) from public, anon;
grant execute on function public.import_trades(uuid, text, jsonb), public.undo_import(uuid) to authenticated;

commit;
