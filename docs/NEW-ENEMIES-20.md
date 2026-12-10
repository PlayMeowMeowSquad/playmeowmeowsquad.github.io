# 새 몬스터 20종 기획 + 그림 프롬프트

## 원칙
- **외형**: 기존 21종(개미·생쥐·바퀴·모기·거미·파리·방패쥐·민달팽이·지네·비둘기·말벌·두더지·개구리·사슴벌레·새총쥐·폭탄두더지·거미줄마법사·도둑쥐·황금쥐 + 보스)과 겹치지 않는 동물·벌레예요. 모두 "찍찍 도적단" 단원이라 소품(반다나·고글·모자 등)을 1개씩 달아요.
- **움직임**: 지금은 대부분 "걸어와서 때리기"예요. 새 20종은 **돌진·점프·구르기·순간이동·비행 급강하·원거리·지원·분열**로 나눠, 화면에서 움직임만 봐도 누군지 알게 했어요.
- **그림 4장씩**: ① 걷기 ② 걷기 2번째 동작 ③ 특수 동작 (돌진 준비·점프·구르기·조준 등) ④ 쓰러진 모습.
- **나오는 곳**: 1장(현관·거실·부엌·다락) 10종, 2장(욕실·베란다·마당) 10종.

## 20종 한눈에 보기 (번호 = 그림 칸 순서)

| # | id | 이름 | 외형 (소품) | 움직임 | 게임에서 하는 일 | 처음 나오는 곳 |
|---|---|---|---|---|---|---|
| 1 | ladybug | 무당벌레 돌격병 | 빨간 등딱지에 검은 점, 미식축구 헬멧 | **돌진** | 멈춰서 발을 구르다가 일직선으로 돌진, 바리케이드에 세게 부딪힘 | 1단계 |
| 2 | grasshopper | 메뚜기 멀리뛰기 | 초록 메뚜기, 육상 머리띠·번호표 | **점프** | 몇 초마다 크게 뛰어 앞으로 확 다가옴 (뛰는 동안 안 맞음) | 1단계 |
| 3 | flea | 벼룩 떼 | 콩알만 한 갈색 벼룩, 작은 빨간 모자 | **떼 점프** | 아주 작고 빠름. 10마리씩 통통 튀며 지그재그 | 2단계 |
| 4 | pillbug | 쥐며느리 굴렁쇠 | 회색 마디 갑옷, 자전거 헬멧 | **구르기** | 몸을 말고 빠르게 굴러옴. 구르는 동안 피해 절반 | 3단계 |
| 5 | snail | 달팽이 기사 | 소라 껍데기 성, 기사 투구와 이쑤시개 창 | **숨기** | 세게 맞으면 껍데기에 숨어 잠깐 거의 무적, 느림 | 4단계 |
| 6 | earwig | 집게벌레 레슬러 | 갈색 집게벌레, 레슬링 마스크 | **붙잡기** | 바리케이드에 닿으면 앞의 고양이를 집게로 붙잡아 2초 기절 | 4단계 |
| 7 | squirrel | 도토리 다람쥐 | 줄무늬 다람쥐, 볼에 도토리 가득, 새총 대신 맨손 투척 | **원거리** | 중간에 멈춰 고양이에게 도토리를 포물선으로 던짐 | 5단계 |
| 8 | hamster | 햄스터 볼 | 통통한 햄스터, 투명 플라스틱 공 안 | **튕기기** | 공을 굴려 벽에 튕기며 대각선 지그재그로 빠르게 | 7단계 |
| 9 | moth | 가루 나방 | 털 많은 베이지 나방, 동그란 안경 | **비행·방해** | 날아와 가루 구름을 뿌림. 구름 속 고양이는 공격이 느려짐 | 8단계 |
| 10 | ninjarat | 닌자쥐 | 검은 닌자복 쥐, 연막탄 | **순간이동** | 연기와 함께 사라졌다 앞쪽 다른 칸에 나타남 | 9단계 |
| 11 | rhinobeetle | 장수풍뎅이 | 커다란 뿔, 반짝이는 갑옷, 챔피언 벨트 | **들이받기** | 느리지만 밀치기가 안 먹히고, 뿔로 바리케이드를 크게 들이받음 | 11단계 |
| 12 | bee | 꿀벌 간호병 | 통통한 꿀벌, 간호사 모자와 꿀단지 | **지원·비행** | 뒤쪽에서 날며 주변 적을 꿀로 회복 (먼저 잡아야 함) | 11단계 |
| 13 | gecko | 도마뱀 도둑 | 연두 도마뱀, 도둑 두건 | **옆걸음·꼬리 자르기** | 옆으로 휙휙 빠르게 이동. 체력이 반이 되면 꼬리를 떼어 미끼를 남기고 달아남 | 12단계 |
| 14 | bat | 박쥐 특공대 | 보라 박쥐, 파일럿 고글 | **급강하** | 높이 날다가 고양이 하나를 향해 수직 급강하 공격 | 13단계 |
| 15 | scorpion | 전갈 저격수 | 주황 전갈, 카우보이 모자 | **독침** | 멈춰서 꼬리로 독침 발사. 맞은 고양이는 잠깐 느려짐 | 14단계 |
| 16 | hedgehog | 고슴도치 탱크 | 갈색 고슴도치, 가시에 사과 하나 꽂힘 | **가시 구르기** | 공처럼 굴러옴. 가까이서 때리면 가시가 튀어 고양이가 조금 다침 | 15단계 |
| 17 | cannonrat | 대포쥐 | 해적 쥐, 코르크 마개 대포를 짊어짐 | **포격** | 멀리 멈춰 바리케이드에 코르크 포탄을 쏨 (떨어질 곳에 그림자 예고) | 16단계 |
| 18 | balloonrat | 풍선쥐 | 풍선 다발을 매단 쥐, 조종사 스카프 | **비행·폭격** | 풍선으로 떠서 날아와 바리케이드 위에 폭탄 투하. 풍선 터지면 추락 | 17단계 |
| 19 | antcart | 개미 수레 | 성냥갑 수레를 끄는 개미 무리, 수레에 깃발 | **분열** | 튼튼한 수레. 부서지면 개미 8마리가 쏟아져 나옴 | 18단계 |
| 20 | firefly | 반딧불 폭탄병 | 배가 노랗게 빛나는 반딧불, 광부 헬멧 | **비행·자폭** | 날아와 바리케이드 앞에서 번쩍 터짐. 근처 고양이 잠깐 눈부심 (공격 멈춤) | 19단계 |

