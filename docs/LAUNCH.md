# 냥냥 방위대 출시·운영 가이드 (광고 수익형)

## 한눈에 보는 구조

| 항목 | 상태 |
| --- | --- |
| 게임 배포 | GitHub Pages (`claude/catwar-prototype` 브랜치에 push → 자동 배포) |
| 저장·분석 | Supabase (게스트 자동 로그인, `events` 표에 플레이 기록) |
| 광고 | `src/ads.ts` — 실행 위치에 따라 자동 선택 |
| 개인정보처리방침 | `public/privacy.html` (광고 쿠키 안내 포함) |

### 광고 사업자 자동 선택 (`src/ads.ts`)

1. **CrazyGames 안에서 실행** (또는 주소에 `?portal=crazygames`) → CrazyGames SDK 광고
2. **`ADS.client`에 `ca-pub-…`가 있으면** → Google AdSense H5 게임 광고
3. 둘 다 아니면 → 테스트 광고 (흐름 확인용, 수익 없음)

광고 종류:
- **보상형**: 부활, 보상 2배(하루 5회), 고양이 뽑기(3회), 장비(3회). 이용자가 직접 고름.
- **전면(판 사이)**: 결과 화면에서 나갈 때. 아래 조건을 모두 만족할 때만:
  - 스테이지 3개 이상 깬 이용자 (신규 이탈 방지)
  - 마지막 광고 후 3분 이상, 전투 2판 이상
  - 조절: `ADS.interstitialAfterCleared / interstitialGapSec / interstitialEveryBattles`
- 광고 차단기 등으로 광고가 안 뜨면 6초 안에 "광고 없음"으로 끝나 게임이 멈추지 않음.

### 사냥본능(전투 에너지) — `src/meta/energy.ts`
- 최대 5, **20분마다 1** 저절로 참. 전투 한 판(보통·어려움·무한·주간 모두)에 1을 씀. 이어하기·부활은 안 씀.
- 다 쓰면 충전 창: **광고 보고 +3 (하루 6번)** 또는 **참치캔 60개로 가득**. 광고·참치로는 최대 10까지 쌓임.
- **신규 보호**: 보통 스테이지 5개를 깨기 전까지는 공짜 (튜토리얼 직후 막히면 바로 떠나므로).
- **CrazyGames에서는 꺼져 있음**: 포털은 플레이 시간과 판 사이 광고로 수익을 나누고, 대기 시간은 지표(플레이 시간·재방문)를 떨어뜨림.
- 조절: `ENERGY.max / regenMin / adGain / tunaCost / freeUntilCleared`, 하루 광고 횟수는 `src/ads.ts`의 `AD_LIMIT.energy`.
- 지표: `docs/supabase-events.sql` 9·10번. **바닥난 사람의 다음 날 재방문율이 확실히 낮으면** `regenMin`을 줄이거나 `max`를 늘릴 것.

## 다국어 (한국어 / 영어)

- 브라우저 언어가 한국어면 한국어, 그 밖은 영어. 설정 ⚙️ 의 🌐 버튼으로 바꿀 수 있고, 주소에 `?lang=en` / `?lang=ko`로 강제할 수도 있음.
- 코드에는 지금처럼 **한국어로만** 쓰면 됨. 빌드할 때 `tools/i18n.mjs`가 한국어 문장을 찾아 `src/i18n/en.json`의 영어로 바꿔 끼움.
- **새 문장을 추가했으면**: `npm run i18n` → `src/i18n/en.json`에 빈 칸(`""`)으로 추가됨 → 영어를 채움 → `npm run i18n:check`로 빠진 것 확인.
- 번역이 빠진 문장은 영어 화면에서 한국어 그대로 보임 (게임이 깨지지는 않음).
- 전투 화면(캔버스) 글은 줄바꿈이 안 되니 영어를 짧게.

## 출시 전략 (추천 순서)

**1단계 — 웹 게임 포털 출시 (CrazyGames, 가장 빠른 수익)**
애드센스 승인 없이 바로 광고 수익이 나고, 포털이 트래픽도 줍니다. 코드는 이미 대응되어 있습니다.

**2단계 — 자체 사이트 + AdSense**
자체 트래픽(SNS, 커뮤니티, 친구 초대)은 AdSense로 수익화. 승인에 몇 주 걸리므로 1단계와 동시에 신청.

**3단계(선택) — 앱 스토어**
지표가 좋으면 PWA → Google Play(TWA) 포장 + AdMob 검토.

