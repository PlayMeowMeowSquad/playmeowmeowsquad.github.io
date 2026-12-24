# 냥냥 서바이버 · 필요한 이미지 목록

GPT 토큰이 리셋되면 아래를 **위에서부터 순서대로** 한 번에 요청하면 됩니다.
받은 그림은 채팅에 올려 주면 잘라서 게임에 넣습니다.

- **참고 그림:** 모든 요청에 `public/art/world/front/cheese.webp`(치즈 앞모습)을 함께 넣어 주세요. 같은 그림체로 맞추기 위해서예요.
- **공통 스타일 문구:** 프롬프트 끝에 이미 들어가 있어요.

| # | 무엇 | 왜 필요한가 | 급한 정도 |
|---|---|---|---|
| 1 | 지형 시트 (5종) | 지금은 그림이 없어서 지형이 꺼져 있음 (원으로 그리던 것 제거) | ★★★ |
| 2 | CrazyGames 커버 3장 | 제출에 꼭 필요. CTR(클릭률)을 좌우 | ★★★ |
| 3 | 가로 이야기 그림 2장 | PC에서 첫 이야기 그림이 가운데 좁은 띠로만 보임 | ★★ |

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

처음 켤 때 나오는 이야기 그림은 `public/art/world/story/3.jpg`와 `story/5.jpg`예요. 세로로 길어서 PC에서는 화면 가운데 좁은 띠로만 보여요.
**두 그림을 한 장씩 참고 그림으로 넣고**, 같은 장면을 가로로 다시 그려 달라고 하면 돼요.

```
Redraw the attached story illustration as a wide landscape 16:9 panel (1920x1080), same characters, same scene and mood, extend the background naturally to the left and right. No text.
Thick clean black line art, cel shading with soft highlights, vivid colors, cute but mischievous game-character design, same style as the attached orange tabby cat illustration.
```