## 그림 받는 법
1. 그림은 **2장**으로 나눠 뽑아요 (A: 1~10번, B: 11~20번).
2. **치즈 그림과 기존 적 시트(찍찍 도적단 1장·2장 시트)를 참고 이미지로 함께** 넣어야 그림체가 맞아요.
3. 비율 **16:10 가로** (또는 가능한 가장 넓은 가로), 가장 높은 해상도.
4. 칸 배치: 가로 8칸 × 세로 5줄. 한 줄에 몬스터 2마리, 마리당 4칸(걷기 / 걷기 2 / 특수 동작 / 쓰러짐).
5. 칸이 어긋나면 그 줄만 다시 뽑거나, 한 마리씩 따로 뽑아도 돼요. 받은 그림은 이름 없이 보내 주시면 제가 잘라 넣어요.

---

## 🐞 시트 A: 몬스터 1~10번

```
ONE single image, wide landscape 16:10, highest resolution: an animation frame sheet for 10 NEW enemy characters of the "Squeak Bandits", a gang of cute-but-mischievous bugs and small animals in a mobile tower-defense game where cats defend a house. Match the art style of the attached reference sheets exactly: thick clean black line art, cel shading with soft highlights, vivid colors, chibi proportions, same size scale and camera angle as the existing enemies.
All characters seen from slightly above in front 3/4 view, moving toward the viewer (downward on screen).

LAYOUT (very important): a precise, perfectly even grid of 8 columns x 5 rows of equal square cells, separated by straight pure white gutters, plain flat light grey background (#DEDEDE) in every cell, no ground shadows, no scenery. Each character fully inside its cell, centered, the same size in all four frames, nothing cut off. No text, no labels, no numbers, no watermark.
Each row holds TWO characters. Columns 1-4 = the first character, columns 5-8 = the second character. For each character the four cells are, in order:
(1) WALK: mid-stride, left foot forward. (2) WALK 2: the same pose with the opposite foot forward. (3) SPECIAL ACTION: described below. (4) DEFEATED: knocked out flat on its back or tumbling, swirly dizzy eyes, little stars around the head, comical.

ROW 1, columns 1-4: a round ladybug charger with a glossy red shell with black spots and a tiny American-football helmet; SPECIAL = crouched low, scraping one foot like an angry bull, steam puffing from its nose, about to charge.
ROW 1, columns 5-8: a lanky green grasshopper long-jumper with a sweatband and a race number bib on its chest; SPECIAL = in mid-air leaping high toward the viewer, legs stretched, motion lines.
ROW 2, columns 1-4: a tiny chubby brown flea with a small red cap (draw it small, about half the size of the others, as a group of three fleas in each cell); SPECIAL = the three fleas bouncing high in different directions.
ROW 2, columns 5-8: a grey pill bug (woodlouse) with segmented armor plates and a little bicycle helmet; SPECIAL = curled up into a perfectly round armored ball, rolling with speed lines.
ROW 3, columns 1-4: a snail knight with a spiral shell shaped like a tiny castle tower, a knight's visor helmet and a toothpick lance; SPECIAL = completely hidden inside its shell, only the helmet peeking out, a shine on the shell as if armored.
ROW 3, columns 5-8: a brown earwig wrestler with big rear pincers and a colorful lucha-libre wrestling mask; SPECIAL = rearing up and snapping its pincers forward to grab, open pincers in the foreground.
ROW 4, columns 1-4: a striped chipmunk-like squirrel with cheeks stuffed full of acorns and a fluffy tail; SPECIAL = winding up an overhand throw with an acorn in its paw.
ROW 4, columns 5-8: a fat golden hamster running inside a clear plastic hamster ball; SPECIAL = the ball tilted mid-bounce off a wall with impact stars, hamster squished against the plastic.
ROW 5, columns 1-4: a fluffy beige moth with big feathery antennae and round glasses, flying; SPECIAL = wings spread wide, shaking a sparkly cloud of dusty powder downward.
ROW 5, columns 5-8: a ninja rat in a black ninja outfit and mask with a red headband, carrying smoke bombs; SPECIAL = vanishing in a big puff of grey smoke, only its tail and eyes still visible.
```

