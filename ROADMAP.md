# GRAND FELT — 프로젝트 로드맵 (ROADMAP)

> **프로젝트 정체성 & 비사행성 원칙**: GRAND FELT는 동아리·축제 부스 및 수업/발표 현장에서 **비로그인·가상 칩**으로 확률·기댓값·대수의 법칙·도박사의 파산을 체험하는 **교육용 시뮬레이터**입니다. 모든 향후 기능은 이 교육적 가치와 현장 운영 안정성을 강화하는 방향으로 설계합니다.

---

## 1. 현재 아키텍처 및 구현 현황 (Baseline)

현재 저장소(`main`)는 **로컬 멀티탭 모드**와 **Supabase 실시간 온라인 모드**를 자동 전환하는 3화면 체험 플랫폼의 핵심 기반이 완성되어 있습니다.

| 영역 | 주요 파일 | 구현 현황 |
| --- | --- | --- |
| **3개 전용 라우트** | `src/App.tsx`, `src/pages/PlayerPage.tsx`, `DisplayPage.tsx`, `HostPage.tsx` | 플레이어(`/`), 대형 전광판(`/display`), 4자리 PIN 보호 호스트 콘솔(`/host`) 완비 |
| **7종 게임 & 순수 엔진** | `src/engine/*.ts`, `src/games/*.tsx`, `src/engine/solo.ts` | 룰렛(유럽식/미국식), 바카라, 크래시, 다이사이(단체전 지원) + 블랙잭, 3릴 슬롯, 비디오 포커(개인 전용) 및 Web Crypto CSPRNG(`rng.ts`) |
| **교육·가이드 시스템** | `src/engine/gameGuides.ts`, `beginnerHints.ts`, `mathInsights.ts`, `GameInfoHeader.tsx`, `GameGuideModal.tsx`, `LawOfLargeNumbersChart.tsx`, `BankruptcyModal.tsx` | 3단계 규칙 카드, 500칩 배당 예시·용어 사전 모달, 블랙잭/포커 실시간 초보 전략 힌트, 상황별 1줄 수학 토스트(마틴게일·도박사의 오류·LDW·니어미스 등), 대수의 법칙 그래프, 파산 리포트 |
| **이중 백엔드 & 저지연 동기화** | `src/adapters/localAdapter.ts`, `supabaseAdapter.ts`, `clockSync.ts`, `supabase/schema.sql`, `supabase/functions/solo/index.ts` | `BroadcastChannel` 로컬 모드 / Supabase Realtime 증분 패치(`solo_version` 역전 방어) / 단일 왕복 `get_casino_snapshot` / 개인 크래시 Postgres 직결 RPC(`solo_crash_*`) + `ClockSync` + 350ms 유예 윈도우 / 단체 크래시 1.5초 카운트다운 및 `SKIP LOCKED` 정산 |
| **UX · 테마 · 사운드** | `src/components/ThemeSelect.tsx`, `src/audio/soundEngine.ts`, `src/index.css` | 라이트/다크/시스템 테마, Web Audio API 무에셋 효과음, 반응형 UI |
| **테스트 자산** | `src/engine/*.test.ts`, `src/adapters/settlement.test.ts`, `src/components/roundAccess.test.ts`, `supabase/regression.sql` | 게임 확률/조합론·정산·시계 동기화·힌트·가이드 단위 테스트(Vitest) 및 DB 회귀 SQL 스크립트 |

### 코드베이스 점검으로 식별된 주요 개선 지점
- **단체전 추첨·정산 이원화**: 단체 크래시는 서버 RPC(`host_transition_group_round`, `settle_due_crash`)로 완결되지만, 단체 룰렛·바카라·다이사이는 `HostPage.tsx` 브라우저가 결과를 생성하고 `setTimeout(2.2~3.4초)` 뒤 정산 호출을 보내는 구조라 호스트 기기 절전·이탈 시 정산이 중단될 수 있습니다.
- **현장 운영 UX 공백**: `README.md`에서 안내하는 **입장 QR 코드** 표시 기능, `HostPage.tsx`의 **시작 칩(`initialChips`) 변경 UI**(DB RPC는 이미 지원), **PIN 변경 UI**, **단체전 취소 확인 창**, `/display`의 **실제 효과음 트리거**(`DisplayPage.tsx`에 음소거 버튼은 있으나 `soundEngine.play` 미연결)가 빠져 있습니다.
- **코드·수치·RNG 정합성**: 미사용 컴포넌트 `src/components/MathInsightPanel.tsx`, `src/engine/mathInsights.ts`의 슬롯 RTP 텍스트(`95.00%` 하드코딩)와 `src/engine/slots.ts`의 실제 해석적 RTP(`95.28%`) 간 불일치, `supabaseAdapter.ts`의 `any` 기반 행 매핑, `schema.sql` 크래시 난수 생성(`random()` PRNG 사용), 1,100줄 단일 `src/index.css`, CI 파이프라인 부재가 확인되었습니다.

