-- ============================================================================
-- GRAND FELT — 카지노 수학 체험 시뮬레이터 Supabase 스키마 & 보안 RPC
-- 내부 체험용(최대 ~10기기, 비로그인) 하이브리드 보안 아키텍처
-- 기본 호스트 PIN: '2026' (아래 casino_secrets의 pin_hash를 변경해 커스터마이징 가능)
-- ============================================================================

begin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- 1. 비공개 호스트 PIN 저장 테이블 (클라이언트 anon 조회 원천 차단)
create table if not exists public.casino_secrets (
  id integer primary key default 1 check (id = 1),
  host_pin_hash text not null,
  updated_at timestamptz not null default now()
);

insert into public.casino_secrets (id, host_pin_hash)
values (1, encode(extensions.digest('2026', 'sha256'), 'hex'))
on conflict (id) do nothing;

-- 2. 공개 카지노 전역 설정 테이블
create table if not exists public.casino_config (
  id integer primary key default 1 check (id = 1),
  session_id uuid not null default gen_random_uuid(),
  initial_chips integer not null default 10000 check (initial_chips >= 100),
  table_limit integer not null default 2000 check (table_limit >= 100),
  roulette_variant text not null default 'european' check (roulette_variant in ('european', 'american')),
  updated_at timestamptz not null default now()
);

insert into public.casino_config (id) values (1)
on conflict (id) do nothing;

-- 3. 비로그인 참가자 테이블
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  nickname text not null check (char_length(trim(nickname)) between 1 and 20),
  balance integer not null default 10000 check (balance >= 0),
  total_granted integer not null default 10000 check (total_granted >= 0),
  total_wagered bigint not null default 0 check (total_wagered >= 0),
  total_won bigint not null default 0 check (total_won >= 0),
  rounds_played integer not null default 0 check (rounds_played >= 0),
  peak_balance integer not null default 10000 check (peak_balance >= 0),
  is_bankrupt boolean not null default false,
  bankrupt_count integer not null default 0 check (bankrupt_count >= 0),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_players_session on public.players(session_id);

-- 4. 단체전 라운드 상태머신 테이블
create table if not exists public.group_rounds (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  game_type text not null check (game_type in ('roulette', 'baccarat', 'crash', 'sicbo')),
  status text not null default 'betting' check (status in ('betting', 'locked', 'revealing', 'settled')),
  config jsonb not null default '{}'::jsonb,
  result jsonb,
  started_at timestamptz not null default now(),
  settled_at timestamptz
);

create index if not exists idx_group_rounds_session on public.group_rounds(session_id, started_at desc);

