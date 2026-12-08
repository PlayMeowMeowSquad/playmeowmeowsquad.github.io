# 새 고양이 20마리 기획 + 그림 프롬프트

## 원칙
- **외형**: 품종이나 털색이 기존 20마리와 겹치지 않게 했어요. 비슷한 색이라도 품종 특징으로 실루엣이 확 갈리는 아이만 넣었어요 (꼬리 없음, 곱슬털, 말린 귀, 라이언컷 등).
- **소품**: 고양이마다 목이나 머리에 1개씩. 기존 소품(반다나, 목도리, 방울, 나비넥타이, 고글, 야구모자 등)과 안 겹쳐요.
- **공격**: 기존 18가지 공격 방식과 겹치지 않는 새 방식 20가지예요.
  - 기존 방식: 투사체, 방어, 돌진, 굴리기, 저격, 수리, 둔화, 기절, 공격력 버프, 광역 강타, 레이저, 포물선 폭탄, 연쇄 번개, 덮치기 처형, 부메랑, 보호막, 원뿔 물대포, 덫
- **무기**: 기존처럼 고양이 장난감이나 고양이다운 행동이에요.
- **등급 분포**: 기존과 같게 맞췄어요 (N 4 · R 6 · SR 6 · SSR 4).

## 20마리 한눈에 보기 (번호 = 그림 칸 순서)