---

## 2. 단계별 로드맵

### Phase 1 — 현장 운영 안정화 및 기술 부채 해소 (단기 · 최우선)

부스·수업 현장에서 운영 사고 없이 안정적으로 사용할 수 있도록 신뢰 경계, 운영 편의성, 코드 품질을 다지는 단계입니다.

- [ ] **1.1 단체전(룰렛·바카라·다이사이) 추첨·정산 서버 단일화**
  - `HostPage.tsx`의 클라이언트 추첨 및 `setTimeout` 정산 의존성을 제거하고, 단체 크래시처럼 서버(Postgres RPC 또는 Edge Function)가 결과 생성·보관·원자적 정산을 완결하도록 통합
  - 호스트 브라우저가 새로고침되거나 모바일 절전 모드에 진입해도 정산이 안전하게 마무리되도록 보장
- [ ] **1.2 현장 운영 콘솔(`/host`) & 전광판(`/display`) 실무 기능 보강**
  - `/display` 및 `/host`에 **플레이어 입장(`/`) QR 코드 오버레이(토글)** 추가
  - `HostPage.tsx`에 **시작 칩(`initialChips`) 설정 UI**(기존 `host_update_config` RPC 연동), **커스텀 칩 지급 금액 입력**, **파산 참가자 일괄 부활**, **참가자 검색/필터** 추가
  - **단체전 취소(환불) 전 확인 다이얼로그** 추가, 호스트 PIN 변경 RPC 및 UI 제공, 새로고침 시 `sessionStorage` 기반 호스트 세션 선택 유지
  - `DisplayPage.tsx`의 단체전 오픈·카운트다운·결과 공개·파산 이벤트에 `soundEngine.play` 연동(기존 음소거 토글과 실제 연결)
- [ ] **1.3 코드·수치·난수 정합성 및 타입 안전성 정비**
  - `GameInfoHeader.tsx`로 대체된 미사용 파일 `src/components/MathInsightPanel.tsx` 정리
  - `src/engine/mathInsights.ts`의 슬롯 RTP/하우스 엣지 표기를 `src/engine/slots.ts`의 `EXACT_SLOT_RTP` / `EXACT_SLOT_HOUSE_EDGE`(`95.28%` / `4.72%`)에서 직접 파생하도록 단일 진실 원천(SSOT)화
  - `supabase/schema.sql`의 `solo_crash_start` 및 `host_transition_group_round` 난수 생성을 `random()`에서 `extensions.gen_random_bytes()` 기반 CSPRNG 헬퍼로 교체(`src/engine/rng.ts`와 동일한 보안 수준)
  - `supabase gen types typescript`로 DB 타입을 생성해 `src/adapters/supabaseAdapter.ts`의 `any` 제거
  - `src/index.css`(약 1,100줄)를 토큰/테마, 공통 컴포넌트, 게임·페이지 단위로 구조화
- [ ] **1.4 CI/CD 및 자동 회귀 테스트 파이프라인 구축**
  - GitHub Actions 워크플로우 추가: PR/푸시마다 `pnpm typecheck`, `pnpm test`, `pnpm build`, 린트(ESLint/Prettier) 자동 실행
  - 임시 Postgres 컨테이너에서 `supabase/schema.sql` 적용 후 `supabase/regression.sql` 자동 검증
  - Playwright 기반 멀티탭(`/`, `/display`, `/host`) 핵심 시나리오 E2E 테스트 추가(입장 → 개인전 → 단체전 베팅/캐시아웃/정산 → 파산 및 부활)

---

### Phase 2 — 확률·수학 교육 시뮬레이터 고도화 (중기 · 핵심 차별화)

손으로 몇 판 해보는 체험을 넘어, **통계적 수렴과 전략의 한계를 데이터로 직관적으로 증명**할 수 있는 교육 기능을 확장합니다.