## ✅ 운영자가 직접 해야 하는 일

### A. CrazyGames 출시
1. https://developer.crazygames.com 가입
2. **`npm run build:crazygames`** → `dist-crazygames/` 폴더 안의 내용을 zip으로 묶어 업로드 (HTML5, 세로형, 모바일 지원 체크)
   - zip 만들기: `cd dist-crazygames && zip -r ../docs/marketing/meow-meow-squad-crazygames.zip .` (용량이 커서 git에는 안 올림)
   - 제출 화면의 **Progress Save** 항목에서 **"Data module"(SDK 저장)** 을 고를 것
   - 이 빌드는 자동으로 '포털 모드': 이메일 로그인·클라우드 저장·친구 초대·외부 링크 숨김, 저장은 CrazyGames 계정(SDK 데이터 모듈), 언어는 CrazyGames 설정(한국어 아니면 영어), 첫 화면에서 바로 전투 시작, PC에서는 양옆에 흐린 배경
   - 광고가 없을 때(광고 차단·재고 없음) 보상형 버튼은 **보상을 그냥 줌** (CrazyGames 규칙: 보상 버튼이 먹통이면 안 됨)
   - 자체 사이트(`npm run build`)는 그대로: 이메일 로그인·클라우드 저장 유지
3. 게임 정보 입력
   - 게임 이름: **Meow Meow Squad** (한국어: 냥냥 방위대)
   - 표지 3종: `docs/marketing/en/` (가로 1920x1080, 세로 800x1200, 정사각 800x800). 다시 만들기: `python3 tools/make-covers.py`
   - 짧은 소개: *Collect cute cats and defend your home from the Squeak Gang in this vertical survivor-defense game!*
   - 긴 소개:
     > Rats, roaches and bugs are swarming the house! Lead the Meow Meow Squad with Cheese the ginger cat and hold the barricade.
     > Collect 20 cats with unique skills, pick upgrade cards every level, build combos and formations, and take on bosses, Endless and weekly challenges.
     > Controls: cats attack automatically. Tap cards to choose upgrades, hold and drag to focus fire, tap cat faces for ultimates.
   - 카테고리: Casual / Tower Defense, 태그: cats, defense, idle, roguelite, cute
4. 수익 정산 정보 입력: 개발자 포털 → Account → Billing (1~4단계: 주소, 세금 서류, 지급 방법). 업로드 전에 해야 함 (지급 방법은 '보류'로 두고 나중에 넣어도 됨)

#### CrazyGames 수익 구조 (공식 문서·약관 확인, 2026-12-05)
- **출시 2단계**: Basic Launch(시험 출시)는 **수익 없음**. 지표가 좋아 Full Launch에 선정되어야 광고 수익 배분 시작.
- **배분 방식**: 고정 비율이 공개돼 있지 않음. 매달 그 게임의 방문자 수와 광고 노출 수로 계산 (약관 5.4).
- **수익 조건**: CrazyGames SDK 광고만 사용(다른 광고 금지), 다른 게임 포털 브랜딩 금지, 독창성.
- **독점 옵션**: CrazyGames에만 2개월 독점 공개 + SDK 광고 + 다른 포털 재배포 허용 → 그 2개월 수익 **+50%**. 독점은 '브라우저 게임 사이트' 기준이라 자체 웹사이트가 걸릴 수 있음 → 하려면 CrazyGames에 먼저 문의.
- **지급**: Tipalti로 매달 (보통 다음 달 10일경). **최소 €100** 쌓여야 지급, 모자라면 다음 달로 이월. 방법: 해외 송금(Wire), PayPal 등(국가별 다름). 환전·중개은행 수수료는 본인 부담. 세금 서류는 Tipalti 안내를 따름.
- **Full Launch 요구사항**: 외부 로그인 없음, 진행 저장을 CrazyGames 계정에, 첫 화면에서 바로 게임, 음소거 설정 따르기, 영어, 광고 차단기 대응 → 모두 `build:crazygames`에 반영됨 (2026-12-06).

### B. Google AdSense
1. https://adsense.google.com 가입 → 사이트 `francisp1569.github.io` 추가
2. **H5 게임 광고(Ad Placement API) 사용 신청** — 게임 사이트는 이 프로그램 승인이 필요
3. 게시자 ID(`ca-pub-…`)를 받으면 **알려 주세요** → `src/ads.ts`의 `ADS.client`에 넣고 배포
4. **ads.txt**: AdSense는 도메인 최상위(`https://francisp1569.github.io/ads.txt`)에서 찾습니다.
   지금 게임은 `/Catwar/` 아래에 있어서, 아래 둘 중 하나가 필요합니다:
   - (쉬움) GitHub에 `francisp1569.github.io` 이름의 저장소를 만들고 루트에 `ads.txt` 한 줄:
     `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`
   - (권장, 장기) 개인 도메인 구입 후 GitHub Pages에 연결 → `public/ads.txt`에 넣으면 끝
