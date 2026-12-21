create or replace function public.join_player(p_name text, p_key uuid)
returns public.players
language plpgsql
security definer
set search_path = public
as $$
declare
  v_config public.casino_config%rowtype;
  v_nickname text := trim(p_name);
  v_player public.players%rowtype;
begin
  -- Serialize joins and session resets so concurrent joins cannot both claim a name.
  select * into strict v_config from public.casino_config where id = 1 for update;

  if exists (
    select from public.players
    where session_id = v_config.session_id and nickname = v_nickname
  ) then
    raise exception 'DUPLICATE_NICKNAME';
  end if;

  insert into public.players (session_id, nickname, balance, total_granted, peak_balance)
  values (v_config.session_id, v_nickname, v_config.initial_chips, v_config.initial_chips, v_config.initial_chips)
  returning * into v_player;

  insert into public.player_private (player_id, key_hash)
  values (v_player.id, extensions.digest(p_key::text, 'sha256'));

  return v_player;
end;
$$;
