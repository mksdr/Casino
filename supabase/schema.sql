-- ============================================================================
-- GRAND FELT — 카지노 수학 체험 시뮬레이터 Supabase 스키마 & 보안 RPC
-- 내부 체험용(최대 ~10기기, 비로그인) 하이브리드 보안 아키텍처
-- 기본 호스트 PIN: '2026' (아래 casino_secrets의 pin_hash를 변경해 커스터마이징 가능)
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. 비공개 호스트 PIN 저장 테이블 (클라이언트 anon 조회 원천 차단)
create table if not exists public.casino_secrets (
  id integer primary key default 1 check (id = 1),
  host_pin_hash text not null,
  updated_at timestamptz not null default now()
);

insert into public.casino_secrets (id, host_pin_hash)
values (1, encode(digest('2026', 'sha256'), 'hex'))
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

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
alter table public.casino_secrets enable row level security;
alter table public.casino_config enable row level security;
alter table public.players enable row level security;
alter table public.group_rounds enable row level security;
alter table public.group_bets enable row level security;
alter table public.game_rounds enable row level security;

-- casino_secrets: anon 직접 접근 전면 금지 (정책 없음)

-- casino_config: 누구나 읽기 가능, 쓰기는 호스트 RPC만 허용
drop policy if exists "config_select_all" on public.casino_config;
create policy "config_select_all" on public.casino_config for select using (true);

-- players: 누구나 조회/생성 가능, 잔고 갱신은 전용 RPC/업데이트 허용
drop policy if exists "players_select_all" on public.players;
create policy "players_select_all" on public.players for select using (true);
drop policy if exists "players_insert_all" on public.players;
create policy "players_insert_all" on public.players for insert with check (true);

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
  if v_hash is null or encode(digest(coalesce(p_pin, ''), 'sha256'), 'hex') <> v_hash then
    raise exception 'INVALID_HOST_PIN';
  end if;
end;
$$;

-- ============================================================================
-- 공개 플레이어 RPC (원자적 잔고 차감·정산 및 파산 처리)
-- ============================================================================
create or replace function public.record_solo_round(
  p_player_id uuid,
  p_game_type text,
  p_wager integer,
  p_payout integer,
  p_house_edge numeric,
  p_outcome_summary jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players%rowtype;
  v_round public.game_rounds%rowtype;
  v_new_balance integer;
  v_net integer;
  v_ev numeric;
  v_bankrupt boolean;
begin
  if p_wager <= 0 or p_payout < 0 then
    raise exception 'INVALID_AMOUNT';
  end if;

  select * into v_player from public.players where id = p_player_id for update;
  if not found then
    raise exception 'PLAYER_NOT_FOUND';
  end if;
  if v_player.is_bankrupt or v_player.balance < p_wager then
    raise exception 'INSUFFICIENT_CHIPS';
  end if;

  v_net := p_payout - p_wager;
  v_new_balance := v_player.balance + v_net;
  v_bankrupt := (v_new_balance <= 0);
  v_ev := -(p_wager * p_house_edge);

  update public.players
  set
    balance = greatest(0, v_new_balance),
    total_wagered = total_wagered + p_wager,
    total_won = total_won + p_payout,
    rounds_played = rounds_played + 1,
    peak_balance = greatest(peak_balance, v_new_balance),
    is_bankrupt = v_bankrupt,
    bankrupt_count = case when v_bankrupt and not is_bankrupt then bankrupt_count + 1 else bankrupt_count end,
    last_seen_at = now()
  where id = p_player_id
  returning * into v_player;

  insert into public.game_rounds (
    session_id, player_id, player_nickname, game_type, mode,
    wager, payout, net_profit, theoretical_ev, house_edge, outcome_summary
  ) values (
    v_player.session_id, v_player.id, v_player.nickname, p_game_type, 'solo',
    p_wager, p_payout, v_net, v_ev, p_house_edge, coalesce(p_outcome_summary, '{}'::jsonb)
  )
  returning * into v_round;

  return jsonb_build_object('player', to_jsonb(v_player), 'round', to_jsonb(v_round));
end;
$$;

create or replace function public.place_group_bet(
  p_group_round_id uuid,
  p_player_id uuid,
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

  return jsonb_build_object('player', to_jsonb(v_player), 'bet', to_jsonb(v_bet));
end;
$$;

create or replace function public.cashout_group_crash(
  p_group_round_id uuid,
  p_player_id uuid,
  p_multiplier numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gr public.group_rounds%rowtype;
  v_bet public.group_bets%rowtype;
begin
  select * into v_gr from public.group_rounds where id = p_group_round_id;
  if not found or v_gr.game_type <> 'crash' or v_gr.status <> 'revealing' then
    return null;
  end if;

  update public.group_bets
  set cashout_multiplier = p_multiplier
  where group_round_id = p_group_round_id
    and player_id = p_player_id
    and cashout_multiplier is null
    and settled = false
  returning * into v_bet;

  if not found then
    return null;
  end if;
  return to_jsonb(v_bet);
end;
$$;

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
  return v_hash is not null and encode(digest(coalesce(p_pin, ''), 'sha256'), 'hex') = v_hash;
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
  select * into v_cfg from public.casino_config where id = 1;

  -- 기존 미정산 라운드가 있다면 강제 정리
  update public.group_rounds
  set status = 'settled', settled_at = now()
  where session_id = v_cfg.session_id and status <> 'settled';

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
begin
  perform public._assert_host_pin(p_pin);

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

create or replace function public.host_settle_group_round(
  p_pin text,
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
  perform public._assert_host_pin(p_pin);

  select * into v_gr from public.group_rounds where id = p_round_id for update;
  if not found then
    raise exception 'GROUP_ROUND_NOT_FOUND';
  end if;

  if v_gr.status <> 'settled' then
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
      where id = v_bet_id and settled = false;

      if found then
        select * into v_player from public.players where id = v_player_id for update;
        if found then
          v_new_balance := v_player.balance + v_payout;
          v_bankrupt := (v_new_balance <= 0);

          update public.players
          set
            balance = greatest(0, v_new_balance),
            total_wagered = total_wagered + v_wager,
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

    update public.group_rounds
    set status = 'settled', result = p_result, settled_at = now()
    where id = p_round_id
    returning * into v_gr;
  end if;

  return to_jsonb(v_gr);
end;
$$;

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