5. **개인정보 동의(CMP)**: AdSense → 개인정보 보호 및 메시지 → 유럽(EEA·영국·스위스)용 Google 동의 메시지 켜기 (코드 수정 불필요)
6. 아동 대상 설정: "아동 대상 아님(전체 이용가)"으로 두는 것을 권장 (아동 대상으로 하면 광고 단가가 크게 낮아짐)

### C. Supabase
- `docs/supabase-events.sql`, `docs/supabase-invites.sql`을 SQL Editor에서 한 번 실행했는지 확인
- 무료 플랜 일시정지 방지 워크플로(`supabase-keepalive.yml`)가 매일 돌고 있음

## 📊 매일 볼 숫자 (`docs/supabase-events.sql` 쿼리)

| 지표 | 쿼리 | 목표(초기) |
| --- | --- | --- |
| DAU | 1번 | 증가 추세 |
| 다음 날 재방문율(D1) | 5번 | 25% 이상 |
| 스테이지별 이탈 | 2·3번 | 특정 판에서 급락 없음 |
| 이용자당 광고 수 | 6번 | 3~5회 |
| 보상형 광고 실패율 | 7번 | 20% 미만 |
| 전면 광고가 재방문에 주는 영향 | 8번 | 본/안 본 그룹 차이 5%p 이내 |
| 에너지 바닥 → 충전 비율 | 9번 | 30% 이상 |
| 에너지 바닥난 사람의 재방문율 | 10번 | 안 바닥난 그룹과 차이 5%p 이내 |

### 판단 규칙
- **D1이 떨어지고 8번에서 '본 그룹'이 확실히 낮다** → `interstitialGapSec`를 늘리거나 `interstitialAfterCleared`를 올림
- **Ads/DAU < 2** → 보상형 광고 혜택을 키움 (예: 보상 2배 하루 횟수, 광고 상자 품질)
- **보상형 실패율 > 30%** → 광고 공급 부족. CrazyGames 비중을 늘리거나 AdSense 승인 상태 확인
- **특정 스테이지 승률 < 40%** → `src/data/stages.ts` 난이도 하향 또는 부활 광고 노출 확인

## 운영 루틴

- **매일**: 위 지표 확인, 오류 제보(catwar1569@gmail.com) 확인
- **매주**: 주간 도전 자동 갱신 확인, 밸런스 1건 조정, SNS에 플레이 영상/짤 1개
- **매달**: 새 고양이 또는 이벤트 1개 (재방문 이유 만들기), 광고 단가(eCPM) 추이 확인

## 주소 이사: playmeowmeowsquad.github.io (2026-12-06 결정)

- 새 주소: **https://playmeowmeowsquad.github.io/** (GitHub 조직 `PlayMeowMeowSquad`의 저장소 `playmeowmeowsquad.github.io`)
- 옛 주소(`francisp1569.github.io/Catwar`)는 그대로 두면 됨: 새 주소가 열리면 들어온 이용자를 **이 기기의 저장과 함께** 새 주소로 자동으로 보냄 (`src/move.ts`). 새 주소에 이미 저장이 있으면 덮어쓰지 않음.
- 이메일 로그인은 링크가 아니라 숫자 코드 방식이라 Supabase 주소 설정은 바꿀 필요 없음.
- 새 주소가 열린 뒤 할 일: `index.html`의 og:url / og:image 주소 바꾸기, AdSense 사이트를 새 주소로 등록, `public/ads.txt` 추가(이제 도메인 최상위라 바로 됨).
- **2026-12-06 이사 완료**: 코드가 `PlayMeowMeowSquad/playmeowmeowsquad.github.io` 저장소의 `main`에 올라가 있고, `main`에 push하면 새 주소로 자동 배포됨.
  옛 저장소(`francisp1569/catwar`)의 `claude/catwar-prototype`는 옛 주소용(이사 안내 겸)으로 남겨 둠. 앞으로 작업은 새 저장소에서 하고, 가끔 옛 저장소에도 같은 내용을 올려 두면 됨(필수 아님: 옛 주소는 이사만 시키면 되니까).
