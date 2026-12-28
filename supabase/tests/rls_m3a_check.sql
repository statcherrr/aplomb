-- M3a DB test. Self-contained; rolls everything back.
begin;
do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  acc_a uuid; acc_eur uuid;
  t public.trades;
  base jsonb := '{"asset_class":"futures","symbol":"es","side":"long","size":2,
    "entry_time":"2026-01-05T14:30:00Z","entry_price":5000,
    "exit_time":"2026-01-05T15:00:00Z","exit_price":5010,"stop_price":4995,"fees":10}';
  c record;
  n int;
begin
  insert into auth.users (id, email) values (a, a || '@test.local'), (b, b || '@test.local');
  insert into public.trading_accounts (user_id, name, starting_balance) values (a, 'A', 1000)
    returning id into acc_a;
  insert into public.trading_accounts (user_id, name, starting_balance, currency)
    values (a, 'EUR', 1000, 'EUR') returning id into acc_eur;

  perform set_config('request.jwt.claims', json_build_object('sub', a)::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;

  -- math: (5010-5000)*2*50 - 10 = 990; risk 5*2*50 = 500; R = 1.98
  t := public.create_trade(acc_a, base);
  assert t.pnl = 990 and t.r_multiple = 1.98 and t.symbol = 'ES' and t.revision = 1, 'futures math';
  t := public.create_trade(acc_a, base || '{"asset_class":"forex","symbol":"EURUSD","side":"short",
    "size":0.5,"entry_price":1.1000,"exit_price":1.0990,"stop_price":1.1005,"fees":0}');
  assert t.pnl = 50 and t.r_multiple = 2, 'forex math';
  t := public.create_trade(acc_a, (base - 'exit_time' - 'exit_price') || '{"asset_class":"equities","symbol":"AAPL"}');
  assert t.pnl is null and t.point_value = 1, 'open equity trade';

  -- rejected inputs
  for c in select * from (values
    (acc_a, base || '{"pnl":999999}', 'TR001'),
    (acc_a, base || '{"size":0}', 'TR001'),
    (acc_a, base || '{"size":1.5}', 'TR001'),
    (acc_a, base || '{"size":"2"}', 'TR001'),
    (acc_a, base || '{"entry_time":"2026-01-05 14:30"}', 'TR001'),
    (acc_a, base || '{"entry_time":"2026-02-30T10:00:00Z"}', 'TR001'),
    (acc_a, base || '{"exit_time":"2099-01-01T00:00:00Z"}', 'TR001'),
    (acc_a, base || '{"exit_time":"2026-01-05T14:00:00Z"}', 'TR001'),
    (acc_a, base - 'exit_price', 'TR001'),
    (acc_a, base || '{"symbol":"   "}', 'TR001'),
    (acc_a, base || '{"symbol":"ZZZ"}', 'TR002'),
    (acc_eur, base, 'TR005')
  ) v(acc, body, code) loop
    begin
      perform public.create_trade(c.acc, c.body);
      raise exception 'accepted bad input % %', c.code, c.body;
    exception when others then
      assert sqlstate = c.code, 'expected ' || c.code || ' got ' || sqlstate || ' ' || sqlerrm;
    end;
  end loop;

  -- lifecycle
  t := public.create_trade(acc_a, base || '{"external_id":"x1"}');
  t := public.update_trade(t.id, 1, base || '{"exit_price":4990}');
  assert t.pnl = -1010 and t.revision = 2, 'update';
  begin perform public.update_trade(t.id, 1, base); raise exception 'no TR003';
  exception when sqlstate 'TR003' then null; end;
  begin perform public.restore_trade(t.id, 2); raise exception 'no TR006';
  exception when sqlstate 'TR006' then null; end;
  t := public.delete_trade(t.id, 2);
  assert t.deleted_at is not null and t.revision = 3, 'delete';
  begin perform public.update_trade(t.id, 3, base); raise exception 'no TR006 on update';
  exception when sqlstate 'TR006' then null; end;
  t := public.restore_trade(t.id, 3);
  assert t.deleted_at is null and t.revision = 4, 'restore';
  select count(*) into n from public.trade_revisions where trade_id = t.id;
  assert n = 4, 'revision count';

  -- no direct writes
  begin update public.trades set pnl = 1; raise exception 'direct update allowed';
  exception when insufficient_privilege then null; end;
  begin delete from public.trade_revisions; raise exception 'direct delete allowed';
  exception when insufficient_privilege then null; end;
  begin insert into public.instruments (asset_class, symbol, name, point_value)
    values ('futures','FAKE','x',1); raise exception 'instrument insert allowed';
  exception when insufficient_privilege then null; end;
  begin perform public._trade_lock(t.id, 4); raise exception 'helper callable';
  exception when insufficient_privilege then null; end;

  -- user B isolation
  perform set_config('request.jwt.claims', json_build_object('sub', b)::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  select count(*) into n from public.trades; assert n = 0, 'B sees trades';
  select count(*) into n from public.trade_revisions; assert n = 0, 'B sees revisions';
  begin perform public.create_trade(acc_a, base); raise exception 'B created';
  exception when sqlstate 'TR004' then null; end;
  begin perform public.update_trade(t.id, 4, base); raise exception 'B updated';
  exception when sqlstate 'TR004' then null; end;
  begin perform public.delete_trade(t.id, 4); raise exception 'B deleted';
  exception when sqlstate 'TR004' then null; end;

  -- anon
  set local role anon;
  begin perform count(*) from public.trades; raise exception 'anon read';
  exception when insufficient_privilege then null; end;
  begin perform public.create_trade(acc_a, base); raise exception 'anon create';
  exception when insufficient_privilege then null; end;

  reset role;
  update public.trading_accounts set archived_at = now() where id = acc_a;
  perform set_config('request.jwt.claims', json_build_object('sub', a)::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  begin perform public.delete_trade(t.id, 4); raise exception 'archived writable';
  exception when sqlstate 'TR004' then null; end;
  reset role;
end
$test$;
rollback;
select 'RLS M3a checks passed' as result;