- [ ] **2.1 고속 몬테카를로 실험실 ("1,000판 미리 돌려보기" Lab 모드)**
  - 기존 순수 엔진(`src/engine/*`)을 Web Worker로 실행하는 샌드박스 시뮬레이터(실제 보유 칩에 영향 없음)
  - **전략 비교 실험**: 고정 베팅 vs 마틴게일 vs 파롤리 전략을 테이블 한도·초기 자본 조건 하에 100~10,000판 동시 시뮬레이션하여 파산 시점과 수익 분포 시각화
  - **규칙 비교 실험**: 유럽식(0) vs 미국식(00) 룰렛, 크래시 목표 배율(1.2x vs 2.0x vs 5.0x)별 기댓값 동일성 및 분산(변동성) 차이 그래프 비교
- [ ] **2.2 개인·세션 심화 통계 리포트 및 데이터 내보내기**
  - `PlayerPage.tsx` 통계 드로어 확장: 전체 대수의 법칙 그래프 외에 **내 게임별 플레이 횟수·총 베팅·실제 손익 vs 이론 기댓값(EV) 괴리·최근 전적** 표시
  - 세션 전체 통계 집계 RPC 추가(현재 `get_casino_snapshot`의 최근 300판 윈도우 한계 보완: 게임별 누적 실제 RTP vs 이론 RTP, 전체 파산 횟수, 구간 다운샘플링 추이)
  - `/host`에서 수업·동아리 탐구 보고서용 **세션 데이터 CSV / JSON 내보내기** 지원
- [ ] **2.3 수업 진행용 호스트 실험 프리셋 & 전광판 연출 강화**
  - `/host` **원클릭 실험 프리셋**:
    - *프리셋 A (하우스 엣지 비교)*: 룰렛 유럽식 → 미국식 전환 안내 배너 연동
    - *프리셋 B (마틴게일 한계 체험)*: 테이블 한도 500~1,000칩 + 룰렛/바카라 집중 모드
    - *프리셋 C (도박사의 파산 관찰)*: 낮은 시작 칩(예: 2,000칩)으로 빠른 파산 도달 실험
  - 단체전 **베팅 마감 타이머(예: 15초/30초 자동 Lock)** 옵션 추가
  - `/display` **키오스크(전체화면) 모드** 및 뷰 순환 옵션(실시간 순위표 / 대수의 법칙 / 게임별 실제 vs 이론 RTP 비교 차트)

---

### Phase 3 — 게임플레이 UX·접근성 및 현장 복원력 강화 (중장기)

참가자 조작 피로를 줄이고, 각 게임의 수학적 깊이와 행사장 네트워크 안정성을 끌어올리는 단계입니다.

- [ ] **3.1 게임 UX 개선 및 단체전 기능 동등성 확보**
  - 룰렛·바카라·다이사이에 **원클릭 재베팅(Rebet)** 및 **2배 베팅(2×)** 버튼 추가(연패 직후 2배 베팅 시 마틴게일 수학 토스트와 자연스럽게 연결)
  - `GroupRoundPanel.tsx` 단체전 베팅 선택지 확장: 룰렛 단일 숫자(1~36), 다이사이 합계(4~17)·특정 트리플, **단체전 크래시 자동 캐시아웃 목표 배율** 지원
  - **블랙잭 교육 확장**: 보험(Insurance, 높은 하우스 엣지 사례) 옵션, 6덱 슈 잔여 카드 기반 교육용 카드 카운팅(Hi-Lo) 토글 오버레이
  - **비디오 포커 정확 EV 계산기(옵션)**: 현재 규칙 기반 휴리스틱(`beginnerHints.ts`)에 더해 5장 기준 32가지 홀드 조합의 정확 기댓값(Exact EV) 계산 및 최선/차선 EV 비교 표시
- [ ] **3.2 신규 확률 교육 게임 추가 (선택적 확장)**
  - 모두 플레이어 vs 하우스 구조로 명확한 수학 주제를 담는 후보군 검토:
    - **플링코 / 갈톤 보드 (Plinko)**: 이항분포와 중심극한정리 시각화
    - **마인즈 (Mines)**: 비복원 추출 기반 조건부 확률과 리스크-리워드 곡선
    - **빅 식스 휠 (Big Six)**: 불균등 슬롯 가중치와 고하우스 엣지(11%~24%) 체감
- [ ] **3.3 현장 네트워크 복원력 · PWA · 접근성(a11y)**
  - `SupabaseAdapter`의 Realtime 채널 상태를 UI에 노출(**실시간 연결됨 / 재연결 중 / 오프라인 배너**)하고 복구 시 자동 스냅샷 재동기화 피드백 제공
  - **PWA(Web App Manifest + Service Worker)** 구성으로 불안정한 부스 Wi-Fi에서도 앱 셸 즉시 로드
  - `prefers-reduced-motion` 미디어 쿼리 대응(룰렛 휠·슬롯·주사위 모션 축소), 키보드 단축키(스페이스 스핀/캐시아웃, 포커 `1`~`5` 카드 유지), 모달(`GameGuideModal`, `BankruptcyModal`) 포커스 트랩 적용

