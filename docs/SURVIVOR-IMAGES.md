# 냥냥 서바이버 · 필요한 이미지

아래 **원샷 프롬프트 하나**와 참고 그림 2장을 같이 넣으면 3장이 차례로 나와요.
받은 그림은 채팅에 올려 주면 잘라서 게임에 넣습니다. 그림이 없어도 게임은 지금 가진 그림으로 돌아가요.

| # | 무엇 | 어디에 쓰나 | 급한 정도 |
|---|---|---|---|
| 1 | 가로 커버 1920×1080 | CrazyGames 제출에 꼭 필요 | ★★★ |
| 2 | 세로 커버 800×1200 | CrazyGames 제출에 꼭 필요 | ★★★ |
| 3 | 진화 그림 11개 + 방 장치 5개 (한 장, 4×4칸) | 진화 도감·진화 장면, 부엌 불판·욕실 파도 등 | ★★ (지금은 비슷한 그림으로 대신함) |

**참고 그림 2장:** `docs/ref-cheese.png`(주인공 치즈), `docs/marketing/survivor/cover-800x800.jpg`(이미 만든 정사각 커버)

```
Create THREE separate images, one after another (not combined into one). If you can only make one image per message, make IMAGE 1 now, and I will say "next" for IMAGE 2 and IMAGE 3.
Attached references: (1) the hero, an orange tabby cat with a red scarf; (2) the finished square cover of the same game.
Style for all three: thick clean black line art, cel shading with soft highlights, vivid saturated colors, cute but mischievous game-character design, exactly the same style as the attached references. No watermark, no signature.

=== IMAGE 1: LANDSCAPE COVER, 16:9 (1920x1080) ===
The same scene, same hero, same logo lettering and same mood as the attached square cover, recomposed for a wide frame (do not just stretch or crop it).
The orange tabby hero is large, slightly left of center, unleashing a huge circular burst of flying fish, glowing paw-print shockwaves and claw slashes. A black-and-white tuxedo cat, a fluffy white cat and a calico cat fight beside the hero, each with a different colorful effect. A giant horde of cartoon rats and cockroaches charges in from both sides and gets blasted into the air. The crowned Rat Emperor looms in the background on the right.
Logo text "Meow Meow Survivors" at the top center, big chunky rounded orange-yellow letters with a thick dark outline. No other text. Must be readable at 300 pixels wide. Keep all faces and the logo at least 5% away from every edge.

=== IMAGE 2: PORTRAIT COVER, 2:3 (800x1200) ===
The same scene recomposed for a tall frame: logo "Meow Meow Survivors" on two lines in the top quarter, the hero large in the middle, the three allied cats around the hero, the rat and cockroach horde filling the bottom third and climbing up both sides. No other text. Keep all faces and the logo at least 5% away from every edge.

=== IMAGE 3: GAME ASSET SHEET, square, highest resolution ===
A strict 4 columns x 4 rows grid of 16 separate items on a plain pure white background. Every item is centered in its own cell with a wide empty margin and does not touch or cross into another cell. No grid lines, no text, no labels, no numbers, no ground shadows.
Row 1: (1) STORM: a spinning burst of many glowing fish-bone darts flying outward. (2) WHIRLWIND: a ring of cat claws and golden light spinning in a circle. (3) EARTHQUAKE: a giant cat paw slamming down, cracked ground and a shockwave. (4) SWAMP: a bubbling purple-green magic puddle with cat-eye bubbles, seen at a slight top-down angle.
Row 2: (5) AURORA: a thick rainbow laser beam shooting diagonally, with sparkles. (6) THUNDER: a branching golden lightning bolt with a cat-paw shape at its center. (7) METEOR SHOWER: three flaming yarn balls falling diagonally. (8) TWIN BOOMERANG: two crossed glowing fish-shaped boomerangs with motion trails.
Row 3: (9) WATERFALL: a wide fan-shaped blast of sparkling water. (10) BIG FAMILY: five tiny kittens charging forward together, very cute. (11) FIERCE STRIKE: three huge red-orange claw slashes. (12) STOVE BURNER, OFF: one round black kitchen stove burner with a metal grate, seen from a high top-down angle, no fire.
Row 4: (13) STOVE BURNER, ON: exactly the same burner, same angle and size, with a tall ring of orange and blue flames. (14) WAVE: one tall curling bathtub water wave with white foam and a few soap bubbles, seen from the side, moving to the right. (15) LANTERN: a cute glowing cat-shaped lantern with warm light. (16) TORNADO: a small swirling whirlwind carrying green leaves and flower petals.
```

받은 뒤 할 일(개발 메모): 3번 시트는 `evo-{proj,orbit,pulse,field,beam,chain,lob,boom,cone,summon,strike}` · `gim-{burner,burner-on,wave,lamp,tornado}` 이름으로 잘라 `public/art/world/surv/`에 넣고 `survivor/main.ts`의 `NEW_ART`에 이름을 더한다.

이미 받은 것: 정사각 커버, 지형 5종, 새 고양이 20마리 걷기, 쥐 황제 가로 그림.
급하지 않은 것: 치즈 출동 가로 이야기 그림(지금은 흐린 배경으로 채움).
