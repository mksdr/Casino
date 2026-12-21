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

1. [Supabase](https://supabase.com)에서 무료 프로젝트를 생성합니다. 한국 현장 이용 시 네트워크 지연을 최소화하기 위해 **서울(`ap-northeast-2`)** 리전을 권장합니다.
2. 새 프로젝트에는 Supabase CLI 3.7.0으로 저장소의 [마이그레이션](./supabase/migrations)을 적용합니다. 이미 데이터가 있는 프로젝트는 [CI/CD 전환 절차](#기존-운영-db를-cicd로-전환)를 먼저 따릅니다.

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
3. 프로젝트 루트에서 Supabase CLI로 개인전 서버 함수를 배포합니다. 함수가 공유하는 `src/engine/solo.ts`와 관련 게임 엔진이 바뀌면 다시 배포하세요.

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

### 기존 설치 업데이트 및 검증

- 진행 중인 단체전에 영향을 주는 스키마 변경은 정산이나 환불이 끝난 후 배포합니다. 개인 키 도입 이전에 입장한 참가자는 새 참가자로 입장해야 합니다. 기존 기록은 남습니다. 공개 행사 전에는 기본 PIN을 변경하세요.
- 온라인 모드는 참가자별 무작위 키를 해당 브라우저에 저장합니다. 브라우저 데이터를 삭제하면 기존 참가자에 대한 조작 권한이 사라집니다. 로컬 모드는 동일 브라우저 시연용이며 저장소를 직접 수정할 수 있습니다.
- 블랙잭, 비디오 포커, 크래시는 시작 시 칩을 차감합니다. 같은 브라우저에서 다시 열면 진행 중인 판이 복구됩니다. 개인전 크래시는 Edge Function을 거치지 않고 Postgres 단일 RPC로 직접 처리되며(클라이언트-서버 시계 오프셋 동기화 및 최대 350ms 지연 보정 적용), 단체 크래시는 1.5초 동기화 카운트다운 후 전 기기가 `1.00x`에서 동시에 출발합니다. 단체 크래시는 접속 중인 화면에서 종료 여부를 확인하고, 모두 닫혔다면 다음 접속 시 원래 종료 시각을 기준으로 정산합니다. 다른 단체전의 조회가 실패하면 호스트가 **정산 재시도**로 공개된 결과를 그대로 사용할 수 있습니다.
- 누적 통계는 전체 회차를 기준으로 하며 그래프는 최근 300판의 구간을 표시합니다. 이전 로컬 버전에서 이미 삭제된 기록의 기대 손실은 복원할 수 없습니다.
- Vitest는 `pnpm test`로 실행합니다. SQL 회귀 검증은 별도 테스트 DB에 마이그레이션을 적용하고 [regression.sql](./supabase/regression.sql)을 소유자 권한으로 실행합니다. 테스트 트랜잭션은 마지막에 롤백됩니다.

---

## 정적 웹 배포 (Vercel / Netlify)

SPA 라우팅(`/display`, `/host`) 설정 파일(`vercel.json`, `public/_redirects`)이 이미 포함되어 있습니다.

Vercel 운영 배포는 아래 GitHub Actions 워크플로를 사용합니다. Netlify를 사용하는 경우 GitHub 저장소를 연결하고 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 환경 변수로 등록합니다. 부스·수업 현장에서는 대형 모니터에 `/display`, 운영자 기기에 `/host`, 참가자들에게는 `/` 주소의 QR 코드를 공유할 수 있습니다.

## GitHub Actions CI/CD

[`CI/CD` 워크플로](./.github/workflows/ci-cd.yml)는 `main` 대상 PR과 `main` 푸시에서 `App checks`와 `Database checks`를 실행합니다. DB 검증은 러너의 임시 Supabase DB에서 마이그레이션과 SQL 회귀 테스트를 실행합니다. GitHub 브랜치 보호 기능을 사용할 수 있으면 두 검사를 `main`의 필수 검사로 설정합니다.

### 운영 설정

GitHub에 `production` 환경을 만들고 배포 브랜치를 `main`으로 제한합니다. 아래 값은 해당 환경에 등록합니다.

| 유형 | 이름 | 값 |
| --- | --- | --- |
| 변수 | `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | 기존 Vercel 운영 프로젝트의 팀 또는 계정 ID와 프로젝트 ID |
| 변수 | `SUPABASE_PROJECT_REF` | 기존 Supabase 운영 프로젝트 ref |
| 시크릿 | `VERCEL_TOKEN` | 운영 프로젝트에 배포할 수 있는 Vercel 토큰 |
| 시크릿 | `SUPABASE_ACCESS_TOKEN` | 운영 프로젝트에 Edge Function을 배포할 수 있는 토큰 |
| 시크릿 | `SUPABASE_DB_URL` | 운영 DB의 Session pooler 연결 문자열. 포트는 `5432`이며 URI에 `sslmode=require`를 포함합니다. 러너에서 접근 가능한 경우 Direct connection도 사용할 수 있습니다. |
| 시크릿 | `VERCEL_AUTOMATION_BYPASS_SECRET` | Vercel 배포 후보가 Deployment Protection으로 보호될 때 사용하는 Automation Bypass 값 |

Vercel의 Production 환경에 `VITE_SUPABASE_URL`(형식 `https://<project-ref>.supabase.co`)과 `VITE_SUPABASE_ANON_KEY`(publishable 또는 legacy anon 키)를 설정합니다. 기본 Vercel Git 배포는 `vercel.json`에서 비활성화합니다.

### 기존 운영 DB를 CI/CD로 전환

1. 운영 DB 백업과 복구 절차를 확인합니다. 기준을 등록하기 전까지 GitHub **저장소 변수** `CASINO_PRODUCTION_ENABLED`를 비워 둡니다.
2. Supabase CLI 3.7.0에서 운영 프로젝트의 마이그레이션 목록과 스키마를 읽기 전용으로 확인합니다. [기준 마이그레이션](./supabase/migrations/20261221000000_casino_baseline.sql)을 적용한 테스트 DB와 비교합니다. 테이블과 함수 외에도 RLS 정책, 권한, 확장, Realtime publication, `casino_config`와 `casino_secrets`의 필수 행이 있는지 확인합니다. 기존 운영 설정과 데이터는 보존합니다. 차이나 기존 이력이 있으면 조정할 내용을 검토한 뒤 별도 마이그레이션으로 처리합니다.

   ```powershell
   supabase link --project-ref YOUR_PRODUCTION_PROJECT_REF
   supabase migration list --remote
   supabase db diff --remote --schema public
   ```

3. 기준 스키마와 운영이 일치하고 기준 버전이 운영 이력에 없는 경우, 이미 적용된 기준 버전을 한 번 등록합니다. 이 명령은 SQL 본문을 실행하지 않고 마이그레이션 이력에 기록합니다. 대상 프로젝트와 버전을 확인한 뒤 실행합니다.

   ```powershell
   supabase migration repair 20261221000000 --status applied --remote
   supabase migration list --remote
   supabase db push --remote --dry-run
   ```

4. GitHub 저장소 변수 `CASINO_PRODUCTION_ENABLED`를 `true`로 설정합니다. 다음 `main` 푸시가 검증을 통과하면 운영 배포가 시작됩니다. 초기 배포 후 Actions 실행 결과와 운영 URL에서 `/`, `/display`, `/host` 및 온라인 모드를 확인합니다.

### 자동 배포와 실패 처리

운영 배포는 한 번에 한 건씩 실행합니다. 같은 커밋에서 Vercel 빌드와 도메인이 전환되기 전의 후보 URL을 확인하고, 대기 중인 DB 마이그레이션을 적용한 뒤 `solo` 함수를 배포합니다. 읽기 전용 스냅샷 RPC와 함수 응답이 정상일 때 Vercel 운영 도메인을 전환합니다.

도메인 전환 전 단계가 실패하면 기존 웹 버전이 계속 제공됩니다. Supabase 쪽에서 이미 성공한 단계는 반영된 상태이므로 Actions에서 실패 단계와 마이그레이션 이력을 확인합니다. 최신 `main` 실행을 재시도하거나 수정 마이그레이션을 배포합니다. Vercel 롤백 시에는 이전 웹 버전이 현재 DB 및 함수와 호환되는지 확인합니다.
