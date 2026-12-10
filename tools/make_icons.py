"""Gera os ícones PNG da extensão (16, 32, 48, 128) sem dependências: um e-mail descendo para uma caixa de arquivo.
Uso: python tools/make_icons.py  -> icons/icon-<n>.png
"""
import pathlib, struct, zlib

TEAL = (15, 92, 77, 255)
TEAL_DARK = (9, 61, 51, 255)
WHITE = (255, 255, 255, 255)
AMBER = (242, 179, 61, 255)


def rrect(x0, y0, x1, y1, r):
    def f(x, y):
        if not (x0 <= x <= x1 and y0 <= y <= y1):
            return False
        cx = min(max(x, x0 + r), x1 - r)
        cy = min(max(y, y0 + r), y1 - r)
        return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
    return f


def poly(pts):
    def f(x, y):
        inside = False
        n = len(pts)
        for i in range(n):
            (xa, ya), (xb, yb) = pts[i], pts[(i + 1) % n]
            if (ya > y) != (yb > y) and x < (xb - xa) * (y - ya) / (yb - ya) + xa:
                inside = not inside
        return inside
    return f


def line(xa, ya, xb, yb, w):
    def f(x, y):
        dx, dy = xb - xa, yb - ya
        t = max(0.0, min(1.0, ((x - xa) * dx + (y - ya) * dy) / (dx * dx + dy * dy)))
        px, py = xa + t * dx, ya + t * dy
        return (x - px) ** 2 + (y - py) ** 2 <= (w / 2) ** 2
    return f


# Desenho em coordenadas 0..128
LAYERS = [
    (rrect(4, 4, 124, 124, 26), TEAL),                       # fundo
    (rrect(32, 12, 96, 52, 5), WHITE),                       # envelope
    (line(35, 16, 64, 36, 5), TEAL),                         # aba do envelope
    (line(93, 16, 64, 36, 5), TEAL),
    (rrect(58, 40, 70, 58, 2), AMBER),                       # seta (haste)
    (poly([(48, 56), (80, 56), (64, 72)]), AMBER),           # seta (ponta)
    (rrect(20, 70, 108, 84, 4), WHITE),                      # tampa da caixa
    (rrect(26, 86, 102, 116, 5), WHITE),                     # corpo da caixa
    (rrect(50, 94, 78, 101, 3.5), TEAL_DARK),                # puxador
]


def render(size, ss=4):
    scale = 128 / size
    rows = []
    for py in range(size):
        row = bytearray([0])
        for px in range(size):
            acc = [0.0, 0.0, 0.0, 0.0]
            for sy in range(ss):
                for sx in range(ss):
                    x = (px + (sx + 0.5) / ss) * scale
                    y = (py + (sy + 0.5) / ss) * scale
                    c = (0, 0, 0, 0)
                    for shape, color in LAYERS:
                        if shape(x, y):
                            c = color
                    a = c[3] / 255
                    acc[0] += c[0] * a; acc[1] += c[1] * a; acc[2] += c[2] * a; acc[3] += a
            n = ss * ss
            alpha = acc[3] / n
            if alpha > 0:
                row += bytes([round(acc[0] / acc[3]), round(acc[1] / acc[3]), round(acc[2] / acc[3]), round(alpha * 255)])
            else:
                row += b"\0\0\0\0"
        rows.append(bytes(row))
    return rows


def png(path, size):
    raw = b"".join(render(size))
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    data = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))
    path.write_bytes(data)


if __name__ == "__main__":
    out = pathlib.Path(__file__).resolve().parent.parent / "icons"
    out.mkdir(exist_ok=True)
    for s in (16, 32, 48, 128):
        png(out / f"icon-{s}.png", s)
        print("ok", s)
