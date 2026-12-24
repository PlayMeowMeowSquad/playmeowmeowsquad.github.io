# 냥냥 서바이버 · 필요한 이미지 목록

GPT 토큰이 리셋되면 아래를 **위에서부터 순서대로** 한 번에 요청하면 됩니다.
받은 그림은 채팅에 올려 주면 잘라서 게임에 넣습니다.

- **참고 그림:** 모든 요청에 `public/art/world/front/cheese.webp`(치즈 앞모습)을 함께 넣어 주세요. 같은 그림체로 맞추기 위해서예요.
- **공통 스타일 문구:** 프롬프트 끝에 이미 들어가 있어요.

| # | 무엇 | 왜 필요한가 | 상태 |
|---|---|---|---|
| 1 | 지형 시트 (5종) | 지형 기능 | ✅ 12-24 받음, 게임에 넣음 |
| 2 | CrazyGames 커버 3장 | 제출에 꼭 필요. CTR(클릭률)을 좌우 | 정사각 ✅ (`docs/marketing/survivor/cover-800x800.jpg`) · **가로 1920×1080, 세로 800×1200 남음** ★★★ |
| 3 | 가로 이야기 그림 2장 | PC 첫 이야기 화면 | 쥐 황제(3-1) ✅ · **치즈 출동(3-2) 남음** ★ (지금은 흐린 배경으로 채워서 급하지 않음) |
| 4 | 새 고양이 20마리 걷기 2번째 동작 | 걸을 때 발 바꾸기 | ✅ 12-24 받음, 게임에 넣음 |

---|---|---|---|
| 1 | 지형 시트 (5종) | 지금은 그림이 없어서 지형이 꺼져 있음 (원으로 그리던 것 제거) | ★★★ |
| 2 | CrazyGames 커버 3장 | 제출에 꼭 필요. CTR(클릭률)을 좌우 | ★★★ |
| 3 | 가로 이야기 그림 2장 | PC에서 첫 이야기 그림이 가운데 좁은 띠로만 보임 | ★★ |
| 4 | 새 고양이 20마리 걷기 2번째 동작 | 이 20마리는 걸을 때 발을 안 바꾸고 그림 한 장만 흔들림 (처음 20마리는 이미 있음) | ★★ |

---

## 1. 지형 시트 (5종 한 장)

게임 화면은 **위에서 비스듬히 내려다보는 방바닥**이에요. 바닥에 납작하게 깔리는 4종과, 부딪히는 상자 1종이에요.

```
A game asset sheet on a pure white background, 5 separate items arranged in a 3x2 grid with wide empty gaps (last cell empty), no text, no labels, no shadows outside the items.
Seen from above at a slight top-down angle, as floor decals for a cute top-down cat survival game set inside a house.
1) A shallow water puddle spilled on the floor: irregular organic blob shape, clear light-blue water with white shine highlights and a few small ripples, slightly wider than tall.
2) A slippery polished floor spot: an irregular patch of spilled glossy cooking oil / floor wax with bright white sparkle glints and swoosh shine streaks, pale golden-cream color, slightly wider than tall.
3) A catnip patch: a low cluster of fresh green catnip leaves and small lavender flowers growing out of a little dirt bed, organic round-ish shape, slightly wider than tall, lush and inviting.
4) A trash pile: a flat messy heap of garbage on the floor (crumpled paper, a fish bone, a banana peel, a tin can, a torn bag) with a faint purple-green stinky haze, organic shape, slightly wider than tall.
5) A cardboard moving box obstacle: a sturdy closed brown cardboard box seen from the front-top (3/4 view), tape across the top, a small paw-print stamp on the side, roughly square, solid and heavy-looking.
Items 1-4 must be flat on the ground (no height), with soft irregular edges that blend onto any floor.
Thick clean black line art, cel shading with soft highlights, vivid colors, cute but mischievous game-character design, same style as the attached orange tabby cat illustration.
```

---

## 2. CrazyGames 커버 3장

CrazyGames 규격은 **가로 1920×1080, 세로 800×1200, 정사각 800×800** 3장이에요. 같은 장면을 3비율로 요청해 주세요.
첫눈에 "고양이 떼가 쥐 떼를 쓸어버리는 서바이버 게임"으로 보여야 해요. 글자는 게임 이름 하나만 넣어요.

