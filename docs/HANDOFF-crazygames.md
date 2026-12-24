# CrazyGames 제출 마무리 — Claude Code 데스크톱 인계서

> 이 파일을 Claude Code 데스크톱에 그대로 주고 "이 인계서대로 CrazyGames 제출 마무리 도와줘"라고 하면 됩니다.
> 답변은 항상 **한국어**로. 운영자는 개발자가 아니므로, 필요한 것만 확인 요청하고 나머지는 알아서 진행.

## 1. 지금 상태 (2026-12-06)

- 게임: **Meow Meow Squad** (한국어: 냥냥 방위대). TypeScript + Vite + Canvas2D, 세로형(540x960).
- 코드 저장소: `PlayMeowMeowSquad/playmeowmeowsquad.github.io`의 `main` (자체 사이트 https://playmeowmeowsquad.github.io/ 로 자동 배포).
  옛 저장소 `francisp1569/catwar`의 두 브랜치는 2026-12-24부터 더 올리지 않음 (옛 주소 이사 안내용으로만 남김).
- CrazyGames 개발자 포털(developer.crazygames.com)에 게임이 **"MeowMeowSquad / Draft / Basic Launch"** 로 만들어져 있음.
  - 빌드 파일은 올라간 상태 (zip은 안 받아서 **압축 푼 폴더 내용**을 올렸음, 루트에 index.html).
  - 휴대폰에서는 게임 카드를 눌러도 편집 화면이 안 열려서 멈춤 → **PC 브라우저에서 이어서 해야 함.**
- 아직 안 한 것: Preview 확인 → 게임 정보 입력 → **Submit**.

## 2. 운영자가 PC 브라우저에서 할 일 (순서대로)

1. developer.crazygames.com 로그인 → **MeowMeowSquad** 카드 열기.
2. 업로드 설정 확인:
   - Engine: **HTML5**
   - Progress save: **Data Module from the CrazyGames SDK**
   - Mobile 지원 ✓ / Multiplayer ✗ / Muting through SDK ✓
   - Mobile orientation: **PORTRAIT**
3. **Preview** 눌러 4가지 확인:
   1. 첫 화면에서 아무것도 안 눌러도 바로 전투가 시작되는지
   2. 제목 "Meow Meow Squad"와 영어 문구가 나오는지
   3. 한 판 끝내고 새로고침해도 진행(레벨, 깬 스테이지)이 남는지
   4. CrazyGames 쪽 소리 끄기를 누르면 게임 소리도 꺼지는지
   - 문제가 있으면 화면을 찍어 Claude에게 → 코드 수정 → 새 빌드 다시 업로드(아래 4번).
4. 게임 정보 입력 (아래 3번 값 그대로).
5. **Submit**(제출) → Draft가 심사 중으로 바뀌면 끝.
6. 아직 안 했다면: Account → Billing (주소, 세금 서류, 지급 방법. 지급 방법은 나중에 넣어도 됨).

## 3. 게임 정보 입력값 (복사해서 붙여 넣기)

- **Title**: `Meow Meow Squad`
- **Short description**:
  `Collect cute cats and defend your home from the Squeak Gang in this vertical survivor-defense game!`
- **Description**:
  ```
  Rats, roaches and bugs are swarming the house! Lead the Meow Meow Squad with Cheese the ginger cat and hold the barricade.
  Collect 20 cats with unique skills, pick upgrade cards every level, build combos and formations, and take on bosses, Endless and weekly challenges.
  ```
- **Controls**:
  ```
  Cats attack automatically. Tap cards to choose upgrades, hold and drag to focus fire, tap cat faces for ultimates.
  ```
- **Category**: Casual (가능하면 하위/추가로 Tower Defense)
- **Tags**: cats, defense, idle, roguelite, cute
- **표지 이미지** (저장소 `docs/marketing/en/`):
  - 가로 1920x1080 → `cover-landscape-1920x1080.jpg`
  - 세로 800x1200 → `cover-portrait-800x1200.jpg`
  - 정사각 800x800 → `cover-square-800x800.jpg`
  - 다른 크기를 요구하면 `python3 tools/make-covers.py`로 다시 만들 수 있음.
- 질문이 나오면: 외부 로그인 없음, 다른 광고 SDK 없음(CrazyGames SDK만), 다른 포털 브랜딩 없음, 아동 대상 아님.
- **독점(Exclusive) 옵션은 고르지 말 것**: 자체 사이트(playmeowmeowsquad.github.io)가 있어서 걸릴 수 있음. 하려면 CrazyGames에 먼저 문의.

## 4. 빌드를 다시 올려야 할 때 (Claude가 할 일)

```bash
git clone https://github.com/PlayMeowMeowSquad/playmeowmeowsquad.github.io.git
cd playmeowmeowsquad.github.io
npm ci
npm run build:crazygames      # 결과: dist-crazygames/
```
- 포털에는 **zip이 안 됨** → `dist-crazygames/` **안의 파일과 폴더 전부**를 끌어다 올리기 (index.html이 맨 위에 있어야 함).
- 포털 모드(`VITE_PORTAL=crazygames`)는 자동으로: CrazyGames SDK 광고·저장·언어·음소거, 이메일/클라우드/초대 숨김, 첫 화면 바로 전투, 사냥본능(에너지) 꺼짐.
- 코드를 고쳤다면 새 저장소 `main`(자체 사이트 배포) **한 곳에만** push. 작업 하나가 끝날 때 한 번. CrazyGames는 제출할 때 빌드해서 압축 파일로 올림.
- 영어 문구를 추가/수정했다면: `npm run i18n` → `src/i18n/en.json` 채우기 → `npm run i18n:check`. en.json은 `indent=1`, `ensure_ascii=False` 형식 유지.

## 5. 참고

- 자세한 운영 문서: `docs/LAUNCH.md` (CrazyGames 수익 구조, AdSense, 지표 쿼리).
- Basic Launch는 **수익 없음**. 지표(플레이 시간, 재방문)가 좋으면 Full Launch로 올라가며 그때부터 수익 배분. 최소 €100부터 지급.
- 운영자가 따로 챙길 일: AI 그림 도구 상업적 이용 조건 확인, 다른 사람에게 처음부터 끝까지 플레이 테스트 부탁, AdSense 가입 후 `ca-pub-…` ID 전달(→ `src/ads.ts`의 `ADS.client`, `public/ads.txt`).