| # | id | 이름 | 품종 | 등급 | 역할 | 털·외형 | 소품 | 스킬 (무기) | 공격 방식 (새 kind) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | bombay | 먹물 | 봄베이 | SSR | 흉내쟁이 | 윤기 나는 새까만 단모, 구릿빛 눈 | 초승달 펜던트 목걸이 | 그림자 분신 (보랏빛 그림자 고양이) | **mimic**: 직전에 쓴 아군 스킬을 70% 위력으로 따라 씀 |
| 2 | havana | 초코 | 하바나 브라운 | R | 방어 파괴 | 진한 초콜릿색 단색, 초록 눈, 갸름한 얼굴 | 금테 외알 안경 | 발톱 갈기 (커다란 발톱 줄) | **shred**: 맞은 적의 방어력을 없애고, 방어력 높은 적에게 추가 피해 |
| 3 | mau | 마우 | 이집션 마우 | SR | 대공 | 은빛 바탕에 검은 점, 이마의 M자, 연두 눈 | 이집트풍 금빛 목장식 | 파리채 점프 (파리채) | **antiair**: 날아다니는 적을 먼저 노리고 3배 피해 |
| 4 | lykoi | 늑대 | 라이코이 | SR | 공포 | 검정·은색이 듬성듬성 섞인 털, 눈가와 코는 털 없음, 금색 눈 | 은색 초승달 귀걸이 | 보름달 하악질 (하악! + 보름달) | **fear**: 앞쪽 적들이 1.5초 동안 뒤돌아 도망 |
| 5 | turkishvan | 반달 | 터키시 반 | SSR | 소용돌이 | 흰 몸에 머리 위 적갈색 반점 두 개, 적갈색 고리무늬 꼬리, 한쪽 파랑·한쪽 호박색 눈 | 수영모 | 욕조 소용돌이 (사슬 달린 욕조 마개) | **vortex**: 한 지점으로 적을 빨아들인 뒤 터뜨림 |
| 6 | bobtail | 복순 | 재패니즈 밥테일 | R | 행운 | 흰 바탕에 작은 빨강·검정 점, 방울 같은 짧은 꼬리 | 빨간 턱받이 | 복 부르는 손짓 (금화 주머니) | **fortune**: 금화 투척. 맞은 적이 쓰러지면 코인·경험치 추가 |
| 7 | selkirk | 몽실 | 셀커크 렉스 | SR | 재우기 | 양털 같은 곱슬털, 파스텔 삼색 (회청·크림·흰색) | 양 귀 머리띠 | 양 세기 자장가 (양 모양 오르골) | **sleep**: 화면 전체 적이 2초 잠듦, 맞으면 깸 (쿨타임 김) |
| 8 | devon | 요정 | 데본 렉스 | R | 깜짝 | 짧은 물결털, 따뜻한 연갈색, 박쥐처럼 커다란 귀 | 방울 달린 광대 고깔모자 | 깜짝 상자 (잭인더박스) | **random**: 쓸 때마다 무작위 장난감 효과 1개 (폭발·둔화·넉백·코인) |
| 9 | curl | 또르 | 아메리칸 컬 | N | 바람 | 뒤로 말린 귀, 연라일락 회색 단색, 노란 눈 | 헤어롤 | 드라이어 바람 (헤어드라이어) | **wind**: 한 줄의 적을 멀리 밀어냄 (피해는 약함) |
| 10 | whitemackerel | 얼룩 | 흰고등어 코숏 | N | 약화 | 흰 바탕에 머리와 등만 회색 고등어무늬 | 노란 안전모 | 모래 뿌리기 (고양이 모래삽) | **weaken**: 범위 안 적의 공격력 30% 감소 |
| 11 | britgold | 골디 | 브리티시 숏헤어 골든 | SR | 장판 | 금빛 끝털의 통통한 몸, 동그란 얼굴, 초록 눈 | 별무늬 수면 모자 | 전기장판 깔기 (전기장판 담요) | **burnline**: 바리케이드 앞 가로 전체에 뜨거운 띠, 지나가는 적에게 지속 피해 |
| 12 | pixiebob | 밥 | 픽시밥 | SSR | 보스 사냥 | 희미한 갈색 점무늬, 짧은 꼬리, 링스 귀털, 발가락 많은 큰 발 | 레인저 모자 | 앙 깨물기 (커다란 발 + 이빨) | **bite**: 적 최대 체력의 % 피해. 보스에게 강함 |
| 13 | mustache | 수염 | 콧수염 코숏 | N | 산탄 | 흰 바탕, 코 밑 검은 카이저 수염 무늬, 검은 꼬리 | 작은 중절모 | 사료 그릇 엎기 (사료 그릇) | **split**: 맞으면 작은 사료알 3개로 갈라져 주변을 때림 |
| 14 | burmilla | 은실 | 버밀라 | R | 표식 | 흰 바탕에 은빛 끝털, 검은 아이라인, 초록 눈 | 진주 목걸이 | 발도장 찍기 (발바닥 스탬프) | **mark**: 가장 강한 적에게 표식. 표식 붙은 적은 모든 고양이에게 +35% 피해 |
| 15 | manx | 동글 | 맹크스 | R | 연쇄 폭발 | 꼬리 없음, 동그란 엉덩이, 블루크림 얼룩 (회청+살구) | 토끼 귀 머리띠 | 뽁뽁이 터뜨리기 (에어캡 롤) | **pop**: 뽁뽁이를 붙인 적이 쓰러지면 터져서 주변에 피해 (연쇄) |
| 16 | himalayan | 불꽃 | 히말라얀 | SR | 근접 수비 | 흰 장모, 얼굴·귀·발·꼬리만 주황빛 포인트, 파란 눈, 아주 큰 꼬리 | 분홍 깃털 보아 | 꼬리 휩쓸기 (풍성한 꼬리) | **sweep**: 바리케이드에 붙은 적 전부를 휩쓺. 가까울수록 강함 |
| 17 | toyger | 범이 | 토이거 | SSR | 소환 | 밝은 주황 바탕에 굵은 고동색 세로 호랑이 줄, 흰 볼 | 호루라기 목걸이 | 새끼 호랑이 출동 (호루라기) | **summon**: 줄무늬 아기 고양이 2~3마리가 달려 나가 물고 사라짐 |
| 18 | snowshoe | 장화 | 스노우슈 | N | 낙하 | 샴 같은 블루 포인트 + 흰 장화 발, 얼굴의 흰 ㅅ자, 파란 눈 | 눈꽃 머리핀 | 선반 물건 떨구기 (컵·화분) | **drop**: 필드 곳곳에 물건 3~5개를 무작위로 떨어뜨림 |
| 19 | singapura | 콩알 | 싱가푸라 | SR | 재촉 | 아주 작은 몸, 상아색 바탕에 세피아 틱드털, 거대한 눈 | 알람시계 목걸이 | 아침밥 재촉 (빈 밥그릇 + 숟가락) | **haste**: 다른 고양이 스킬 쿨타임을 바로 줄여 줌 |
| 20 | lioncut | 사자 | 라이언컷 장모 | R | 성장 | 몸은 짧게 깎고 머리 갈기·발목·꼬리 끝만 풍성한 크림 주황 | 금메달 목걸이 | 갈기 자라기 (포효 + 발톱) | **stack**: 적을 쓰러뜨릴 때마다 이번 전투 공격력이 쌓임 (최대치 있음) |

