# 냥냥 서바이버 · 필요한 이미지

남은 그림은 두 가지: A 각성한 고양이, B 스킬 이펙트 시트.

## A. 각성한 고양이

**각성한 고양이 40마리** (8마리씩 5장). 프롬프트는 하나이고, 참고 그림만 `docs/awaken-ref/1.jpg` ~ `5.jpg`로 바꿔 넣는다.
받은 그림은 채팅에 올려 주면 잘라서 넣는다. 그림이 없는 고양이는 지금처럼 빛 테두리와 기운으로 각성한다.
**1번 장(처음부터 쓰는 고양이)이 가장 급하다.**

```
Redraw the 8 cats of the attached reference sheet in their AWAKENED ULTIMATE FORM. Create ONE landscape image (3:2), a strict 4 columns x 2 rows grid. Keep every cat in exactly the same cell as in the reference.
For each cat: it must be instantly recognizable as the same cat (same fur pattern and colors, same eye color, same accessory or weapon), but upgraded into a cool, powerful hero version:
- fiercer confident face, glowing eyes, a dynamic heroic battle pose, slightly bigger and stronger body, wind-blown fur
- its own accessory or weapon evolves into a bigger, flashier, glowing legendary version (scarf becomes a flowing hero cape, water guns become twin plasma cannons, hat becomes an ornate legendary hat, and so on)
- light golden armor pieces with a paw emblem that match the personality of that cat; all 8 outfits must look clearly different
Full body, feet visible, facing the viewer. The whole cat including ears, tail, cape and weapon must stay inside its own cell with a wide empty margin, not touching other cells.
Plain pure white background. No aura, no flames or smoke around the cat, no ground shadow, no grid lines, no text, no numbers.
Style: thick clean black line art, cel shading with soft highlights, vivid saturated colors, cute but cool game-character design, exactly the same style as the reference. No watermark, no signature.
```

| 장 | 고양이 (왼쪽 위부터) | 상태 |
|---|---|---|
| 1 | 치즈 `cheese`, 고등어 `godeungeo`, 흰둥이 `huindungi`, 카오스 `chaos`, 또르 `curl`, 얼룩 `whitemackerel`, 수염 `mustache`, 장화 `snowshoe` | ☐ |
| 2 | 쿤 `mainecoon`, 샴 `siamese`, 벵이 `bengal`, 스피 `sphynx`, 먹물 `bombay`, 반달 `turkishvan`, 밥 `pixiebob`, 범이 `toyger` | ☐ |
| 3 | 블루 `russianblue`, 폴드 `scottish`, 먼치 `munchkin`, 페르 `persian`, 노르 `norwegian`, 구름 `ragdoll`, 마우 `mau`, 늑대 `lykoi` | ☐ |
| 4 | 몽실 `selkirk`, 골디 `britgold`, 불꽃 `himalayan`, 콩알 `singapura`, 치즈태비 `cheesetabby`, 턱시도 `tuxedo`, 삼색이 `samsaek`, 젖소 `cow` | ☐ |
| 5 | 은비 `americanshort`, 아비 `abyssinian`, 초코 `havana`, 복순 `bobtail`, 요정 `devon`, 은실 `burmilla`, 동글 `manx`, 사자 `lioncut` | ☐ |

## B. 스킬 이펙트 시트 (참고 그림: `docs/ref-cheese.png`)

지금은 가진 그림을 고쳐서 쓰고 있다. 받으면 도는 무기·깃털·장판·충격이 더 또렷해진다.

```
Create ONE image: a GAME ASSET SHEET, landscape 3:2, highest resolution. The attached cat is a style reference only, do not draw the cat itself.
A strict 4 columns x 3 rows grid of 12 separate items on a plain pure white background. Every item is centered in its own cell with a wide empty margin and does not touch or cross into another cell. No grid lines, no text, no labels, no numbers, no ground shadows.
Row 1: (1) SCRATCHER SHIELD: a round cork cat scratching pad as a sturdy hero shield with a wooden rim and an embossed paw, front view. (2) MAGIC CUSHION: a plump pink-purple square cushion with gold tassels and a paw emblem, slightly tilted, a few sparkles. (3) FEATHER LURE: a cat teaser wand lure with three bright blue and white feathers and a small golden bell. (4) TOY MOUSE: a gray wind-up toy mouse running to the right, no motion lines.
Row 2: (5) HEAT MAT: a cozy electric blanket lying on the floor, orange with a glowing paw pattern, seen from a high top-down angle, wavy irregular edges. (6) WIND SLASH: one elegant curved crescent slash of white and light blue wind, tapering at both ends. (7) IMPACT: a compact yellow-white comic hit spark with a few flying bits. (8) CRITICAL IMPACT: a sharper, stronger hit spark in gold and red, with tiny stars.
Row 3: (9) GIANT PAW: a big cat arm coming straight down from above, white paw with pink pads, orange tabby fur, the top of the arm fading out, no debris. (10) CRACKED GROUND: a round crater of cracked floor pieces seen from a high top-down angle, empty in the middle. (11) RAT FOOTPRINT: one single red rat footprint with claws, seen from directly above, toes pointing up. (12) DUST TRAIL: a low cloud of running dust, moving to the left.
Style: thick clean black line art, cel shading with soft highlights, vivid saturated colors, cute but mischievous game-character design, exactly the same style as the attached reference. No watermark, no signature.
```

받은 뒤 할 일(개발 메모): `public/art/world/surv/awk-<id>.webp`로 잘라 넣고 `survivor/main.ts`의 `AWK_ART`에 id를 더한다.

이미 받은 것: 커버 3종(정사각·가로·세로), 진화 그림 11개, 방 장치 5개, 지형 5종, 새 고양이 20마리 걷기, 쥐 황제 가로 그림.
급하지 않은 것: 치즈 출동 가로 이야기 그림(지금은 흐린 배경으로 채움).
