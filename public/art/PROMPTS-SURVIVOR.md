# 냥냥 서바이버 그림 프롬프트

서바이버 시제품(`survivor.html`)에 필요한 그림입니다. 블록 안의 영어 프롬프트를 그대로 그림 생성 AI에 붙여 넣으면 됩니다.

- 참고 이미지로 **고양이 앞모습 그림**(`world/front/`)과 **치즈 앞모습**을 함께 넣으면 그림체가 맞춰집니다.
- 배경은 **단색 연회색(#DEDEDE)** 으로 받습니다. 배경은 제가 지웁니다. 바닥 타일(3번)만 예외입니다.
- 다 만든 그림은 파일 이름 없이 보내셔도 됩니다. 제가 잘라서 넣습니다.

| 순서 | 그림 | 장수 | 효과 |
|---|---|---|---|
| 1 | 고양이 앞모습 걷기 2번째 동작 (20마리씩 2장) | 2장 | 걷는 느낌 (손맛 가장 큼) |
| 2 | 경험치 보석·줍는 아이템 시트 | 1장 | 줍는 재미 |
| 3 | 바닥 타일 | 1~3장 | 화면 품질 |
| 4 | 레벨업·상자·피격 이펙트 시트 | 1장 | 타격감·보상감 |
| 5 | 서바이버 로고·커버 | 2장 | 나중에 CrazyGames 낼 때 |

---

## 1. 고양이 앞모습 걷기 2번째 동작 (A: 1~20번, B: 21~40번)

- **참고 이미지: 그 20마리의 앞모습 그림 20장**(또는 앞모습 시트)을 함께 넣으세요.
- 비율 **5:8 세로**, 가장 높은 해상도. 가로 5칸 × 세로 4칸.
- 아래 프롬프트의 `[CAT LIST]` 자리에, 순서대로 "1 Cheese, 2 …" 처럼 참고 그림 순서를 적어 넣으세요. 고양이 이름 대신 "the 1st reference cat"이라고만 써도 됩니다.

```
ONE single image, portrait 5:8, highest resolution: an animation frame sheet of 20 anthropomorphic cats from the attached reference illustrations, each cat seen from the FRONT (facing the viewer, same angle as its reference), full body from ears to feet, in a WALKING pose: mid-stride with one foot stepping forward and the opposite arm swinging, body bobbing slightly, cheerful face. This is the second frame of a 2-frame walk cycle, so the outfit, weapon, colors, proportions and size must match each reference EXACTLY; only the legs and arms change.
Same art style as the references: thick clean black line art, cel shading with soft highlights, vivid colors, cute anime game-character design.

LAYOUT (very important): a precise, perfectly even grid of 5 columns x 4 rows of equal tall cells, separated by straight pure white gutters, plain flat light grey background (#DEDEDE) in every cell, no ground shadows. Each cat fully inside its own cell, centered, same size and same foot line in every cell, nothing cut off. No text, no labels, no numbers, no watermark.
Order (left to right, top to bottom) follows the attached references: [CAT LIST].
```

## 2. 경험치 보석·줍는 아이템 시트

- 참고 이미지: 치즈 앞모습 1장.
- 비율 **1:1**. 가로 4칸 × 세로 3칸.

```
ONE single image, square 1:1, highest resolution: a game item icon sheet for a cute cat survivor game, all items seen from slightly above, glossy and readable at very small size.

LAYOUT (very important): a precise, perfectly even grid of 4 columns x 3 rows of equal square cells, separated by straight pure white gutters, plain flat light grey background (#DEDEDE) in every cell, no shadows. Each item centered and filling about 70% of its cell. No text, no labels, no numbers, no watermark.
Row 1 (experience gems, small to large): 1 tiny mint-green crystal shaped like a little fish; 2 medium sky-blue crystal fish, sparkling; 3 large pink crystal fish with a golden glow; 4 huge rainbow crystal fish with star sparkles.
Row 2 (pickups): 5 a churu cat-treat stick (pink, healing item) with a small heart; 6 a horseshoe magnet decorated with a tuna can and paw prints; 7 a golden wooden treasure chest with a paw-print lock; 8 the same chest opened with light and coins bursting out.
Row 3 (bonus): 9 a golden fish coin; 10 a fish-bone bomb with a lit fuse (screen-clear item); 11 a cat bell glowing (temporary invincibility); 12 a small golden crown token (boss reward).
Same art style as the attached illustration: thick clean black line art, cel shading with soft highlights, vivid colors, cute game style.
```

## 3. 바닥 타일 (이어 붙여도 이음새 없는 것)

- 참고 이미지 없어도 됩니다. 비율 **1:1**, 가능하면 1024×1024 이상.
- 3장까지 만들면 시간에 따라 장소가 바뀌게(거실 → 부엌 → 정원) 넣겠습니다. 마지막 줄만 바꿔서 뽑으세요.

```
A SEAMLESS TILEABLE texture, square 1:1, top-down view looking straight down at a floor, for the background of a cute 2D cat survivor game. The left edge must match the right edge and the top edge must match the bottom edge perfectly so it can repeat endlessly without visible seams. Even lighting, no shadows from objects, no vignette, no perspective, low contrast so small characters stay readable on top.
Hand-painted cartoon style matching thick-line cel-shaded game art, soft warm colors, subtle detail only. No objects, no furniture, no characters, no text, no watermark.
Surface: warm honey-colored wooden floor planks running horizontally, a few small knots and soft scratches.
```
- 부엌: 마지막 줄을 `Surface: cream and pale mint checkered kitchen floor tiles with tiny cracks and a few crumbs.`
- 정원: 마지막 줄을 `Surface: short bright green lawn grass with a few tiny clover patches and small pebbles.`

## 4. 레벨업·상자·피격 이펙트 시트

- 참고 이미지: 치즈 앞모습 1장.
- 비율 **1:1**. 가로 4칸 × 세로 2칸.

```
ONE single image, square 1:1, highest resolution: a visual effects sheet for a cute cat survivor game, flat cartoon effects with thick clean black outlines where suitable, vivid colors, readable at small size.

LAYOUT (very important): a precise, perfectly even grid of 4 columns x 2 rows of equal square cells, separated by straight pure white gutters, plain flat light grey background (#DEDEDE) in every cell. Each effect centered, filling about 80% of its cell. No text, no letters, no numbers, no watermark.
Row 1: 1 a golden LEVEL UP burst: radiating light beams in a ring with paw-print and star sparkles; 2 a glowing rising pillar of light with floating hearts (heal effect); 3 a white star-shaped hit spark with small paw prints (enemy hit); 4 a purple-and-gold critical hit burst, bigger and spikier.
Row 2: 5 a magnet pull swirl of small blue fish being sucked inward; 6 a circular shockwave ring of dust and small paw prints seen from above; 7 a cute cartoon skull-shaped puff of smoke (enemy defeat poof); 8 a golden confetti and coin explosion (treasure chest reward).
Same art style as the attached illustration: thick clean black line art, cel shading, vivid colors, cute game style.
```

## 5. 서바이버 로고·커버 (나중에)

- 참고 이미지: 치즈 앞모습 + 고양이 4~5마리 앞모습 + 쥐 대왕.
- 로고는 **3:1 가로**, 커버는 **16:9**로 따로 뽑으세요.

```
A game LOGO, wide 3:1, plain flat light grey background (#DEDEDE): the title text "MEOW SURVIVORS" in chunky rounded bold letters, warm orange-to-yellow gradient fill with a thick dark brown outline and a white outer stroke, a small cat ear shape on the M, a paw print dotting the I, a tiny fish crystal sparkle. Cute, punchy, readable at small size. Only that exact text, spelled exactly, no other text, no watermark.
```

```
A game cover illustration, wide 16:9, highest resolution: the attached orange-and-white tabby cat (Cheese) running straight toward the viewer in the center, mouth open in a brave shout, a trail of 5 friend cats from the attached references running behind her in a line, all surrounded by a huge swirling horde of cute-but-mischievous mice, bugs and roaches closing in from every side, glowing paw punches, yarn balls, lightning and feather projectiles flying outward and knocking enemies back, colorful fish-shaped experience crystals scattered on a warm wooden floor, the fat grey rat king with a gold crown looming in the back. Top-down slightly angled view, high energy, bright saturated colors, strong center focus so it reads at thumbnail size.
Same art style as the attached references: thick clean black line art, cel shading with soft highlights, vivid colors, cute anime game style. Leave the upper third a little calmer for a title. No text, no letters, no numbers, no watermark.
```