```
Key art cover for a web game called "Meow Meow Survivors".
A brave orange tabby cat hero (the attached cat) stands in the center of a cozy house floor, surrounded by a huge swirling horde of cartoon rats and cockroaches charging from every side.
The cat is unleashing a spectacular circular burst of attacks: flying fish, glowing paw-print shockwaves and sparkly claw slashes knocking dozens of rats into the air.
2-3 allied cats (a black-and-white tuxedo cat, a fluffy white cat, a calico cat) fight beside the hero, each with a different colorful attack effect.
Glowing blue gems scattered on the floor, a level-up golden glow around the hero, dynamic action, high energy, slight top-down angle so the horde surrounding the hero is readable.
Big bold playful logo text "Meow Meow Survivors" at the top, chunky rounded letters, orange-yellow with a thick dark outline. No other text.
Bright saturated colors, high contrast, readable at small thumbnail size.
Thick clean black line art, cel shading with soft highlights, vivid colors, cute but mischievous game-character design, same style as the attached orange tabby cat illustration.
```

비율별로 맨 앞에 한 줄을 붙여 주세요.
- 가로: `Landscape 16:9 composition (1920x1080), hero slightly left of center, logo top-center.`
- 세로: `Portrait 2:3 composition (800x1200), logo at the top third, hero in the middle, horde filling the bottom.`
- 정사각: `Square 1:1 composition (800x800), logo at the top, hero centered and large.`

---

## 3. 가로 이야기 그림 2장 (PC용)

처음 켤 때 나오는 이야기 2장면이에요. 둘이 합쳐서 **"왜 싸우는지"**를 10초 안에 알려 줘요: 악당이 우리 집을 뺏었다 → 우리 영웅이 나선다 → 바로 플레이.
지금 그림은 세로라 PC에서 가운데 좁은 띠로만 보여요. 가로판을 받으면 PC에서는 가로판, 휴대폰에서는 지금 그림을 보여 줘요.

### 한 장으로 뽑기 (토큰 아끼기)
위아래 2칸으로 한 번에 뽑으면 제가 잘라서 써요. **참고 그림:** `story/3.jpg` + `story/5.jpg` + `ref-cheese.png`
한 장에 잘 안 나오면 아래 3-1, 3-2로 따로 뽑으세요.

```
ONE image, portrait 2:3 (1024x1536), containing TWO separate wide 16:9 story panels stacked vertically, top panel and bottom panel, separated by a straight pure white gutter, each panel exactly 16:9 and full width. No text anywhere.
TOP PANEL - "One night, the Rat Emperor and his army invaded our cozy home and took it over." Based on the first attached illustration: the crowned Rat Emperor (gold crown, red cape, long white beard, cheese medal, giant fork) in the center foreground, smugly pointing at the viewer with an arrogant villain grin. An overwhelming horde of masked thief rats (some with stolen cheese sacks) and goggled cockroaches with red scarves pours out of a dark purple mouse hole and spreads to the far left and right edges. Inside a cozy house being overrun: a toppled cat food bowl, a knocked-over plant, rats jumping on a cat bed. Night, purple-blue shadows, dust clouds, threatening but comedic. No cats.
BOTTOM PANEL - "How dare you make our human cry... Meow Meow Squad, move out!" Based on the second attached illustration: the orange tabby hero cat Cheese (red bandana, fierce happy open-mouthed grin, one fang, determined golden eyes) from the waist up, slightly left of center, two orange toy water guns ready to fire, leaning toward the viewer with confidence. Glowing white paw-print emblem and bright orange-gold radiating speed lines across the whole panel; on the right, a few tiny scared rats in the distance running away. Heroic "let's go!" mood.
Thick clean black line art, cel shading with soft highlights, vivid colors, cute but mischievous game-character design, same style as the attached illustrations.
```

### 3-1. 쥐 황제 습격 (`story/3.jpg` 가로판)
- **강조할 것:** "우리 집이 점령당했다"는 억울함과 위기감. 쥐 떼의 **규모**, 쥐 황제의 **얄밉고 거만한 표정**.
- **참고 그림:** `story/3.jpg` + 치즈 (`ref-cheese.png`)