-- 5. 단체전 참가자 베팅 테이블
create table if not exists public.group_bets (
  id uuid primary key default gen_random_uuid(),
  group_round_id uuid not null references public.group_rounds(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  player_nickname text not null,
  bet_payload jsonb not null default '{}'::jsonb,
  wager integer not null check (wager > 0),
  cashout_multiplier numeric(10, 2),
  payout integer not null default 0 check (payout >= 0),
  settled boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_group_bets_round on public.group_bets(group_round_id);
create index if not exists idx_group_bets_player_unsettled
  on public.group_bets(player_id) where not settled;

-- 6. 전체 플레이 로그 (대수의 법칙 그래프 원천)
create table if not exists public.game_rounds (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  player_id uuid not null references public.players(id) on delete cascade,
  player_nickname text not null,
  game_type text not null check (game_type in ('roulette', 'baccarat', 'crash', 'sicbo', 'blackjack', 'slots', 'videopoker')),
  mode text not null check (mode in ('solo', 'group')),
  group_round_id uuid references public.group_rounds(id) on delete set null,
  wager integer not null check (wager > 0),
  payout integer not null check (payout >= 0),
  net_profit integer not null,
  theoretical_ev numeric(12, 4) not null,
  house_edge numeric(8, 6) not null,
  outcome_summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_game_rounds_session_time on public.game_rounds(session_id, created_at desc);
create index if not exists idx_game_rounds_player_created on public.game_rounds(player_id, created_at desc);
create index if not exists idx_game_rounds_group_round on public.game_rounds(group_round_id) where group_round_id is not null;

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
alter table public.casino_secrets enable row level security;
alter table public.casino_config enable row level security;
alter table public.players enable row level security;
alter table public.group_rounds enable row level security;
alter table public.group_bets enable row level security;
alter table public.game_rounds enable row level security;

-- casino_secrets: anon 직접 접근 전면 금지 (정책 없음 + 권한 회수)
revoke all on public.casino_secrets from public, anon, authenticated;

-- casino_config: 누구나 읽기 가능, 쓰기는 호스트 RPC만 허용
drop policy if exists "config_select_all" on public.casino_config;
create policy "config_select_all" on public.casino_config for select using (true);

-- players: 공개 조회, 참가자 생성과 잔고 갱신은 전용 RPC만 허용
drop policy if exists "players_select_all" on public.players;
grant select on casino_config,players,group_rounds,group_bets,game_rounds to anon,authenticated;
create policy "players_select_all" on public.players for select using (true);
drop policy if exists "players_insert_all" on public.players;

-- group_rounds: 누구나 조회 가능, 생성/변경은 호스트 RPC만 허용
drop policy if exists "group_rounds_select_all" on public.group_rounds;
create policy "group_rounds_select_all" on public.group_rounds for select using (true);

-- group_bets: 누구나 조회 가능, 베팅/캐시아웃은 전용 RPC 사용
drop policy if exists "group_bets_select_all" on public.group_bets;
create policy "group_bets_select_all" on public.group_bets for select using (true);

-- game_rounds: 누구나 조회 가능, 기록은 전용 RPC 사용
drop policy if exists "game_rounds_select_all" on public.game_rounds;
create policy "game_rounds_select_all" on public.game_rounds for select using (true);

-- ============================================================================
-- 내부 헬퍼: 호스트 PIN 검증
-- ============================================================================
create or replace function public._assert_host_pin(p_pin text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text;
begin
  select host_pin_hash into v_hash from public.casino_secrets where id = 1;
  if v_hash is null or encode(extensions.digest(coalesce(p_pin, ''), 'sha256'), 'hex') <> v_hash then
    raise exception 'INVALID_HOST_PIN';
  end if;
end;
$$;
revoke execute on function public._assert_host_pin(text) from public, anon, authenticated;

-- ============================================================================
-- 공개 플레이어 RPC (원자적 잔고 차감·정산 및 파산 처리)
-- ============================================================================
-- The browser holds a random per-player capability. Only its digest is stored.
alter table public.players add column if not exists solo_view jsonb;
alter table public.players add column if not exists solo_version bigint not null default 0;
alter table public.players add column if not exists total_ev numeric not null default 0;
update public.players p set total_ev = (select coalesce(sum(theoretical_ev),0)
  from public.game_rounds where player_id=p.id);

create table if not exists public.player_private (
  player_id uuid primary key references public.players on delete cascade,
  key_hash bytea not null,
  pending jsonb
);
alter table public.player_private enable row level security;
revoke all on public.player_private from public, anon, authenticated;

create table if not exists public.crash_private (
  round_id uuid primary key references public.group_rounds on delete cascade,
  point numeric not null, deadline timestamptz not null
);
alter table public.crash_private enable row level security;
revoke all on public.crash_private from public, anon, authenticated;

drop function if exists public.record_solo_round(uuid,text,integer,integer,numeric,jsonb);
drop function if exists public.place_group_bet(uuid,uuid,integer,jsonb);
drop function if exists public.cashout_group_crash(uuid,uuid,numeric);
drop function if exists public.cashout_group_crash(uuid,uuid,uuid);
drop function if exists public.settle_due_crash(uuid);
drop function if exists public.apply_solo(uuid,uuid,bigint,jsonb);

-- 단일 왕복 스냅샷 조회 RPC (기존 3단계 직렬 조회 통합 + 서버 기준 시각 제공)
create or replace function public.get_casino_snapshot()
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cfg public.casino_config%rowtype;
  v_players jsonb;
  v_rounds jsonb;
  v_active_group public.group_rounds%rowtype;
  v_has_group boolean := false;
  v_active_bets jsonb := '[]'::jsonb;
  v_now_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  select * into strict v_cfg from public.casino_config where id = 1;

  select coalesce(jsonb_agg(to_jsonb(p) order by p.created_at asc), '[]'::jsonb)
    into v_players
  from public.players p
  where p.session_id = v_cfg.session_id;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at asc), '[]'::jsonb)
    into v_rounds
  from (
    select *
    from public.game_rounds
    where session_id = v_cfg.session_id
    order by created_at desc
    limit 300
  ) r;

  select * into v_active_group
  from public.group_rounds
  where session_id = v_cfg.session_id
  order by (status <> 'settled') desc, started_at desc
  limit 1;
  v_has_group := found;

  if v_has_group then
    select coalesce(jsonb_agg(to_jsonb(b) order by b.created_at asc), '[]'::jsonb)
      into v_active_bets
    from public.group_bets b
    where b.group_round_id = v_active_group.id;
  end if;

  return jsonb_build_object(
    'serverNowMs', v_now_ms,
    'config', to_jsonb(v_cfg),
    'players', v_players,
    'rounds', v_rounds,
    'activeGroupRound', case when v_has_group then to_jsonb(v_active_group) else null end,
    'activeGroupBets', v_active_bets
  );
end;
$$;
grant execute on function public.get_casino_snapshot() to anon, authenticated;

create or replace function public.join_player(p_name text,p_key uuid)
returns public.players language plpgsql security definer set search_path=public as $$
declare p public.players;
begin
  insert into public.players(session_id,nickname,balance,total_granted,peak_balance)
  select session_id,trim(p_name),initial_chips,initial_chips,initial_chips from casino_config where id=1
  returning * into p;
  insert into player_private(player_id,key_hash) values(p.id,extensions.digest(p_key::text,'sha256'));
  return p;
end $$;

create or replace function public._check_player(p_id uuid,p_key uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not exists(select from player_private k join players p on p.id=k.player_id
     join casino_config c on c.session_id=p.session_id
     where k.player_id=p_id and k.key_hash=extensions.digest(p_key::text,'sha256'))
  then raise exception 'INVALID_PLAYER'; end if;
end $$;
revoke execute on function public._check_player(uuid, uuid) from public, anon, authenticated;

-- Only the trusted game engine may read cards or commit transitions.
create or replace function public.read_solo(p_id uuid,p_key uuid,p_version bigint)
returns jsonb language plpgsql security definer set search_path=public as $$
declare data jsonb;
begin
  perform _check_player(p_id,p_key);
  select jsonb_build_object('pending',k.pending,'limit',c.table_limit,
    'now',floor(extract(epoch from clock_timestamp())*1000))
  into data from player_private k join players p on k.player_id=p.id
    join casino_config c on c.session_id=p.session_id
    where p.id=p_id and p.solo_version=p_version;
  if not found then raise exception 'STALE_ROUND'; end if;
  return data;
end $$;
revoke execute on function public.read_solo from public,anon,authenticated;
grant execute on function public.read_solo to service_role;

create or replace function public.apply_solo(
  p_id uuid,
  p_key uuid,
  p_version bigint,
  p_change jsonb,
  p_expect_idle boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.players;
  v_round public.game_rounds;
  v_has_round boolean := false;
  next_state jsonb := nullif(p_change->'pending', 'null'::jsonb);
  r jsonb := nullif(p_change->'result', 'null'::jsonb);
  debit integer := (p_change->>'debit')::integer;
  w integer := coalesce((r->>'wager')::integer, 0);
  paid integer := coalesce((r->>'payout')::integer, 0);
  edge numeric := (r->>'houseEdge')::numeric;
  ev numeric(12,4) := coalesce(-w * edge, 0);
  broke boolean;
  v_now_ms bigint;
begin
  select * into strict p from public.players where id = p_id for update;
  perform public._check_player(p_id, p_key);
  if p_version is distinct from p.solo_version then raise exception 'STALE_ROUND'; end if;
  if p_expect_idle and p.solo_view is not null then raise exception 'ROUND_IN_PROGRESS'; end if;
  if debit < 0 or p.balance < debit or (p.solo_view is null and
     (p.is_bankrupt or debit > (select table_limit from public.casino_config where id = 1)))
    then raise exception 'INSUFFICIENT_CHIPS'; end if;
  update public.player_private set pending = next_state where player_id = p_id;
  broke := r is not null and p.balance - debit + paid = 0 and not exists
    (select 1 from public.group_bets where player_id = p_id and not settled);
  update public.players set balance = balance - debit + paid, solo_view = next_state->'view',
    solo_version = solo_version + 1, total_wagered = total_wagered + w, total_won = total_won + paid,
    peak_balance = greatest(peak_balance, balance - debit + paid), total_ev = total_ev + ev,
    rounds_played = rounds_played + (r is not null)::int, is_bankrupt = broke,
    bankrupt_count = bankrupt_count + broke::int, last_seen_at = now()
  where id = p_id
  returning * into p;
  if r is not null then
    insert into public.game_rounds(session_id, player_id, player_nickname, game_type, mode,
      wager, payout, net_profit, theoretical_ev, house_edge, outcome_summary)
    values(p.session_id, p_id, p.nickname, r->>'gameType', 'solo', w, paid, paid - w, ev, edge, r->'outcomeSummary')
    returning * into v_round;
    v_has_round := true;
  end if;
  v_now_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  return jsonb_build_object(
    'serverNowMs', v_now_ms,
    'player', to_jsonb(p),
    'round', case when v_has_round then to_jsonb(v_round) else null end
  );
end;
$$;
revoke execute on function public.apply_solo(uuid, uuid, bigint, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.apply_solo(uuid, uuid, bigint, jsonb, boolean) to service_role;

-- 개인전 크래시 내부 정산 헬퍼 (비공개)
create or replace function public._settle_solo_crash(
  p_player public.players,
  p_wager integer,
  p_debit integer,
  p_point numeric,
  p_cashout numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players;
  v_round public.game_rounds;
  v_payout integer;
  v_cashout numeric;
  v_ev numeric(12,4) := round(-p_wager * 0.03, 4);
  v_summary jsonb;
  v_new_balance integer;
  v_broke boolean;
  v_now_ms bigint;
begin
  if p_cashout is not null and p_cashout >= 1.01 and p_cashout <= p_point and p_point > 1.00 then
    v_cashout := p_cashout;
    v_payout := floor(p_wager * p_cashout)::integer;
  else
    v_cashout := null;
    v_payout := 0;
  end if;

  v_summary := jsonb_build_object('crashPoint', p_point, 'cashedOutAt', v_cashout);
  v_new_balance := p_player.balance - p_debit + v_payout;
  v_broke := v_new_balance = 0 and not exists (
    select 1 from public.group_bets where player_id = p_player.id and not settled
  );

  update public.player_private set pending = null where player_id = p_player.id;

  update public.players
  set
    balance = greatest(0, v_new_balance),
    solo_view = null,
    solo_version = solo_version + 1,
    total_wagered = total_wagered + p_wager,
    total_won = total_won + v_payout,
    peak_balance = greatest(peak_balance, v_new_balance),
    total_ev = total_ev + v_ev,
    rounds_played = rounds_played + 1,
    is_bankrupt = v_broke,
    bankrupt_count = bankrupt_count + v_broke::int,
    last_seen_at = now()
  where id = p_player.id
  returning * into v_player;

  insert into public.game_rounds(
    session_id, player_id, player_nickname, game_type, mode,
    wager, payout, net_profit, theoretical_ev, house_edge, outcome_summary, created_at
  ) values (
    v_player.session_id, v_player.id, v_player.nickname, 'crash', 'solo',
    p_wager, v_payout, v_payout - p_wager, v_ev, 0.03, v_summary, clock_timestamp()
  )
  returning * into v_round;

  v_now_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  return jsonb_build_object(
    'serverNowMs', v_now_ms,
    'player', to_jsonb(v_player),
    'round', to_jsonb(v_round),
    'result', jsonb_build_object(
      'gameType', 'crash',
      'wager', p_wager,
      'payout', v_payout,
      'houseEdge', 0.03,
      'outcomeSummary', v_summary
    )
  );
end;
$$;
revoke execute on function public._settle_solo_crash(public.players, integer, integer, numeric, numeric) from public, anon, authenticated;

-- 개인전 크래시 시작 (단일 RPC, 1왕복)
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
  v_u double precision;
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

  v_u := random();
  if v_u < 0.03 then
    v_point := 1.00;
  else
    v_point := least(500.00, greatest(1.00, trunc((0.97 / (1.0 - v_u))::numeric, 2)));
  end if;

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
grant execute on function public.solo_crash_start(uuid, uuid, bigint, integer, numeric) to anon, authenticated;

-- 개인전 크래시 캐시아웃 (단일 RPC + 최대 350ms 지연 보정 + 경합 복구)
create or replace function public.solo_crash_cashout(
  p_id uuid,
  p_key uuid,
  p_version bigint,
  p_claimed_at_ms bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players;
  v_pending jsonb;
  v_round public.game_rounds;
  v_wager integer;
  v_started_ms bigint;
  v_auto numeric;
  v_point numeric;
  v_now_ms bigint;
  v_deadline_ms bigint;
  v_auto_ms bigint;
  v_effective_ms bigint;
  v_cashout numeric;
begin
  select * into strict v_player from public.players where id = p_id for update;
  perform public._check_player(p_id, p_key);

  select pending into v_pending from public.player_private where player_id = p_id;
  v_now_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;

  -- 직전 백그라운드 tick에 의해 이미 정산된 경우 에러 대신 최신 정산 결과를 그대로 반환
  if v_pending is null or v_pending->'view'->>'game' <> 'crash' then
    if v_player.solo_view is null and v_player.solo_version = p_version + 1 then
      select * into v_round
      from public.game_rounds
      where player_id = p_id and mode = 'solo' and game_type = 'crash'
      order by created_at desc
      limit 1;
      if found then
        return jsonb_build_object(
          'serverNowMs', v_now_ms,
          'player', to_jsonb(v_player),
          'round', to_jsonb(v_round),
          'result', jsonb_build_object(
            'gameType', 'crash',
            'wager', v_round.wager,
            'payout', v_round.payout,
            'houseEdge', v_round.house_edge,
            'outcomeSummary', v_round.outcome_summary
          )
        );
      end if;
    end if;
    raise exception 'STALE_ROUND';
  end if;

  if p_version is distinct from v_player.solo_version then
    raise exception 'STALE_ROUND';
  end if;

  v_wager := (v_pending->'view'->>'wager')::integer;
  v_started_ms := (v_pending->'view'->>'started')::bigint;
  v_auto := nullif(v_pending->'view'->>'auto', '')::numeric;
  v_point := (v_pending->>'point')::numeric;
  v_deadline_ms := v_started_ms + round((ln(v_point::double precision) / 0.068) * 1000.0)::bigint;
  v_auto_ms := case
    when v_auto is not null then v_started_ms + round((ln(v_auto::double precision) / 0.068) * 1000.0)::bigint
    else null
  end;

  -- 최대 350ms 네트워크 지연 보정 윈도우 (미래 시각 불가, 시작 시각 이전 불가)
  v_effective_ms := greatest(
    v_started_ms,
    least(v_now_ms, greatest(v_now_ms - 350, coalesce(p_claimed_at_ms, v_now_ms)))
  );

  if v_auto is not null and v_auto <= v_point and (v_effective_ms >= v_auto_ms or v_now_ms >= v_deadline_ms) then
    v_cashout := v_auto;
  elsif v_effective_ms < v_deadline_ms and v_point > 1.00 then
    v_cashout := least(
      v_point,
      greatest(1.01, round(exp(0.068 * greatest(0.0, (v_effective_ms - v_started_ms) / 1000.0))::numeric, 2))
    );
  else
    v_cashout := null;
  end if;

  return public._settle_solo_crash(v_player, v_wager, 0, v_point, v_cashout);
end;
$$;
grant execute on function public.solo_crash_cashout(uuid, uuid, bigint, bigint) to anon, authenticated;

-- 개인전 크래시 상태 확인/자동 정산 (락 없는 빠른 사전 체크)
create or replace function public.solo_crash_tick(
  p_id uuid,
  p_key uuid,
  p_version bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players;
  v_pending jsonb;
  v_wager integer;
  v_started_ms bigint;
  v_auto numeric;
  v_point numeric;
  v_now_ms bigint;
  v_deadline_ms bigint;
  v_auto_ms bigint;
  v_auto_hit boolean;
  v_crashed boolean;
begin
  perform public._check_player(p_id, p_key);
  v_now_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;

  -- 비행 중에는 행 잠금 없이 빠르게 확인해 cashout 요청과 경합하지 않음
  select * into v_player from public.players where id = p_id;
  select pending into v_pending from public.player_private where player_id = p_id;

  if v_player.id is null or v_pending is null or v_pending->'view'->>'game' <> 'crash'
     or p_version is distinct from v_player.solo_version then
    return jsonb_build_object(
      'serverNowMs', v_now_ms,
      'alreadySettled', true,
      'player', case when v_player.id is not null then to_jsonb(v_player) else null end,
      'round', null,
      'result', null
    );
  end if;

  v_started_ms := (v_pending->'view'->>'started')::bigint;
  v_auto := nullif(v_pending->'view'->>'auto', '')::numeric;
  v_point := (v_pending->>'point')::numeric;
  v_deadline_ms := v_started_ms + round((ln(v_point::double precision) / 0.068) * 1000.0)::bigint;
  v_auto_ms := case
    when v_auto is not null then v_started_ms + round((ln(v_auto::double precision) / 0.068) * 1000.0)::bigint
    else null
  end;

  v_auto_hit := v_auto is not null and v_auto <= v_point and v_now_ms >= v_auto_ms;
  -- 수동 캐시아웃 지연 보정 윈도우(350ms)가 완전히 지난 뒤에만 크래시 패배 확정
  v_crashed := v_now_ms >= v_deadline_ms + 350;

  if not v_auto_hit and not v_crashed then
    return jsonb_build_object(
      'serverNowMs', v_now_ms,
      'alreadySettled', false,
      'player', null,
      'round', null,
      'result', null
    );
  end if;

  -- 정산 시점에만 행 잠금 후 재검증
  select * into strict v_player from public.players where id = p_id for update;
  select pending into v_pending from public.player_private where player_id = p_id;
  v_now_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;

  if v_pending is null or v_pending->'view'->>'game' <> 'crash'
     or p_version is distinct from v_player.solo_version then
    return jsonb_build_object(
      'serverNowMs', v_now_ms,
      'alreadySettled', true,
      'player', to_jsonb(v_player),
      'round', null,
      'result', null
    );
  end if;

  v_wager := (v_pending->'view'->>'wager')::integer;
  v_started_ms := (v_pending->'view'->>'started')::bigint;
  v_auto := nullif(v_pending->'view'->>'auto', '')::numeric;
  v_point := (v_pending->>'point')::numeric;
  v_deadline_ms := v_started_ms + round((ln(v_point::double precision) / 0.068) * 1000.0)::bigint;
  v_auto_ms := case
    when v_auto is not null then v_started_ms + round((ln(v_auto::double precision) / 0.068) * 1000.0)::bigint
    else null
  end;

  if v_auto is not null and v_auto <= v_point and v_now_ms >= v_auto_ms then
    return public._settle_solo_crash(v_player, v_wager, 0, v_point, v_auto);
  end if;

  if v_now_ms < v_deadline_ms + 350 then
    return jsonb_build_object(
      'serverNowMs', v_now_ms,
      'alreadySettled', false,
      'player', null,
      'round', null,
      'result', null
    );
  end if;

  return public._settle_solo_crash(v_player, v_wager, 0, v_point, null);
end;
$$;
grant execute on function public.solo_crash_tick(uuid, uuid, bigint) to anon, authenticated;


create or replace function public.place_group_bet(
  p_group_round_id uuid,
  p_player_id uuid,
  p_key uuid,
  p_wager integer,
  p_bet_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gr public.group_rounds%rowtype;
  v_player public.players%rowtype;
  v_bet public.group_bets%rowtype;
begin
  perform _check_player(p_player_id,p_key);
  if p_wager <= 0 then
    raise exception 'INVALID_AMOUNT';
  end if;

  select * into v_gr from public.group_rounds where id = p_group_round_id for update;
  if not found or v_gr.status <> 'betting' then
    raise exception 'BETTING_CLOSED';
  end if;

  select * into v_player from public.players where id = p_player_id for update;
  if not found then
    raise exception 'PLAYER_NOT_FOUND';
  end if;
  if v_player.is_bankrupt or v_player.balance < p_wager then
    raise exception 'INSUFFICIENT_CHIPS';
  end if;

  if v_player.session_id<>v_gr.session_id or
    p_wager+(select coalesce(sum(wager),0) from group_bets where group_round_id=v_gr.id and player_id=p_player_id)
      >(select table_limit from casino_config where id=1)
    or (v_gr.game_type='crash' and exists(select from group_bets where group_round_id=v_gr.id and player_id=p_player_id))
  then raise exception 'INVALID_BET'; end if;
  update public.players
  set balance = balance - p_wager, last_seen_at = now()
  where id = p_player_id
  returning * into v_player;

  insert into public.group_bets (
    group_round_id, player_id, player_nickname, bet_payload, wager
  ) values (
    p_group_round_id, v_player.id, v_player.nickname, coalesce(p_bet_payload, '{}'::jsonb), p_wager
  )
  returning * into v_bet;

  return jsonb_build_object(
    'serverNowMs', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    'player', to_jsonb(v_player),
    'bet', to_jsonb(v_bet)
  );
end;
$$;

create or replace function public.cashout_group_crash(
  p_group_round_id uuid,
  p_player_id uuid,
  p_key uuid,
  p_claimed_at_ms bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gr public.group_rounds%rowtype;
  v_bet public.group_bets%rowtype;
  v_point numeric;
  v_deadline timestamptz;
  v_started_ms bigint;
  v_deadline_ms bigint;
  v_now_ms bigint;
  v_effective_ms bigint;
  v_mult numeric;
begin
  perform public._check_player(p_player_id, p_key);
  -- FOR SHARE로 동시 캐시아웃 참가자 간 블로킹을 없애고 정산(FOR UPDATE)과만 안전하게 직렬화
  select * into v_gr from public.group_rounds where id = p_group_round_id for share;
  v_now_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;

  if not found or v_gr.game_type <> 'crash' or v_gr.status <> 'revealing' then
    return jsonb_build_object('serverNowMs', v_now_ms, 'bet', null);
  end if;

  v_started_ms := (v_gr.config->>'startedAtMs')::bigint;
  if v_started_ms is null or v_now_ms < v_started_ms then
    -- 1.5초 발사 카운트다운 중에는 캐시아웃 불가
    return jsonb_build_object('serverNowMs', v_now_ms, 'bet', null);
  end if;

  select point, deadline into v_point, v_deadline
  from public.crash_private
  where round_id = v_gr.id;

  if not found or v_point <= 1.00 then
    return jsonb_build_object('serverNowMs', v_now_ms, 'bet', null);
  end if;

  v_deadline_ms := floor(extract(epoch from v_deadline) * 1000)::bigint;
  v_effective_ms := greatest(
    v_started_ms,
    least(v_now_ms, greatest(v_now_ms - 350, coalesce(p_claimed_at_ms, v_now_ms)))
  );

  if v_effective_ms >= v_deadline_ms then
    return jsonb_build_object('serverNowMs', v_now_ms, 'bet', null);
  end if;

  v_mult := least(
    v_point,
    greatest(1.01, round(exp(0.068 * greatest(0.0, (v_effective_ms - v_started_ms) / 1000.0))::numeric, 2))
  );

  update public.group_bets
  set cashout_multiplier = v_mult
  where group_round_id = p_group_round_id
    and player_id = p_player_id
    and cashout_multiplier is null
    and settled = false
  returning * into v_bet;

  if not found then
    return jsonb_build_object('serverNowMs', v_now_ms, 'bet', null);
  end if;

  return jsonb_build_object('serverNowMs', v_now_ms, 'bet', to_jsonb(v_bet));
end;
$$;
grant execute on function public.cashout_group_crash(uuid, uuid, uuid, bigint) to anon, authenticated;

-- ============================================================================
-- 호스트 전용 보안 RPC (서버측 PIN 검증)
-- ============================================================================
create or replace function public.host_verify_pin(p_pin text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text;
begin
  select host_pin_hash into v_hash from public.casino_secrets where id = 1;
  return v_hash is not null and encode(extensions.digest(coalesce(p_pin, ''), 'sha256'), 'hex') = v_hash;
end;
$$;

create or replace function public.host_grant_chips(
  p_pin text,
  p_player_id uuid,
  p_amount integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players%rowtype;
begin
  perform public._assert_host_pin(p_pin);
  if p_amount <= 0 then
    raise exception 'INVALID_AMOUNT';
  end if;

  update public.players
  set
    balance = balance + p_amount,
    total_granted = total_granted + p_amount,
    peak_balance = greatest(peak_balance, balance + p_amount),
    is_bankrupt = false,
    last_seen_at = now()
  where id = p_player_id
  returning * into v_player;

  if not found then
    raise exception 'PLAYER_NOT_FOUND';
  end if;

  return to_jsonb(v_player);
end;
$$;

create or replace function public.host_update_config(
  p_pin text,
  p_roulette_variant text default null,
  p_table_limit integer default null,
  p_initial_chips integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.casino_config%rowtype;
begin
  perform public._assert_host_pin(p_pin);

  update public.casino_config
  set
    roulette_variant = coalesce(p_roulette_variant, roulette_variant),
    table_limit = coalesce(p_table_limit, table_limit),
    initial_chips = coalesce(p_initial_chips, initial_chips),
    updated_at = now()
  where id = 1
  returning * into v_cfg;

  return to_jsonb(v_cfg);
end;
$$;

create or replace function public.host_reset_session(p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.casino_config%rowtype;
begin
  perform public._assert_host_pin(p_pin);

  update public.casino_config
  set session_id = gen_random_uuid(), updated_at = now()
  where id = 1
  returning * into v_cfg;

  return to_jsonb(v_cfg);
end;
$$;

create or replace function public.host_open_group_round(
  p_pin text,
  p_game_type text,
  p_config jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.casino_config%rowtype;
  v_gr public.group_rounds%rowtype;
begin
  perform public._assert_host_pin(p_pin);
  select * into v_cfg from public.casino_config where id = 1 for update;
  if exists(select from group_rounds where session_id=v_cfg.session_id and status<>'settled')
    then raise exception 'ROUND_IN_PROGRESS'; end if;

  insert into public.group_rounds (session_id, game_type, status, config)
  values (v_cfg.session_id, p_game_type, 'betting', coalesce(p_config, '{}'::jsonb))
  returning * into v_gr;

  return to_jsonb(v_gr);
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
  v_u double precision;
  v_point numeric;
  v_start_ts timestamptz;
begin
  perform public._assert_host_pin(p_pin);

  select * into strict v_gr from public.group_rounds where id = p_round_id for update;
  if v_gr.status not in ('betting', 'locked') or p_next_status not in ('locked', 'revealing')
    then raise exception 'INVALID_TRANSITION'; end if;
  if v_gr.game_type = 'crash' and p_next_status = 'revealing' then
    v_u := random();
    if v_u < 0.03 then
      v_point := 1.00;
    else
      v_point := least(500.00, greatest(1.00, trunc((0.97 / (1.0 - v_u))::numeric, 2)));
    end if;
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

create or replace function public._settle_group(
  p_round_id uuid,
  p_result jsonb,
  p_settlements jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gr public.group_rounds%rowtype;
  v_item jsonb;
  v_bet_id uuid;
  v_player_id uuid;
  v_wager integer;
  v_payout integer;
  v_house_edge numeric;
  v_summary jsonb;
  v_player public.players%rowtype;
  v_new_balance integer;
  v_bankrupt boolean;
begin
  select * into v_gr from public.group_rounds where id = p_round_id for update;
  if not found then
    raise exception 'GROUP_ROUND_NOT_FOUND';
  end if;

  if v_gr.status <> 'settled' then
    if v_gr.status <> 'revealing' then raise exception 'INVALID_TRANSITION'; end if;
    for v_item in select * from jsonb_array_elements(coalesce(p_settlements, '[]'::jsonb))
    loop
      v_bet_id := (v_item->>'betId')::uuid;
      v_player_id := (v_item->>'playerId')::uuid;
      v_wager := (v_item->>'wager')::integer;
      v_payout := (v_item->>'payout')::integer;
      v_house_edge := (v_item->>'houseEdge')::numeric;
      v_summary := coalesce(v_item->'outcomeSummary', '{}'::jsonb);

      update public.group_bets
      set payout = v_payout, settled = true
      where id = v_bet_id and group_round_id=p_round_id and player_id=v_player_id
        and wager=v_wager and settled = false;
      if not found then raise exception 'INVALID_SETTLEMENT'; end if;

      if found then
        select * into v_player from public.players where id = v_player_id for update;
        if found then
          v_new_balance := v_player.balance + v_payout;
          v_bankrupt := v_new_balance<=0 and v_player.solo_view is null and not exists
            (select from group_bets where player_id=v_player_id and not settled);

          update public.players
          set
            balance = greatest(0, v_new_balance),
            total_wagered = total_wagered + v_wager,
            total_ev = total_ev - round(v_wager*v_house_edge,4),
            total_won = total_won + v_payout,
            rounds_played = rounds_played + 1,
            peak_balance = greatest(peak_balance, v_new_balance),
            is_bankrupt = v_bankrupt,
            bankrupt_count = case when v_bankrupt and not is_bankrupt then bankrupt_count + 1 else bankrupt_count end,
            last_seen_at = now()
          where id = v_player_id
          returning * into v_player;

          insert into public.game_rounds (
            session_id, player_id, player_nickname, game_type, mode, group_round_id,
            wager, payout, net_profit, theoretical_ev, house_edge, outcome_summary
          ) values (
            v_gr.session_id, v_player.id, v_player.nickname, v_gr.game_type, 'group', v_gr.id,
            v_wager, v_payout, v_payout - v_wager, -(v_wager * v_house_edge), v_house_edge, v_summary
          );
        end if;
      end if;
    end loop;

    if exists(select from group_bets where group_round_id=p_round_id and not settled)
      then raise exception 'INCOMPLETE_SETTLEMENT'; end if;
    update public.group_rounds
    set status = 'settled', result = p_result, settled_at = now()
    where id = p_round_id
    returning * into v_gr;
  end if;

  return to_jsonb(v_gr);
end;
$$;

revoke execute on function public._settle_group from public,anon,authenticated;

create or replace function public.host_settle_group_round(
  p_pin text,p_round_id uuid,p_result jsonb,p_settlements jsonb
) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  perform _assert_host_pin(p_pin);
  if exists(select from group_rounds where id=p_round_id and game_type='crash')
    then raise exception 'USE_CRASH_SETTLEMENT'; end if;
  return _settle_group(p_round_id,p_result,p_settlements);
end $$;

create or replace function public.settle_due_crash(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  m numeric;
  items jsonb;
  v_now_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  -- 락 없는 빠른 사전 체크: 유예 윈도우(350ms) 경과 전에는 group_rounds 락을 전혀 잡지 않음
  select point into m
  from public.crash_private
  where round_id = p_id
    and clock_timestamp() >= deadline + interval '350 milliseconds';
  if not found then
    return jsonb_build_object('settled', false, 'serverNowMs', v_now_ms);
  end if;

  -- SKIP LOCKED로 다수 기기 동시 호출 시 1개만 정산하고 나머지는 대기 없이 반환
  perform 1
  from public.group_rounds
  where id = p_id and status = 'revealing' and game_type = 'crash'
  for update skip locked;
  if not found then
    return jsonb_build_object('settled', false, 'serverNowMs', v_now_ms);
  end if;

  select jsonb_agg(jsonb_build_object(
    'betId', id,
    'playerId', player_id,
    'wager', wager,
    'payout', case when cashout_multiplier between 1.01 and m then floor(wager * cashout_multiplier) else 0 end,
    'houseEdge', 0.03,
    'outcomeSummary', jsonb_build_object('crashPoint', m, 'cashoutMultiplier', cashout_multiplier)
  ))
    into items
  from public.group_bets
  where group_round_id = p_id and not settled;

  perform public._settle_group(p_id, jsonb_build_object('crashPoint', m), items);
  return jsonb_build_object(
    'settled', true,
    'serverNowMs', floor(extract(epoch from clock_timestamp()) * 1000)::bigint
  );
end;
$$;
grant execute on function public.settle_due_crash(uuid) to anon, authenticated;

create or replace function public.host_cancel_group_round(
  p_pin text,
  p_round_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bet record;
begin
  perform public._assert_host_pin(p_pin);

  perform 1 from group_rounds where id=p_round_id and status<>'settled' for update;
  if not found then raise exception 'INVALID_TRANSITION'; end if;
  -- 미정산 베팅 원금 환불
  for v_bet in
    select * from public.group_bets where group_round_id = p_round_id and settled = false
  loop
    update public.players
    set balance = balance + v_bet.wager, is_bankrupt = false
    where id = v_bet.player_id;
  end loop;

  delete from public.group_rounds where id = p_round_id;
end;
$$;

-- ============================================================================
-- Realtime Publication 등록
-- ============================================================================
do $$
begin
  alter publication supabase_realtime add table public.casino_config;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.players;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.group_rounds;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.group_bets;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.game_rounds;
exception when duplicate_object then null;
end $$;

commit;
