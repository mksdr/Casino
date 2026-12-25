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
pnpm check
pnpm typecheck
pnpm test
pnpm build
```

`pnpm test:coverage`로 프런트엔드(`src/`)와 공유 게임 엔진(`supabase/functions/_shared/engine/`)의 커버리지를 확인할 수 있습니다. 터미널에 요약을 출력하고 `coverage/lcov.info`에 리포트를 저장합니다.

---

## Supabase 온라인 연동 (최대 ~10개 기기)

1. [Supabase](https://supabase.com)에서 무료 프로젝트를 생성합니다. 한국 현장 이용 시 네트워크 지연을 최소화하기 위해 **서울(`ap-northeast-2`)** 리전을 권장합니다.
2. 새 프로젝트에는 Supabase CLI 3.7.0으로 저장소의 [마이그레이션](./supabase/migrations)을 적용합니다. 이미 운영 중인 프로젝트는 [자동 배포 및 CI/CD](#자동-배포-및-cicd-github-시크릿-0개)를 먼저 확인합니다.

   ```powershell
   supabase link --project-ref YOUR_PROJECT_REF
   supabase db push --remote
   ```

   - 기본 호스트 PIN은 `2026`입니다. 변경하려면 SQL Editor에서 아래 쿼리를 실행하세요:
     ```sql
     update public.casino_secrets
     set host_pin_hash = encode(extensions.digest('원하는4자리PIN', 'sha256'), 'hex')
     where id = 1;
     ```
3. 프로젝트 루트에서 Supabase CLI로 개인전 서버 함수를 배포합니다. 함수가 공유하는 게임 엔진 원본은 `supabase/functions/_shared/engine/`에 있으며(`src/engine/`에서 re-export), 아래 Supabase GitHub 연동을 켜 두면 `main` 푸시 시 자동으로 배포됩니다.

   ```powershell
   supabase functions deploy solo --remote=YOUR_PROJECT_REF
   ```

   함수는 서버 환경의 `SUPABASE_URL`과 `SUPABASE_SERVICE_ROLE_KEY`를 사용합니다. 서비스 역할 키는 브라우저나 Vite 환경 변수에 넣지 마세요.
4. 프로젝트 루트에 `.env` 파일을 생성하고 Supabase Project URL과 `anon` public key를 입력합니다 (`.env.example` 참고):
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
   ```
5. 앱을 다시 시작하면 우측 상단 배지가 `ONLINE` / `Supabase 실시간`으로 자동 전환됩니다.

### DB 타입 갱신

로컬 Supabase DB에 마이그레이션을 적용한 뒤 타입을 다시 생성합니다.

```sh
supabase gen types typescript --schema public > src/adapters/database.types.ts
pnpm exec biome format --write src/adapters/database.types.ts
```

### 기존 설치 업데이트 및 검증

- 진행 중인 단체전에 영향을 주는 스키마 변경은 정산이나 환불이 끝난 후 배포합니다. 개인 키 도입 이전에 입장한 참가자는 새 참가자로 입장해야 합니다. 기존 기록은 남습니다. 공개 행사 전에는 기본 PIN을 변경하세요.
- 온라인 모드는 참가자별 무작위 키를 해당 브라우저에 저장합니다. 브라우저 데이터를 삭제하면 기존 참가자에 대한 조작 권한이 사라집니다. 로컬 모드는 동일 브라우저 시연용이며 저장소를 직접 수정할 수 있습니다.
- 블랙잭, 비디오 포커, 크래시는 시작 시 칩을 차감합니다. 같은 브라우저에서 다시 열면 진행 중인 판이 복구됩니다. 개인전 크래시는 Edge Function을 거치지 않고 Postgres 단일 RPC로 직접 처리되며(클라이언트-서버 시계 오프셋 동기화 및 최대 350ms 지연 보정 적용), 단체 크래시는 1.5초 동기화 카운트다운 후 전 기기가 `1.00x`에서 동시에 출발합니다. 단체 크래시는 접속 중인 화면에서 종료 여부를 확인하고, 모두 닫혔다면 다음 접속 시 원래 종료 시각을 기준으로 정산합니다. 다른 단체전의 조회가 실패하면 호스트가 **정산 재시도**로 공개된 결과를 그대로 사용할 수 있습니다.
- 누적 통계는 전체 회차를 기준으로 하며 그래프는 최근 300판의 구간을 표시합니다. 이전 로컬 버전에서 이미 삭제된 기록의 기대 손실은 복원할 수 없습니다.
- Vitest는 `pnpm test`로 실행합니다. SQL 회귀 검증은 별도 테스트 DB에 마이그레이션을 적용하고 [regression.sql](./supabase/regression.sql)을 소유자 권한으로 실행합니다. 테스트 트랜잭션은 마지막에 롤백됩니다.

---

## 자동 배포 및 CI/CD (GitHub 시크릿 0개)

