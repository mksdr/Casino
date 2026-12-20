# GRAND FELT — 카지노 확률·수학 체험 시뮬레이터

> **비사행성·교육 목적 안내**: 본 프로젝트는 대한민국 법률을 위반하지 않는 100% 가상 칩 기반의 체험·교육용 모사 시뮬레이터입니다. 실제 현금 결제, 충전, 환전, 경품 교환 기능을 전혀 포함하지 않습니다.

동아리·축제 부스 및 수업/발표 현장에서 **최대 ~10개 기기**가 **회원가입·로그인 없이** 즐길 수 있는 7종 카지노 게임 + 수학적 원리 체험 플랫폼입니다.

---

## 주요 기능

- **3개 전용 화면(Routes)**
  - `/` **플레이어 앱**: 스마트폰·태블릿·PC 반응형 UI, 닉네임 즉시 입장, 부스 다음 손님용 **새 참가자 전환**, 7종 게임, 게임별 하우스 엣지 배지·접이식 수학 카드·상황별 1줄 수학 토스트
  - `/display` **대형 전광판**: 16:9 프로젝터/TV 최적화, 실시간 순수익 리더보드, **대수의 법칙(Law of Large Numbers)** 누적 수익 vs 이론 기댓값 실시간 그래프, 단체전 라이브 무대
  - `/host` **호스트 제어 패널 (4자리 PIN 보호)**: 단체전 4종 진행, 파산 참가자 칩 지급/부활, 룰렛 유럽식(0)/미국식(00) 전환, 테이블 최대 베팅 한도(마틴게일 실험용) 설정, 새 회차 세션 리셋
- **7종 카지노 게임 (모두 플레이어 vs 하우스)**
  - **개인 + 호스트 제어 단체전 (4종)**: 룰렛(유럽식/미국식), 바카라(표준 3번째 카드 + 로드맵), 크래시/그래프(실시간 캐시아웃), 다이사이(3주사위 확률분포)
  - **개인 전용 (3종)**: 블랙잭(6덱·3:2·더블다운·스플릿·버스트 확률), 클래식 3릴 슬롯머신(투명 가중치·RTP 95.28%·니어미스/LDW), 비디오 포커(9/6 Jacks or Better)
- **도박사의 파산 (Gambler's Ruin)**
  - 가상 칩이 `0`이 되면 즉시 게임 오버와 함께 개인 플레이 통계·이론 기대 손실 리포트를 표시하며, 호스트 패널에서만 칩 지급(부활)이 가능합니다.
- **이중 백엔드 어댑터 (자동 전환)**
  - `.env`에 Supabase 키가 없으면 자동으로 **로컬 멀티탭 모드**(`localStorage` + `BroadcastChannel`)로 동작해 한 PC에서 탭 3개(`/`, `/display`, `/host`)로 모든 기능을 즉시 시연할 수 있습니다.
  - `.env`에 Supabase 키를 입력하면 자동으로 **Supabase Realtime + 보안 RPC 모드**로 전환됩니다.

---

## 로컬 실행 방법

Node.js 22+ (`fnm` 사용 가능) 및 `pnpm`이 필요합니다.

```powershell
# fnm으로 Node 22 활성화 후
fnm use 22
pnpm install
pnpm dev
```

브라우저에서 아래 3개 주소를 각각 새 탭으로 열어 즉시 전체 흐름을 체험해 볼 수 있습니다:
- 플레이어: `http://localhost:5173/`
- 대형 전광판: `http://localhost:5173/display`
- 호스트 패널: `http://localhost:5173/host` *(기본 PIN: `2026`)*

### 테스트 및 프로덕션 빌드

```powershell
pnpm typecheck
pnpm test
pnpm build
```

---

## Supabase 온라인 연동 (최대 ~10개 기기)

1. [Supabase](https://supabase.com)에서 무료 프로젝트를 생성합니다.
2. **SQL Editor**에서 [`supabase/schema.sql`](./supabase/schema.sql) 전체 내용을 복사해 실행합니다.
   - 기본 호스트 PIN은 `2026`입니다. 변경하려면 SQL Editor에서 아래 쿼리를 실행하세요:
     ```sql
     update public.casino_secrets
     set host_pin_hash = encode(digest('원하는4자리PIN', 'sha256'), 'hex')
     where id = 1;
     ```
3. 프로젝트 루트에 `.env` 파일을 생성하고 Supabase Project URL과 `anon` public key를 입력합니다 (`.env.example` 참고):
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
   ```
4. 앱을 다시 시작하면 우측 상단 배지가 `ONLINE` / `Supabase 실시간`으로 자동 전환됩니다.

---

## 정적 웹 배포 (Vercel / Netlify)

SPA 라우팅(`/display`, `/host`) 설정 파일(`vercel.json`, `public/_redirects`)이 이미 포함되어 있습니다.

1. GitHub 저장소에 푸시한 뒤 Vercel 또는 Netlify에 연결합니다.
2. 환경 변수에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 등록하고 배포합니다.
3. 부스·수업 현장에서는 대형 모니터에 `/display`, 운영자 기기에 `/host`, 참가자들에게는 `/` 주소의 QR 코드를 공유해 운영할 수 있습니다.