### 기존 고양이와 헷갈릴 수 있는 쌍과 구분점
- **봄베이 ↔ 턱시도**: 봄베이는 흰 무늬 하나 없는 완전 검정이에요.
- **터키시 반 ↔ 치즈**: 반은 몸이 거의 다 흰색이고, 머리 반점과 고리무늬 꼬리만 있어요. 눈도 오드아이예요.
- **흰고등어 ↔ 고등어·먼치**: 흰 바탕에 회색 줄무늬라 고등어보다 훨씬 하얘요. 먼치는 다리가 짧은 크림 단색 부분이에요.
- **토이거 ↔ 치즈태비**: 치즈태비는 연한 주황에 옅은 줄무늬예요. 토이거는 진한 주황에 굵은 세로 호랑이 줄이에요.
- **스노우슈 ↔ 샴·구름**: 스노우슈는 포인트가 회청색이고, 흰 장화 발과 흰 ㅅ자 얼굴이 있어요.
- **싱가푸라 ↔ 아비**: 싱가푸라는 아주 작은 몸에 상아색이고, 아비는 붉은 갈색이에요.

## 게임에 넣을 때 메모
- 공격 방식 20개는 모두 새 `kind`라서 [weapons.ts](../src/data/weapons.ts)에 로직 추가가 필요해요. 그중 일부는 기존 시스템 재활용으로 빨리 넣을 수 있어요.
  - `mark`, `weaken`: 적에게 디버프 필드를 추가
  - `fear`, `sleep`: 기존 stun 처리를 응용
  - `wind`: 기존 넉백 처리를 응용
- 손이 많이 가는 순서: mimic > summon > vortex > random > burnline.
- 이펙트는 지금처럼 코드로 그리고 (`fx` 키), 그림은 아래 시트 A·B·C·D만 있으면 돼요.
- 그림이 나오면 칸을 잘라 `public/art/cats/<id>-full.jpg`, `<id>-back.webp`와 스킬 아이콘으로 넣을게요.

---

## 사용법
1. **시트 A를 먼저** 뽑으세요. 참고 이미지로 지금 고양이 전신 그림 2~3장을 같이 넣으면 그림체가 맞아요. 추천: 턱시도, 벵이, 치즈.
2. 시트 B·C·D는 **시트 A 결과를 참고 이미지로** 넣고, 같은 대화창에서 이어서 뽑으세요.
3. 20마리를 한 장에 넣기 어려우면 줄 단위로 나눠도 돼요. 예를 들어 Row 1~2와 Row 3~4를 따로 뽑으면 되고, 칸 순서만 지키면 돼요.
4. 가능한 가장 높은 해상도로 뽑아서 그대로 보내 주세요.

## 🅰 시트 A: 새 20마리 전신 앞모습
- 비율 **5:8 세로**. 참고 이미지: 지금 고양이 전신 그림 (그림체 맞추기용)