---

## 🦏 시트 B: 몬스터 11~20번

```
ONE single image, wide landscape 16:10, highest resolution: an animation frame sheet for 10 more NEW enemy characters of the "Squeak Bandits", a gang of cute-but-mischievous bugs and small animals in a mobile tower-defense game where cats defend a house. Match the art style of the attached reference sheets exactly: thick clean black line art, cel shading with soft highlights, vivid colors, chibi proportions, same size scale and camera angle as the existing enemies.
All characters seen from slightly above in front 3/4 view, moving toward the viewer (downward on screen).

LAYOUT (very important): a precise, perfectly even grid of 8 columns x 5 rows of equal square cells, separated by straight pure white gutters, plain flat light grey background (#DEDEDE) in every cell, no ground shadows, no scenery. Each character fully inside its cell, centered, the same size in all four frames, nothing cut off. No text, no labels, no numbers, no watermark.
Each row holds TWO characters. Columns 1-4 = the first character, columns 5-8 = the second character. For each character the four cells are, in order:
(1) WALK: mid-stride, left foot forward. (2) WALK 2: the same pose with the opposite foot forward. (3) SPECIAL ACTION: described below. (4) DEFEATED: knocked out flat on its back or tumbling, swirly dizzy eyes, little stars around the head, comical.

ROW 1, columns 1-4: a big rhinoceros beetle with a huge curved horn, shiny dark armor and a golden champion belt (a heavy tank, draw it larger, filling most of the cell); SPECIAL = head lowered, horn forward, ramming with an impact burst.
ROW 1, columns 5-8: a chubby honeybee nurse with a little white nurse cap with a red cross and a small honey pot, flying; SPECIAL = tipping the honey pot so glowing golden honey drops and little hearts spill out (healing).
ROW 2, columns 1-4: a slim lime-green gecko thief with a dotted bandit headscarf; SPECIAL = darting sideways in a blur, its wiggling tail detached and left behind.
ROW 2, columns 5-8: a purple bat commando with aviator goggles, flying with wings spread; SPECIAL = diving straight down head-first, wings folded back, speed lines.
ROW 3, columns 1-4: an orange scorpion sniper with a small cowboy hat; SPECIAL = tail arched high over its head, shooting a glowing green poison drop forward.
ROW 3, columns 5-8: a round brown hedgehog with an apple stuck on its spines; SPECIAL = curled into a spiky ball rolling forward, spines flaring out.
ROW 4, columns 1-4: a pirate rat with a bandana carrying a small cannon made from a wine cork and a tin can on its back; SPECIAL = crouched and firing the cannon upward, a cork cannonball flying out with a puff of smoke.
ROW 4, columns 5-8: a rat pilot with a long scarf floating under a bunch of colorful balloons, holding a cartoon bomb; SPECIAL = dropping the round black bomb with a lit fuse straight down, one balloon popping.
ROW 5, columns 1-4: a matchbox wagon with a small pirate flag pulled by four tiny ants with red bandanas, more ants riding inside the box (one sturdy unit); SPECIAL = the matchbox cracking open and many tiny ants spilling out in all directions.
ROW 5, columns 5-8: a firefly bomber with a glowing yellow belly and a miner's helmet, flying; SPECIAL = its belly glowing blindingly bright white-yellow, about to explode in a flash, eyes squeezed shut.
```

---

## (선택) 시트 C: 새 공격 이펙트 8종

몬스터를 넣을 때 쓸 투사체·효과예요. 없어도 제가 간단한 도형으로 그릴 수 있어요.

```
ONE single image, square 1:1, highest resolution: a sheet of 8 small game effect and projectile icons in the same art style as the attached references (thick clean black line art, cel shading, vivid colors).
LAYOUT: a precise even grid of 4 columns x 2 rows of equal square cells, separated by straight pure white gutters, plain flat light grey background (#DEDEDE), each item centered and fully inside its cell. No text.
ROW 1: 1 a single acorn projectile with a small motion trail; 2 a glowing green poison drop; 3 a cork cannonball with a puff of smoke; 4 a round black cartoon bomb with a lit sparkling fuse.
ROW 2: 5 a sparkly beige cloud of moth powder; 6 a golden honey splash with small hearts; 7 a grey ninja smoke puff; 8 a bright yellow-white flash burst with rays.
```