SPA 라우팅(`/display`, `/host`) 설정 파일(`vercel.json`, `public/_redirects`)이 이미 포함되어 있습니다. 부스·수업 현장에서는 대형 모니터에 `/display`, 운영자 기기에 `/host`, 참가자들에게는 `/` 주소의 QR 코드를 공유할 수 있습니다.

본 저장소는 GitHub Environment에 시크릿을 하나씩 등록하는 대신, **Vercel · Supabase 공식 네이티브 GitHub 연동**과 **시크릿 없는 GitHub Actions CI**를 조합해 사용합니다.

### 1. GitHub Actions (순수 CI 검증 · 시크릿 0개)

[`CI` 워크플로](./.github/workflows/ci-cd.yml)는 `main` 대상 PR과 `main` 푸시에서 자동으로 실행되며 별도 시크릿이나 GitHub Environment 설정이 필요하지 않습니다.

- **App checks**: `pnpm exec biome ci`, `pnpm typecheck`, `pnpm test:coverage`, `pnpm build`, 그리고 `supabase/functions/` 내부 import 경계 검사
- **Database checks**: 러너의 임시 Supabase DB에서 [마이그레이션](./supabase/migrations) 적용 후 [regression.sql](./supabase/regression.sql) 회귀 테스트 실행
- **Codecov upload**: `main` 푸시와 같은 저장소에서 열린 `main` 대상 PR의 Vitest 커버리지를 GitHub OIDC로 업로드합니다. 포크 PR은 `App checks`에서 커버리지까지 계산합니다.

`main`의 필수 상태 검사는 `App checks`와 `Database checks`입니다. Codecov의 전체 및 변경 줄 커버리지는 [리포트용](./codecov.yml)입니다.

Codecov 리포트를 받으려면 [Codecov GitHub App](https://github.com/apps/codecov)을 `mksdr/Casino`에 연결합니다. 설치가 끝나면 [Codecov 대시보드](https://app.codecov.io/gh/mksdr/Casino)에서 업로드를 확인할 수 있습니다.

### 2. Vercel 자동 배포 (프론트엔드)

1. Vercel 대시보드에서 이 GitHub 저장소를 연결합니다. `main` 푸시 시 Production 배포, PR마다 Preview 배포가 자동으로 생성됩니다.
2. 환경 변수는 아래 두 방식 중 하나를 사용합니다(둘 다 호환됩니다):
   - **자동 동기화(권장)**: Vercel **Settings → Integrations → Supabase**에서 기존 Supabase 프로젝트를 연결하면 `NEXT_PUBLIC_SUPABASE_URL`과 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`(또는 `NEXT_PUBLIC_SUPABASE_ANON_KEY`)가 자동 동기화되며, [`vite.config.ts`](./vite.config.ts)가 빌드 시점에 안전하게 공개 키만 매핑합니다(`sb_secret_` / `service_role` 키는 차단).
   - **직접 등록**: Vercel Production 환경에 `VITE_SUPABASE_URL`과 `VITE_SUPABASE_ANON_KEY`를 직접 입력합니다.
3. Preview 환경에는 Supabase 변수를 비워 두면 PR 미리보기가 운영 DB를 건드리지 않고 안전하게 로컬 멀티탭 모드로 동작합니다.

*(Netlify를 사용하는 경우에도 GitHub 저장소를 연결하고 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 환경 변수로 등록하면 됩니다.)*

### 3. Supabase 자동 배포 (DB 마이그레이션 & Edge Function · Free 플랜 지원)

Supabase의 공식 GitHub Integration(`Deploy to production`)은 Free 플랜에서도 동작합니다(PR별 Preview DB Branching만 Pro 플랜 전용).

1. Supabase 대시보드에서 **Project Settings → Integrations → GitHub Integration**으로 이동해 GitHub 계정을 연동하고 이 저장소를 선택합니다.
2. 아래 옵션을 설정하고 저장합니다:
   - **Working directory**: `.`
   - **Production branch**: `main`
   - **Deploy to production**: **ON**
3. 이후 `main`에 푸시하거나 PR을 머지하면 Supabase가 자동으로 [supabase/migrations](./supabase/migrations)의 새 마이그레이션을 적용하고 [supabase/config.toml](./supabase/config.toml)에 선언된 `solo` Edge Function을 배포합니다.

### 운영 배포 시 주의사항

- Vercel과 Supabase는 `main` 푸시 시 각 플랫폼에서 독립적으로 배포됩니다. 기존 프론트엔드와 호환되지 않는 파괴적 DB 변경(컬럼·RPC 시그니처 삭제 등)을 할 때는 **하위 호환되는 DB 마이그레이션 PR을 먼저 머지**한 뒤 프론트엔드 변경 PR을 머지하세요.
- 새 스키마 변경은 기존 기준선(`20261221000000_casino_baseline.sql`)을 수정하지 말고 `supabase/migrations/<timestamp>_<name>.sql`로 새 마이그레이션 파일을 추가하세요.
- 기존 운영 DB를 처음 연동할 때는 원격 `supabase_migrations.schema_migrations` 이력이 저장소의 기준선 버전(`20261221000000`)과 일치하는지 확인해야 합니다.