---

### Phase 4 — 멀티 룸·보안 하드닝·플랫폼화 (장기)

단일 부스/교실 인스턴스를 넘어 여러 팀이 동시에 안전하게 운영할 수 있는 플랫폼으로 발전시키는 단계입니다.

- [ ] **4.1 멀티 룸(Room Code) 아키텍처 전환**
  - 현재 단일 행 싱글톤(`casino_config.id = 1`) 구조를 `rooms` 테이블(예: 6자리 입장 코드, 룸별 독립 `host_pin_hash`·설정·세션) 기반으로 확장
  - `/r/:roomCode`, `/r/:roomCode/display`, `/r/:roomCode/host` 라우팅으로 하나의 배포 URL에서 다수 동아리·학급 동시 운영 지원
- [ ] **4.2 데이터베이스 마이그레이션 체계화 & 보안 하드닝**
  - 단일 `supabase/schema.sql` 수동 적용 방식에서 `supabase/migrations/` 버전 기반 무중단 마이그레이션으로 전환
  - 호스트 PIN 저장을 단순 unsalted SHA-256에서 솔트 해시(`pgcrypto` `crypt()`)로 강화하고 `host_verify_pin` 오입력 시도 횟수 제한(Rate Limit/Lockout) 적용
  - Edge Function(`supabase/functions/solo/index.ts`)의 CORS 허용 오리진(`*`)을 환경변수 기반으로 제한할 수 있도록 구성
  - 종료된 과거 세션 조회 아카이브 및 오래된 익명 세션 데이터 정리(TTL) 정책 도입
- [ ] **4.3 다국어(i18n) 지원**
  - 한국어 하드코딩 텍스트(`gameGuides.ts`, `mathInsights.ts`, `beginnerHints.ts`, 페이지/컴포넌트 UI)를 리소스 테이블로 분리해 영문(EN) 등 다국어 확장 기반 마련

---

## 3. 범위 외 원칙 (Non-Goals)

GRAND FELT의 법적 안전성과 교육 목적을 지키기 위해 아래 항목은 향후에도 **명시적으로 구현하지 않습니다**.

- 실제 현금 결제, 칩 충전, 환전, 경품·기프티콘 교환 또는 외부 포인트 연동
- 플레이어 간(P2P) 칩 송금·거래·베팅 매칭(현금화 통로 방지)
- 회원가입·로그인 강제 및 개인정보(이메일·전화번호·실명 등) 수집

---

## 4. 우선순위 요약 (추천 착수 순서)

| 우선순위 | 항목 | Phase | 기대 효과 | 난이도 |
| :---: | --- | :---: | --- | :---: |
| **P0** | 전광판/호스트 QR 코드 오버레이 + `HostPage` 시작 칩 설정·취소 확인 창 + `DisplayPage` 사운드 연동 | Phase 1 | 부스 현장 운영 편의성 즉각 향상 | 낮음 |
| **P0** | 슬롯 RTP SSOT 통일, `MathInsightPanel` 정리, SQL 크래시 CSPRNG 전환, GitHub Actions CI 구축 | Phase 1 | 수치 신뢰도·보안 일관성·회귀 방지 | 낮음~중간 |
| **P1** | 단체전 룰렛·바카라·다이사이 추첨/정산 서버 단일화 + Supabase 강타입 생성 | Phase 1 | 호스트 기기 절전/이탈 시 정산 장애 근본 해소 | 중간 |
| **P1** | 몬테카를로 "1,000판 시뮬레이터" Lab 모드 + 세션 CSV/JSON 내보내기 & 개인 심화 통계 | Phase 2 | 수학·확률 교육 시뮬레이터로서 핵심 가치 극대화 | 중간 |
| **P2** | 재베팅(Rebet)/2× 버튼, 단체전 베팅 확장(크래시 자동 캐시아웃 포함), Realtime 연결 상태 배너 & PWA | Phase 3 | 참가자 조작 편의성 및 불안정한 행사장 Wi-Fi 내성 강화 | 중간 |
| **P3** | 멀티 룸(`room_code`), `supabase/migrations/` 전환, 호스트 PIN 레이트 리밋/솔트 해시, i18n | Phase 4 | 다수 교실/동아리 동시 배포 가능한 플랫폼 확장 | 높음 |
