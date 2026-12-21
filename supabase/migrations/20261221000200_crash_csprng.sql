-- Same unsigned 32-bit uniform draw as the shared Web Crypto engine.
create function public._draw_crash_point()
returns numeric
language plpgsql
volatile
set search_path = ''
as $$
declare
  bytes bytea := extensions.gen_random_bytes(4);
  u double precision;
begin
  u := ((get_byte(bytes, 0)::bigint << 24)
      | (get_byte(bytes, 1)::bigint << 16)
      | (get_byte(bytes, 2)::bigint << 8)
      | get_byte(bytes, 3)::bigint) / 4294967296::double precision;
  if u < 0.03 then
    return 1.00;
  end if;
  return least(500.00, greatest(1.00, trunc((0.97 / (1.0 - u))::numeric, 2)));
end;
$$;

revoke execute on function public._draw_crash_point() from public, anon, authenticated, service_role;

create or replace function public.solo_crash_start(
  p_id uuid,
  p_key uuid,
  p_version bigint,
  p_wager integer,
  p_auto numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players;
  v_limit integer;
  v_point numeric;
  v_auto numeric := case when p_auto is not null then round(p_auto::numeric, 2) else null end;
  v_now_ms bigint;
  v_view jsonb;
begin
  select * into strict v_player from public.players where id = p_id for update;
  perform public._check_player(p_id, p_key);
  if p_version is distinct from v_player.solo_version then
    raise exception 'STALE_ROUND';
  end if;
  if v_player.solo_view is not null then
    raise exception 'ROUND_IN_PROGRESS';
  end if;

  select table_limit into v_limit from public.casino_config where id = 1;
  if p_wager is null or p_wager <= 0 or v_player.is_bankrupt
     or v_player.balance < p_wager or p_wager > v_limit then
    raise exception 'INSUFFICIENT_CHIPS';
  end if;
  if v_auto is not null and (v_auto < 1.05 or v_auto > 500) then
    raise exception 'INVALID_BET';
  end if;

  v_point := public._draw_crash_point();

  if v_point = 1.00 then
    return public._settle_solo_crash(v_player, p_wager, p_wager, 1.00, null);
  end if;

  v_now_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_view := jsonb_build_object(
    'game', 'crash',
    'wager', p_wager,
    'started', v_now_ms,
    'auto', v_auto
  );

  update public.player_private
  set pending = jsonb_build_object('view', v_view, 'point', v_point)
  where player_id = p_id;

  update public.players
  set
    balance = balance - p_wager,
    solo_view = v_view,
    solo_version = solo_version + 1,
    last_seen_at = now()
  where id = p_id
  returning * into v_player;

  return jsonb_build_object(
    'serverNowMs', v_now_ms,
    'player', to_jsonb(v_player),
    'round', null,
    'result', null
  );
end;
$$;

create or replace function public.host_transition_group_round(
  p_pin text,
  p_round_id uuid,
  p_next_status text,
  p_config_patch jsonb default null,
  p_result jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gr public.group_rounds%rowtype;
  v_point numeric;
  v_start_ts timestamptz;
begin
  perform public._assert_host_pin(p_pin);

  select * into strict v_gr from public.group_rounds where id = p_round_id for update;
  if v_gr.status not in ('betting', 'locked') or p_next_status not in ('locked', 'revealing')
    then raise exception 'INVALID_TRANSITION'; end if;
  if v_gr.game_type = 'crash' and p_next_status = 'revealing' then
    v_point := public._draw_crash_point();
    -- 전 기기 동시 1.00x 출발을 위한 1.5초 동기화 카운트다운
    v_start_ts := clock_timestamp() + interval '1500 milliseconds';
    insert into public.crash_private(round_id, point, deadline)
    values (p_round_id, v_point, v_start_ts + make_interval(secs => ln(v_point::double precision) / 0.068));
    p_config_patch := jsonb_build_object(
      'startedAtMs', floor(extract(epoch from v_start_ts) * 1000)::bigint,
      'countdownMs', 1500
    );
    p_result := null;
  end if;
  update public.group_rounds
  set
    status = p_next_status,
    config = case when p_config_patch is not null then config || p_config_patch else config end,
    result = coalesce(p_result, result),
    settled_at = case when p_next_status = 'settled' then now() else settled_at end
  where id = p_round_id
  returning * into v_gr;

  if not found then
    raise exception 'GROUP_ROUND_NOT_FOUND';
  end if;

  return to_jsonb(v_gr);
end;
$$;
