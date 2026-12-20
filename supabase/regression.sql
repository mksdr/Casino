-- Run as the schema owner in a disposable test database after schema.sql.
begin;
do $$
declare
  k uuid := gen_random_uuid();
  p players;
  g uuid;
  b uuid;
  data jsonb;
  items jsonb;
begin
  update casino_secrets set host_pin_hash=encode(extensions.digest('1234','sha256'),'hex');
  if not host_verify_pin('1234') or host_verify_pin('0000') then raise exception 'PIN'; end if;
  perform host_reset_session('1234');
  update casino_config set initial_chips=10000,table_limit=2000;
  select * into p from join_player('test',k);
  if has_function_privilege('anon','apply_solo(uuid,uuid,bigint,jsonb)','execute')
     or has_function_privilege('authenticated','read_solo(uuid,uuid,bigint)','execute')
     or has_function_privilege('anon','_settle_group(uuid,jsonb,jsonb)','execute')
     or to_regproc('public.record_solo_round') is not null then raise exception 'unsafe grants'; end if;
  begin
    perform read_solo(p.id,gen_random_uuid(),0);
    raise exception 'wrong player';
  exception when others then if sqlerrm <> 'INVALID_PLAYER' then raise; end if; end;
  perform apply_solo(p.id,k,0,'{"debit":500,"pending":{"view":{"game":"videopoker","wager":500},"deck":["secret"]}}');
  data:=read_solo(p.id,k,1);
  if data#>>'{pending,deck,0}' is distinct from 'secret' or
     not exists(select from players where id=p.id and balance=9500 and not (solo_view ? 'deck'))
    then raise exception 'pending state'; end if;
  begin
    perform apply_solo(p.id,k,0,'{"debit":500}');
    raise exception 'replayed';
  exception when others then if sqlerrm <> 'STALE_ROUND' then raise; end if; end;
  perform apply_solo(p.id,k,1,'{"debit":0,"result":{"gameType":"videopoker","wager":500,"payout":1000,"houseEdge":0.015,"outcomeSummary":{}}}');
  if not exists(select from players where id=p.id and balance=10500 and total_ev=-7.5 and solo_view is null)
    then raise exception 'payout'; end if;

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
  if not exists(select from players where id=p.id and balance=10700 and rounds_played=2 and total_ev=-12.9)
    then raise exception 'group payout'; end if;

  g:=(host_open_group_round('1234','crash')->>'id')::uuid;
  perform place_group_bet(g,p.id,k,200);
  data:=host_transition_group_round('1234',g,'revealing');
  if data->'config' ? 'crashPoint' then raise exception 'point disclosed'; end if;
  update crash_private set point=3,deadline=clock_timestamp()+interval '10 seconds' where round_id=g;
  if settle_due_crash(g) then raise exception 'early'; end if;
  perform cashout_group_crash(g,p.id,k);
  update crash_private set deadline=clock_timestamp()-interval '1 second' where round_id=g;
  if not settle_due_crash(g) then raise exception 'not settled'; end if;
  if settle_due_crash(g) is true or not exists(select from players where id=p.id and rounds_played=3 and balance>10700)
    then raise exception 'crash payout'; end if;
end $$;
rollback;