```
ONE single image, portrait 5:8, highest resolution: a character lineup sheet of 20 NEW cute cat characters for a mobile tower-defense game, every cat standing upright on its hind legs like a chibi mascot, full body from ears to toes, front view slightly 3/4, confident friendly pose holding or showing its cat-toy weapon.
IMPORTANT DESIGN RULE: the cats wear NO clothes, NO shoes, NO belts. Natural fur pattern fully visible, bare paw pads. Each cat has exactly ONE small signature accessory on the neck or head (listed below) plus its weapon.
Art style: match the attached illustrations exactly: cute chibi sticker style, thick clean black line art, cel shading with soft highlights, vivid colors, big glossy expressive eyes, breed-accurate fur colors and body shapes.

LAYOUT (very important): a precise, perfectly even grid of 5 columns x 4 rows of equal tall cells, separated by straight pure white gutters, plain flat light grey background (#DEDEDE) in every cell, no ground shadows. Each cat fully inside its own cell, centered, all cats the SAME height (except #19, which is noticeably tiny) and standing on the SAME foot line, nothing cut off. No text, no labels, no numbers, no watermark.

Row 1: 1 Bombay: sleek glossy jet-black short fur with no white at all, round copper eyes, a crescent-moon pendant necklace, a faint purple shadow-cat silhouette rising behind it; 2 Havana Brown: solid rich chocolate-brown fur, green eyes, slim elegant face, a gold monocle, holding a giant nail file; 3 Egyptian Mau: silver fur with random black spots and an "M" mark on the forehead, gooseberry-green eyes, an Egyptian golden collar, holding a fly swatter; 4 Lykoi: patchy roan coat of mixed black and silver hairs, hairless around the eyes and nose (werewolf look), golden eyes, a silver crescent earring, claws out, mischievous fangs; 5 Turkish Van: mostly white body with two auburn patches on top of the head and an auburn ringed tail, one blue eye and one amber eye, a swim cap, swinging a rubber bathtub plug on a chain.
Row 2: 6 Japanese Bobtail: white with small red and black spots, short pom-pom bobtail, a red bib, one paw raised in a beckoning lucky-cat gesture, holding a small pouch of gold coins; 7 Selkirk Rex: thick curly sheep-like fur in pastel calico (blue-grey, cream and white patches), a woolly sheep-ear headband, hugging a sheep-shaped music box; 8 Devon Rex: short wavy warm fawn fur, huge bat-like ears, pixie face, a jester cap with bells, holding a jack-in-the-box; 9 American Curl: ears curled backward, solid soft lilac-grey fur, yellow eyes, pink hair curlers on its head, holding a hair dryer; 10 Korean shorthair: white body with grey mackerel-tabby patches only on the head and back, a yellow hard hat, holding a cat litter scoop.
Row 3: 11 British Shorthair golden: plump round body, golden shaded fur with darker tips, round chubby face, green eyes, a star-pattern sleeping nightcap, carrying a rolled-up heated blanket; 12 Pixie-bob: muted brown faintly spotted coat, short bobbed tail, lynx ear tufts, big polydactyl paws, a ranger hat, showing a playful bite; 13 Korean shorthair: white with a big black curly handlebar-mustache-shaped patch under the nose and a black tail, a tiny bowler hat, holding a tipped-over kibble bowl; 14 Burmilla: white coat with shimmering silver tipping, black eyeliner around green eyes, a pearl necklace, holding a paw-print rubber stamp; 15 Manx: NO tail, round rump, blue-cream mottled coat (grey-blue and apricot), a bunny-ear headband, holding a roll of bubble wrap.
Row 4: 16 Himalayan: long fluffy white fur with flame-orange points on the face mask, ears, paws and a HUGE fluffy tail, blue eyes, a pink feather boa, sweeping its giant tail; 17 Toyger: bright orange coat with bold dark-brown vertical tiger stripes and white cheeks, a whistle necklace, two tiny striped kittens peeking behind its legs; 18 Snowshoe: blue-grey colorpoint (cool grey mask, ears and tail) with pure white boot-like feet and a white inverted-V on the face, blue eyes, a snowflake hair clip, holding a teacup and a small potted plant; 19 Singapura: VERY tiny cat (about two-thirds the height of the others), ivory coat with sepia ticking, huge eyes, an alarm-clock pendant, banging an empty food bowl with a spoon; 20 lion-cut longhair: body shaved short in a "lion cut" with a big fluffy mane on the head, fluffy ankle cuffs and a tail-tip pom-pom, cream-orange color, a gold medal necklace, proud roaring pose.
```

## 🅱 시트 B: 새 20마리 뒷모습 (서 있기)
- 비율 **5:8 세로**. 참고 이미지: **시트 A 결과**

```
ONE single image, portrait 5:8, highest resolution: the same 20 cats from the attached character sheet, each seen from DIRECTLY BEHIND (back view, facing away from the viewer), standing upright on two legs, relaxed ready stance, full body from ears to toes.
Match the attached sheet exactly for each cat's fur colors, patterns, body shape (Manx has NO tail, Bobtail and Pixie-bob have short tails, Himalayan has a huge fluffy tail, Singapura is tiny), signature accessory and weapon, in the same order. NO clothes, NO shoes; the fur pattern on the back and tail must be clearly visible. Weapon held at the side, still visible.
Same art style: cute chibi sticker style, thick clean black line art, cel shading, vivid colors.

LAYOUT (very important): a precise, perfectly even grid of 5 columns x 4 rows of equal tall cells, separated by straight pure white gutters, plain flat light grey background (#DEDEDE) in every cell, no ground shadows. Each cat fully inside its own cell, centered, all cats on the SAME foot line, both feet fully visible, nothing cut off. No text, no labels, no numbers, no watermark.
Order (left to right, top to bottom): 1 Bombay, 2 Havana Brown, 3 Egyptian Mau, 4 Lykoi, 5 Turkish Van, 6 Japanese Bobtail, 7 Selkirk Rex, 8 Devon Rex, 9 American Curl, 10 white-and-grey-tabby shorthair, 11 golden British Shorthair, 12 Pixie-bob, 13 mustache-pattern shorthair, 14 Burmilla, 15 Manx, 16 Himalayan, 17 Toyger, 18 Snowshoe, 19 Singapura, 20 lion-cut longhair.
```

## 🅲 시트 C: 새 20마리 뒷모습 (공격 포즈)
- 비율 **5:8 세로**. 참고 이미지: **시트 A + 시트 B 결과**