```
Wide landscape 16:9 story panel (1920x1080), the opening scene of a cute cat-vs-rats game: "One night, the Rat Emperor and his army of rats and bugs invaded our cozy home and took it over."
Redraw the attached story illustration in landscape: the crowned Rat Emperor (gold crown, red cape, long white beard, cheese medal, giant fork) stands in the center foreground, smugly pointing straight at the viewer with an arrogant villain grin - he is the clear focus.
Behind and around him an overwhelming horde of masked thief rats (some carrying stolen cheese sacks) and goggled cockroaches with red scarves pours out of the dark purple mouse hole and spreads to the far left and right edges of the frame, so the army feels huge and unstoppable.
Show it is happening INSIDE a cozy house: at the sides, glimpses of the home being overrun - a toppled cat food bowl, a knocked-over plant, a cat bed with rats jumping on it, scattered toys.
Night time, dramatic purple-blue shadows with warm dust clouds kicked up at their feet, a feeling of threat and injustice, but still cute and comedic.
No cats in this scene. No text.
Thick clean black line art, cel shading with soft highlights, vivid colors, cute but mischievous game-character design, same style as the attached illustrations.
```

### 3-2. 치즈 출동 (`story/5.jpg` 가로판)
- **강조할 것:** "내가 이 고양이가 되어 반격한다"는 기대감. 치즈의 **자신만만한 얼굴**과 **"이제 시작이다"** 하는 기세.
- **참고 그림:** `story/5.jpg` + 치즈 (`ref-cheese.png`)

```
Wide landscape 16:9 story panel (1920x1080), the hero moment of a cute cat-vs-rats game: "How dare you make our human cry... Meow Meow Squad, move out!"
Redraw the attached story illustration in landscape: the orange tabby hero cat Cheese (red bandana, fierce happy open-mouthed grin, one fang showing, determined golden eyes) shown from the waist up, slightly left of center, holding two orange toy water guns ready to fire, leaning toward the viewer full of confidence.
Behind him a glowing white paw-print emblem and bright orange-gold radiating speed lines burst outward across the whole wide frame.
At the right side, a few tiny scared rats in the distance turning to run away, to show the counterattack is starting.
Energetic, heroic, "let's go!" mood, like the title moment of a hero just before battle.
No text.
Thick clean black line art, cel shading with soft highlights, vivid colors, cute but mischievous game-character design, same style as the attached illustrations.
```

---

## 4. 새 고양이 20마리 걷기 2번째 동작 (한 장)

처음 20마리는 걸을 때 **발을 번갈아 내딛는 2번째 그림**(`front-b`)이 있어서 걷는 느낌이 나요.
나중에 추가한 20마리는 이 그림이 없어서 한 장만 위아래로 흔들려요.

- **참고 그림:** [`docs/ref-new20-walk.jpg`](ref-new20-walk.jpg) — 20마리 지금 앞모습을 5×4 칸으로 모아 둔 그림이에요. **이것 하나만** 넣으면 돼요(치즈 그림은 필요 없음).
- 칸 순서가 그대로 고양이 순서라서, 칸만 지켜 주면 제가 잘라서 넣어요.
- 20마리가 한 장에 잘 안 나오면 Row 1~2, Row 3~4로 나눠서 뽑아도 돼요.

```
Redraw the attached character sheet as a WALK FRAME sheet: ONE single image, portrait, highest resolution, the SAME 5 columns x 4 rows grid as the reference, same cell order, same plain flat light grey background (#DEDEDE) in every cell, straight pure white gutters, no ground shadows.
In every cell draw the SAME cat as the same cell of the reference (same breed, fur pattern, eye color, accessory and held item, same size, same 3/4 front angle, standing on the same foot line), but now caught mid-stride in a cheerful walking step: the OPPOSITE leg lifted forward compared to the reference, body leaning slightly into the step, arms/held item swinging naturally. Keep the item in the same paw.
Cell 19 (row 4, column 4) stays a VERY tiny cat, same small size as in the reference. Cell 1 keeps its faint purple shadow-cat behind it.
Each cat fully inside its own cell, centered, nothing cut off. No text, no labels, no numbers, no watermark.
Thick clean black line art, cel shading with soft highlights, vivid colors, cute chibi sticker style, exactly the same drawing style as the attached sheet.
```
