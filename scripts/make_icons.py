# アイコンを作る（紅の地に、白い丸とチェック）。python3 scripts/make_icons.py
from PIL import Image, ImageDraw
def icon(size, pad):
    im = Image.new("RGB", (size, size), "#1d1a24"); d = ImageDraw.Draw(im)
    s = size; p = int(s * pad)
    d.rounded_rectangle([p, p, s - p, s - p], radius=int(s * 0.18), fill="#b8323c")
    c = s / 2; r = s * (0.5 - pad) * 0.62
    d.ellipse([c - r, c - r, c + r, c + r], outline="#f6efe4", width=max(2, int(s * 0.035)))
    w = max(3, int(s * 0.06))
    d.line([(c - r * 0.5, c + r * 0.02), (c - r * 0.1, c + r * 0.4), (c + r * 0.55, c - r * 0.38)], fill="#f6efe4", width=w, joint="curve")
    return im
icon(192, 0.04).save("public/icons/icon-192.png")
icon(512, 0.04).save("public/icons/icon-512.png")
icon(512, 0.14).save("public/icons/icon-maskable-512.png")
