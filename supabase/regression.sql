-- Run as the schema owner in a disposable test database after applying migrations.
begin;
do $$
declare
  k uuid := gen_random_uuid();
  p players;
  g uuid;
  b uuid;
  data jsonb;
  snap jsonb;
  items jsonb;
  now_ms bigint;
  started_ms bigint;
begin
  update casino_secrets set host_pin_hash=encode(extensions.digest('1234','sha256'),'hex');
  if not host_verify_pin('1234') or host_verify_pin('0000') then raise exception 'PIN'; end if;
  perform host_reset_session('1234');
  update casino_config set initial_chips=10000,table_limit=2000;
  select * into p from join_player('test',k);

  -- Duplicate nicknames are rejected after trimming within the current session.
  begin
    perform join_player(' test ', gen_random_uuid());
    raise exception 'duplicate nickname accepted';
  exception when others then if sqlerrm <> 'DUPLICATE_NICKNAME' then raise; end if; end;

  -- Security privilege checks
  if has_function_privilege('anon','apply_solo(uuid,uuid,bigint,jsonb,boolean)','execute')
     or has_function_privilege('authenticated','read_solo(uuid,uuid,bigint)','execute')
     or has_function_privilege('anon','_settle_group(uuid,jsonb,jsonb)','execute')
     or has_function_privilege('anon','_settle_solo_crash(players,integer,integer,numeric,numeric)','execute')
     or has_function_privilege('anon','public._draw_crash_point()','execute')
     or has_function_privilege('authenticated','public._draw_crash_point()','execute')
     or to_regproc('public.record_solo_round') is not null then raise exception 'unsafe grants'; end if;

  -- CSPRNG crash draws are bounded and quantized to two decimal places.
  if exists (
    select from (select public._draw_crash_point() as point from generate_series(1, 64)) draws
    where point is null or point not between 1.00 and 500.00 or point <> trunc(point, 2)
  ) then raise exception 'invalid crash point'; end if;

  -- Snapshot RPC check
  snap := get_casino_snapshot();
  if (snap->>'serverNowMs')::bigint <= 0 or jsonb_array_length(snap->'players') <> 1 then
    raise exception 'snapshot failed';
  end if;

  -- Invalid key check
  begin
    perform read_solo(p.id,gen_random_uuid(),0);
    raise exception 'wrong player';
  exception when others then if sqlerrm <> 'INVALID_PLAYER' then raise; end if; end;

  -- Multi-step solo (videopoker) via apply_solo with p_expect_idle and returned player/round
  data := apply_solo(p.id,k,0,'{"debit":500,"pending":{"view":{"game":"videopoker","wager":500},"deck":["secret"]}}',true);
  if (data->'player'->>'balance')::integer <> 9500 or (data->'player'->>'solo_version')::bigint <> 1 then
    raise exception 'apply_solo return payload';
  end if;
  begin
    perform apply_solo(p.id,k,1,'{"debit":100,"result":{"gameType":"slots","wager":100,"payout":0,"houseEdge":0.05,"outcomeSummary":{}}}',true);
    raise exception 'expected ROUND_IN_PROGRESS';
  exception when others then if sqlerrm <> 'ROUND_IN_PROGRESS' then raise; end if; end;

  data := read_solo(p.id,k,1);
  if data#>>'{pending,deck,0}' is distinct from 'secret' or
     not exists(select from players where id=p.id and balance=9500 and not (solo_view ? 'deck'))
    then raise exception 'pending state'; end if;
  begin
    perform apply_solo(p.id,k,0,'{"debit":500}',false);
    raise exception 'replayed';
  exception when others then if sqlerrm <> 'STALE_ROUND' then raise; end if; end;
  data := apply_solo(p.id,k,1,'{"debit":0,"result":{"gameType":"videopoker","wager":500,"payout":1000,"houseEdge":0.015,"outcomeSummary":{}}}',false);
  if (data->'round'->>'payout')::integer <> 1000
     or not exists(select from players where id=p.id and balance=10500 and total_ev=-7.5 and solo_view is null)
    then raise exception 'payout'; end if;

  -- Solo Crash direct RPCs (start, grace-window cashout, tick race recovery)
  -- Retry up to 5 times if the 3% instant-1.00x crash happens
  for i in 1..5 loop
    select * into p from players where id = p.id;
    data := solo_crash_start(p.id, k, p.solo_version, 500, null);
    if (data->>'serverNowMs')::bigint <= 0 then raise exception 'crash start serverNowMs'; end if;
    exit when nullif(data->'result', 'null'::jsonb) is null;
  end loop;
  if nullif(data->'result', 'null'::jsonb) is not null then raise exception 'unexpected repeated 1.00x crash'; end if;
  select * into p from players where id = p.id;
  -- Force deterministic flight window: started 10s ago, point=1.95 (deadline ~9.82s -> 180ms past deadline, within 350ms grace)
  now_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  started_ms := now_ms - 10000;
  update player_private
  set pending = jsonb_build_object(
    'view', jsonb_build_object('game', 'crash', 'wager', 500, 'started', started_ms, 'auto', null),
    'point', 1.95
  )
  where player_id = p.id;
  update players
  set solo_view = jsonb_build_object('game', 'crash', 'wager', 500, 'started', started_ms, 'auto', null)
  where id = p.id;

  -- Background tick arriving at deadline + ~180ms (inside 350ms grace window) must NOT settle a loss early
  data := solo_crash_tick(p.id, k, p.solo_version);
  if nullif(data->'result', 'null'::jsonb) is not null or coalesce((data->>'alreadySettled')::boolean, false) is true then
    raise exception 'tick settled loss during grace window: %', data;
  end if;

  -- Claimed 300ms ago (9.70s elapsed < 9.82s deadline) -> should succeed within 350ms grace window!
  data := solo_crash_cashout(p.id, k, p.solo_version, now_ms - 300);
  if (data->'result'->>'payout')::integer <= 500 or (data->'result'->'outcomeSummary'->>'cashedOutAt') is null then
    raise exception 'grace window cashout failed: %', data;
  end if;

  -- Calling cashout again right after tick/cashout settled recovers cleanly
  data := solo_crash_cashout(p.id, k, p.solo_version, now_ms - 300);
  if (data->'result'->>'payout')::integer <= 500 then
    raise exception 'race recovery failed';
  end if;

  -- Tick on already-settled crash returns alreadySettled without throwing
  data := solo_crash_tick(p.id, k, p.solo_version);
  if coalesce((data->>'alreadySettled')::boolean, false) is not true then
    raise exception 'tick alreadySettled failed';
  end if;

  -- Refresh player record for group tests
  select * into p from players where id = p.id;

  -- Group roulette settlement & idempotency
  g:=(host_open_group_round('1234','roulette')->>'id')::uuid;
  b:=(place_group_bet(g,p.id,k,200)#>>'{bet,id}')::uuid;
  perform host_transition_group_round('1234',g,'revealing');
  begin
    perform host_settle_group_round('1234',g,'{}','[]');
    raise exception 'missing bet accepted';
  exception when others then if sqlerrm <> 'INCOMPLETE_SETTLEMENT' then raise; end if; end;
  if not exists(select from group_rounds where id=g and status='revealing') then raise exception 'rollback'; end if;
  items:=jsonb_build_array(jsonb_build_object('betId',b,'playerId',p.id,'wager',200,'payout',400,'houseEdge',0.027));
  perform host_settle_group_round('1234',g,'{}',items);
  perform host_settle_group_round('1234',g,'{}',items);
  if not exists(select from players pl where pl.id=p.id and pl.balance=p.balance+200)
    then raise exception 'group payout'; end if;

  select * into p from players where id = p.id;

  -- Group crash countdown, grace window cashout, lock-free settle_due_crash
  g:=(host_open_group_round('1234','crash')->>'id')::uuid;
  perform place_group_bet(g,p.id,k,200);
  data:=host_transition_group_round('1234',g,'revealing');
  if data->'config' ? 'crashPoint' then raise exception 'point disclosed'; end if;
  if (data->'config'->>'countdownMs')::integer <> 1500 then raise exception 'countdown missing'; end if;

  -- Cashout blocked during 1.5s pre-launch countdown
  if nullif(cashout_group_crash(g,p.id,k,null)->'bet', 'null'::jsonb) is not null then
    raise exception 'countdown cashout allowed';
  end if;

  -- Move startedAtMs to 5s ago, point=3.0, deadline 10s from now
  now_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  update group_rounds set config = config || jsonb_build_object('startedAtMs', now_ms - 5000) where id = g;
  update crash_private set point=3, deadline=clock_timestamp()+interval '10 seconds' where round_id=g;
  if coalesce((settle_due_crash(g)->>'settled')::boolean, false) then raise exception 'early settle'; end if;

  -- Cashout succeeds with claimedAt within grace window
  data := cashout_group_crash(g,p.id,k,now_ms - 100);
  if nullif(data->'bet', 'null'::jsonb) is null or (data->'bet'->>'cashout_multiplier')::numeric <= 1.01 then
    raise exception 'group crash cashout failed: %', data;
  end if;

  -- Still inside 350ms grace after deadline -> do not settle yet
  update crash_private set deadline=clock_timestamp()-interval '100 milliseconds' where round_id=g;
  if coalesce((settle_due_crash(g)->>'settled')::boolean, false) then raise exception 'settled during grace'; end if;

  -- Past deadline + 350ms grace -> settles exactly once
  update crash_private set deadline=clock_timestamp()-interval '1 second' where round_id=g;
  if coalesce((settle_due_crash(g)->>'settled')::boolean, false) is not true then raise exception 'not settled'; end if;
  if coalesce((settle_due_crash(g)->>'settled')::boolean, false) is true
     or not exists(select from players pl where pl.id=p.id and pl.balance > p.balance)
    then raise exception 'crash payout'; end if;

  -- A new session may reuse a nickname.
  perform host_reset_session('1234');
  if (join_player('test', gen_random_uuid())).session_id = p.session_id then
    raise exception 'nickname reused in the original session';
  end if;
end $$;
rollback;
