# 냥냥 서바이버 · 필요한 이미지

각성한 고양이 40마리와 이펙트 12개는 2026-12-25에 받아서 넣었다(`surv/awk-*.webp`, `surv/fx2-*.webp`).

## 남은 그림: 각성한 고양이의 걷는 모습 (40마리를 한 장에)

없어도 게임은 된다. 지금은 코드로 뒤뚱뒤뚱 걷게 했다. 받으면 다리가 실제로 움직인다.
참고 그림: `docs/walk-ref.jpg` 1장

```
Edit the attached sheet of 40 cats: draw the WALKING frame of every cat. Create ONE single landscape image (3:2) at the highest possible resolution, with exactly the same strict grid of 8 columns x 5 rows. All 40 cats must be there, every cat in the same cell, same order, same size, with the head in the same position.
Change ONLY the legs and body pose: each cat is caught in the middle of a step while walking toward the viewer. The leg on the left side of the picture is lifted high with a bent knee, the other leg stands firmly on the ground, the tail and cape swing a little to the opposite side.
Keep everything else identical to the reference: same face, same eyes, same fur pattern, same armor, same colors, same weapon or item in the same paws.
The whole cat including ears, tail, cape and weapon must stay inside its own cell with an empty white margin, not touching other cells.
Plain pure white background. No aura, no motion lines, no dust, no ground shadow, no grid lines, no text, no numbers.
Style: exactly the same thick clean black line art, cel shading and vivid colors as the reference. No watermark, no signature.
```

받은 뒤 할 일(개발 메모): 8x5로 잘라 `surv/awkb-<id>.webp`로 저장하고 `main.ts`의 `AWK_STEP`에 id를 추가한다. 순서(왼쪽 위부터): cheese, godeungeo, huindungi, chaos, curl, whitemackerel, mustache, snowshoe, mainecoon, siamese, bengal, sphynx, bombay, turkishvan, pixiebob, toyger, russianblue, scottish, munchkin, persian, norwegian, ragdoll, mau, lykoi, selkirk, britgold, himalayan, singapura, cheesetabby, tuxedo, samsaek, cow, americanshort, abyssinian, havana, bobtail, devon, burmilla, manx, lioncut
