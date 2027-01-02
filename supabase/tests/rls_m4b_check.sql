-- M4b DB test. Self-contained; rolls everything back.
begin;
do $test$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  acc uuid; t public.trades; batch public.import_batches; n int;
  rows jsonb := '[
    {"asset_class":"futures","symbol":"ES","side":"long","size":1,"entry_time":"2026-01-05T14:30:00Z",
     "entry_price":5000,"exit_time":"2026-01-05T15:00:00Z","exit_price":5010,"fees":5,"external_id":"a"},
    {"asset_class":"futures","symbol":"NQ","side":"short","size":1,"entry_time":"2026-01-05T14:30:00Z",
     "entry_price":21000,"external_id":"b"}]';
begin
  insert into auth.users (id, email) values (a, a || '@test.local'), (b, b || '@test.local');
  insert into public.trading_accounts (user_id, name, starting_balance) values (a, 'A', 1000) returning id into acc;
  perform set_config('request.jwt.claims', json_build_object('sub', a)::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;

  batch := public.import_trades(acc, 'f.csv', rows);
  assert batch.inserted = 2 and batch.skipped = 0, 'first import';
  select * into t from public.trades where external_id = 'a';
  assert t.pnl = 495 and t.import_batch_id = batch.id, 'math and batch id';
  select count(*) into n from public.trade_revisions where trade_id = t.id; assert n = 1, 'revision';

  batch := public.import_trades(acc, 'f.csv', rows || rows);
  assert batch.inserted = 0 and batch.skipped = 4, 're-import skips';

  -- one bad row saves nothing and names the row
  begin
    perform public.import_trades(acc, 'bad.csv',
      jsonb_build_array((rows->0) || '{"external_id":"c"}', (rows->1) || '{"size":0,"external_id":"d"}'));
    raise exception 'accepted bad row';
  exception when sqlstate 'TR001' then assert sqlerrm like 'row 2:%', 'row number: ' || sqlerrm; end;
  select count(*) into n from public.trades; assert n = 2, 'not atomic';
  select count(*) into n from public.import_batches; assert n = 2, 'failed batch left behind';
  begin perform public.import_trades(acc, 'x.csv', jsonb_build_array((rows->0) - 'external_id'));
    raise exception 'accepted no id'; exception when sqlstate 'TR001' then null; end;

  -- manual create still works with the new column
  t := public.create_trade(acc, (rows->0) - 'external_id');
  assert t.import_batch_id is null, 'manual trade';

  -- undo keeps edited trades and frees the IDs of the rest
  select * into t from public.trades where external_id = 'a';
  perform public.update_trade(t.id, 1, (rows->0) || '{"notes":"kept"}');
  select id into batch.id from public.import_batches where inserted = 2;
  n := public.undo_import(batch.id);
  assert n = 1, 'undo count';
  select count(*) into n from public.trades where import_batch_id = batch.id and deleted_at is null;
  assert n = 1, 'edited trade kept';
  begin perform public.undo_import(batch.id); raise exception 'undo twice';
    exception when sqlstate 'TR006' then null; end;
  assert (public.import_trades(acc, 'f.csv', rows)).inserted = 1, 're-import after undo';

  begin update public.import_batches set inserted = 9; raise exception 'direct update';
    exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims', json_build_object('sub', b)::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  select count(*) into n from public.import_batches; assert n = 0, 'B sees batches';
  begin perform public.import_trades(acc, 'f.csv', rows); raise exception 'B imported';
    exception when sqlstate 'TR004' then null; end;
  begin perform public.undo_import(batch.id); raise exception 'B undid';
    exception when sqlstate 'TR004' then null; end;

  set local role anon;
  begin perform public.import_trades(acc, 'f.csv', rows); raise exception 'anon';
    exception when insufficient_privilege then null; end;
  reset role;
end
$test$;
rollback;
select 'RLS M4b checks passed' as result;