```
ONE single image, portrait 5:8, highest resolution: the same 20 cats from the attached sheets, every cat seen from DIRECTLY BEHIND (facing away, toward enemies far ahead) in a dynamic ATTACK pose, full body from ears to toes.
Match the attached sheets exactly for fur, body shape, accessory and weapon, in the same order. NO clothes, NO shoes.
Same art style: cute chibi sticker style, thick clean black line art, cel shading, vivid colors.

LAYOUT (very important): a precise, perfectly even grid of 5 columns x 4 rows of equal tall cells, separated by straight pure white gutters, plain flat light grey background (#DEDEDE) in every cell, no ground shadows. Each cat fully inside its own cell, centered, same foot line in every cell, nothing cut off. No text, no labels, no numbers, no watermark.

Row 1: 1 Bombay with a purple shadow copy of itself leaping forward beside it; 2 Havana Brown slashing forward with the giant nail file, sparks of scraped metal; 3 Egyptian Mau leaping high into the air swinging the fly swatter upward; 4 Lykoi arching its back and hissing forward, a full moon glow behind its head; 5 Turkish Van whirling the bathtub plug chain overhead, a swirling water vortex forming ahead.
Row 2: 6 Japanese Bobtail tossing gold coins forward with the beckoning paw; 7 Selkirk Rex winding the sheep music box, little dreamy sheep-shaped cloud puffs drifting forward; 8 Devon Rex opening the jack-in-the-box toward the enemies, a spring toy bursting out; 9 American Curl blasting a strong gust from the hair dryer, its curled ears flapping; 10 white-and-grey-tabby shorthair flinging litter sand forward with the scoop.
Row 3: 11 golden British Shorthair unrolling the glowing orange heated blanket across the floor ahead; 12 Pixie-bob lunging forward with a big chomping bite and big paws spread; 13 mustache-pattern shorthair flipping the kibble bowl so kibble scatters forward like a shotgun burst; 14 Burmilla stamping a glowing paw-print mark forward with the rubber stamp; 15 Manx hopping like a bunny and throwing a sheet of bubble wrap forward.
Row 4: 16 Himalayan spinning and sweeping its huge fluffy tail in a wide arc; 17 Toyger blowing the whistle while two tiny striped kittens dash forward; 18 Snowshoe on tiptoe pushing a teacup and a potted plant off a shelf edge, objects falling ahead; 19 tiny Singapura banging the food bowl with the spoon, cartoon sound-wave rings spreading; 20 lion-cut cat roaring forward with its mane puffed up big.
```

## 🅳 시트 D: 새 스킬 아이콘 20개
- 비율 **5:4 가로** (정사각형 칸 5×4). 참고 이미지: **시트 A 결과** + 지금 아이콘 몇 개 (예: `world/icons`의 g-snack·g-tuna)

```
ONE single image, landscape 5:4, highest resolution: a precise even grid of 5 columns x 4 rows of equal SQUARE cells separated by straight pure white gutters, for game SKILL ICONS. Every cell has a plain flat light grey background (#DEDEDE), no shadows; each icon object centered, large, bold, readable at small size, fully inside its cell.
Art style: match the attached references: cute chibi sticker style, thick clean black outline, cel shading, vivid saturated colors, a small motion/effect accent in each icon. No cats' full bodies (only paws where noted), no text, no letters, no numbers, no watermark.

Row 1: 1 a purple shadow cat silhouette splitting off from a black cat silhouette, crescent moon; 2 a giant pink nail file crossed with three scratch marks; 3 a red fly swatter swatting a small winged bug, motion lines; 4 a howling hiss face mark in front of a full moon, spiky fear lines; 5 a rubber bathtub plug on a chain over a swirling blue whirlpool.
Row 2: 6 a beckoning lucky-cat paw with gold coins bursting out; 7 a sheep-shaped music box with music notes and a sleepy crescent; 8 an open jack-in-the-box with a spring and confetti; 9 a pink hair dryer blowing a strong wind gust with leaves; 10 a cat litter scoop throwing a sand cloud.
Row 3: 11 a rolled-out heated blanket glowing orange with heat waves; 12 a big polydactyl paw next to a cartoon bite mark (chomp crescent); 13 a tipped-over kibble bowl with kibble scattering in three directions; 14 a paw-print rubber stamp leaving a glowing red paw mark; 15 a sheet of bubble wrap with bubbles popping.
Row 4: 16 a huge fluffy white-and-orange tail sweeping in an arc with a swoosh; 17 a whistle with two tiny striped kitten paw prints dashing; 18 a teacup and a small potted plant falling off a shelf edge; 19 a food bowl and a spoon with sound-wave rings and a small alarm clock; 20 a lion mane burst with a golden upward arrow of growing power.
```
