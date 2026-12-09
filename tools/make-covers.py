"""영어 제목 표지 만들기 (CrazyGames 표지 3종 + 공유 이미지)

    python3 tools/make-covers.py

글자 없는 키아트(docs/marketing/key-*.jpg)에 'Meow Meow Squad' 로고를 얹어
docs/marketing/en/ 에 저장한다. 폰트: tools/fonts/LilitaOne-Regular.ttf (SIL OFL)
CrazyGames 규칙: 제목 외 글자·테두리·아이콘 금지.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / 'tools/fonts/LilitaOne-Regular.ttf'
SRC_H = ROOT / 'docs/marketing/key-horizontal.jpg'
SRC_V = ROOT / 'docs/marketing/key-vertical.jpg'
OUT = ROOT / 'docs/marketing/en'

TOP = (255, 226, 92)      # 글자 위쪽 노랑
BOTTOM = (255, 150, 30)   # 아래쪽 주황
INK = (92, 40, 24)        # 진한 갈색 테두리
LINES = ['Meow Meow', 'Squad']


def logo(width: int) -> Image.Image:
    """가로 width 픽셀 안팎의 로고 (투명 배경)"""
    size = 400
    font = ImageFont.truetype(str(FONT), size)
    gap = int(size * -0.08)
    boxes = [font.getbbox(t) for t in LINES]
    lw = [b[2] - b[0] for b in boxes]
    lh = [b[3] - b[1] for b in boxes]
    pad = int(size * 0.35)
    W = max(lw) + pad * 2
    H = sum(lh) + gap + pad * 2
    text_mask = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(text_mask)
    y = pad
    pos = []
    for t, b, w, h in zip(LINES, boxes, lw, lh):
        x = (W - w) // 2 - b[0]
        pos.append((x, y - b[1]))
        d.text((x, y - b[1]), t, font=font, fill=255)
        y += h + gap
    # 두꺼운 갈색 테두리 + 바깥 흰 테두리 + 그림자
    def grow(mask: Image.Image, r: int) -> Image.Image:
        m = Image.new('L', mask.size, 0)
        dd = ImageDraw.Draw(m)
        for (x, yy), t in zip(pos, LINES):
            dd.text((x, yy), t, font=font, fill=255, stroke_width=r, stroke_fill=255)
        return m
    ink = grow(text_mask, int(size * 0.075))
    white = grow(text_mask, int(size * 0.13))
    shadow = white.filter(ImageFilter.GaussianBlur(size * 0.04))
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    sh = Image.new('RGBA', (W, H), (60, 20, 10, 150))
    out.paste(sh, (0, int(size * 0.05)), shadow)
    out.paste(Image.new('RGBA', (W, H), (255, 255, 255, 255)), (0, 0), white)
    out.paste(Image.new('RGBA', (W, H), INK + (255,)), (0, 0), ink)
    # 노랑→주황 그라데이션 글자
    grad = Image.new('RGBA', (W, H))
    gd = ImageDraw.Draw(grad)
    for yy in range(H):
        k = min(1, max(0, (yy - pad) / max(1, H - pad * 2)))
        gd.line([(0, yy), (W, yy)], fill=tuple(int(a + (b - a) * k) for a, b in zip(TOP, BOTTOM)) + (255,))
    out.paste(grad, (0, 0), text_mask)
    out = out.crop(out.getbbox())
    return out.resize((width, int(out.height * width / out.width)), Image.LANCZOS)


def fit(src: Image.Image, w: int, h: int, focus_y: float = 0.5, focus_x: float = 0.5) -> Image.Image:
    """비율 맞춰 꽉 채우고 잘라 내기"""
    s = max(w / src.width, h / src.height)
    im = src.resize((round(src.width * s), round(src.height * s)), Image.LANCZOS)
    x = int((im.width - w) * focus_x)
    y = int((im.height - h) * focus_y)
    return im.crop((x, y, x + w, y + h))


def compose(bg: Image.Image, logo_w: float, cy: float, cx: float = 0.5) -> Image.Image:
    im = bg.convert('RGBA')
    lg = logo(int(im.width * logo_w))
    x = min(im.width - lg.width, max(0, int(im.width * cx - lg.width / 2)))
    y = int(im.height * cy - lg.height / 2)
    im.alpha_composite(lg, (x, max(0, y)))
    return im.convert('RGB')


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    h = Image.open(SRC_H).convert('RGB')
    v = Image.open(SRC_V).convert('RGB')
    jobs = {
        # 키아트 v2. 왼쪽 위는 CrazyGames 라벨('New' 등) 자리라 로고를 비켜 둔다
        # (라벨 자리: 가로 약 33%x20%, 세로 41%x9%, 정사각 36%x19%)
        'cover-landscape-1920x1080.jpg': compose(fit(h, 1920, 1080, 0.5), 0.36, 0.16, 0.64),
        'cover-portrait-800x1200.jpg': compose(fit(v, 800, 1200, 0.5), 0.64, 0.175),
        'cover-square-800x800.jpg': compose(fit(v, 800, 800, 0.0), 0.60, 0.13, 0.67),
        'share-1200x630.jpg': compose(fit(h, 1200, 630, 0.5), 0.36, 0.17, 0.64),
    }
    for name, im in jobs.items():
        im.save(OUT / name, quality=90)
        print(OUT / name, im.size)


if __name__ == '__main__':
    main()
