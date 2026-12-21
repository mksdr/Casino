import { advance } from '../../../src/engine/solo.ts';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const FRESH_START_KINDS = new Set([
  'roulette',
  'baccarat',
  'sicbo',
  'slots',
  'blackjack',
  'videopoker',
]);

function getRpcHeaders(): Record<string, string> {
  const secretKeysRaw = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (secretKeysRaw) {
    try {
      const defaultSecret = JSON.parse(secretKeysRaw)?.default;
      if (typeof defaultSecret === 'string' && defaultSecret.startsWith('sb_secret_')) {
        return { apikey: defaultSecret, 'Content-Type': 'application/json' };
      }
    } catch {
      // Fall back to legacy service_role key
    }
  }
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  return { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
}

async function rpc(name: string, body: Record<string, unknown>) {
  const response = await fetch(Deno.env.get('SUPABASE_URL') + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: getRpcHeaders(),
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('게임 상태를 확인해 주세요.');
  return response.status === 204 ? null : response.json();
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  try {
    const { playerId, key, version, action } = await request.json();
    const args = { p_id: playerId, p_key: key, p_version: version };

    // 1회성 게임 및 새 패 시작은 사전 read_solo 왕복을 생략하고 apply_solo 1회로 원자적 검증·반영
    if (action && typeof action.kind === 'string' && FRESH_START_KINDS.has(action.kind)) {
      const change = advance(action, null, Number.MAX_SAFE_INTEGER, Date.now());
      const applied = await rpc('apply_solo', {
        ...args,
        p_change: change,
        p_expect_idle: true,
      });
      return Response.json(
        {
          result: change.result,
          player: applied?.player ?? null,
          round: applied?.round ?? null,
          serverNowMs: applied?.serverNowMs ?? null,
        },
        { headers },
      );
    }

    const state = await rpc('read_solo', args);
    const change = advance(action, state.pending, state.limit, state.now);
    if (action.kind === 'tick' && !change.result) {
      return Response.json(
        { result: null, player: null, round: null, serverNowMs: state.now ?? null },
        { headers },
      );
    }
    const applied = await rpc('apply_solo', {
      ...args,
      p_change: change,
      p_expect_idle: false,
    });
    return Response.json(
      {
        result: change.result,
        player: applied?.player ?? null,
        round: applied?.round ?? null,
        serverNowMs: applied?.serverNowMs ?? state.now ?? null,
      },
      { headers },
    );
  } catch {
    return Response.json(
      { error: '게임 진행에 실패했습니다. 잔액과 진행 상태를 확인해 주세요.' },
      { status: 400, headers },
    );
  }
});
