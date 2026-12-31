"""
Slices the two Nano Banana 4x2 Kage sprite sheets into 16 transparent 256x256
PNG drawables (Android) and WebP assets (React Native / iOS).

Zero existing mascot images are modified.
"""
from collections import deque
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ARTIFACT_DIR = Path(r"C:/Users/acer/.gemini/antigravity/brain/630048eb-2f0f-4c47-bcc4-4fbe6e024918")
PEEK_SHEET = ARTIFACT_DIR / "neuroninja_peek_spritesheet_v3_1798703131543.jpg"
IDLE_SHEET = ARTIFACT_DIR / "neuroninja_clay_spritesheet_4x2_v2_1798703082475.jpg"

ANDROID_OUT = ROOT / "android/app/src/main/res/drawable-nodpi"
RN_OUT = ROOT / "assets/moscot-living"

SIZE = 256

PEEK_FRAMES = [
    # (row, col, name, align)
    (0, 0, "kage_peek_left", "left"),
    (0, 1, "kage_peek_left_eyes", "left"),
    (0, 2, "kage_peek_right", "right"),
    (0, 3, "kage_peek_right_eyes", "right"),
    (1, 0, "kage_peek_top_hang", "top"),
    (1, 1, "kage_peek_bottom", "bottom"),
    (1, 2, "kage_drag_lifted", "center"),
    (1, 3, "kage_hide_shy", "center"),
]

IDLE_FRAMES = [
    (0, 0, "kage_idle_neutral", "center"),
    (0, 1, "kage_idle_blink", "center"),
    (0, 2, "kage_look_left", "center"),
    (0, 3, "kage_look_right", "center"),
    (1, 0, "kage_wave", "center"),
    (1, 1, "kage_curious_tilt", "center"),
    (1, 2, "kage_sleepy", "center"),
    (1, 3, "kage_happy_bounce", "center"),
]


def remove_white_bg_floodfill(img: Image.Image, threshold: int = 236, soft: int = 18) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def is_bg_like(r: int, g: int, b: int) -> bool:
        return r >= threshold and g >= threshold and b >= threshold and max(r, g, b) - min(r, g, b) <= 18

    # Seed from all four borders
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_bg_like(r, g, b):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x]:
                r, g, b, _ = px[x, y]
                if is_bg_like(r, g, b):
                    visited[y][x] = True
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (255, 255, 255, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_bg_like(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Soft feather 1px edge next to transparency to prevent white jagged halos
    alpha_updates: list[tuple[int, int, int]] = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            near_bg = (
                px[x - 1, y][3] == 0
                or px[x + 1, y][3] == 0
                or px[x, y - 1][3] == 0
                or px[x, y + 1][3] == 0
            )
            if near_bg and r >= (threshold - soft) and g >= (threshold - soft) and b >= (threshold - soft):
                lum = (r + g + b) / 3.0
                fade = max(0.0, min(1.0, (255.0 - lum) / float(255 - (threshold - soft))))
                alpha_updates.append((x, y, int(a * fade)))

    for x, y, new_a in alpha_updates:
        r, g, b, _ = px[x, y]
        px[x, y] = (r, g, b, new_a)

    return rgba


def place_aligned(rgba: Image.Image, align: str) -> Image.Image:
    bbox = rgba.getbbox()
    if not bbox:
        return Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    crop = rgba.crop(bbox)
    cw, ch = crop.size

    pad = 8 if align == "center" else 4
    max_w = SIZE - pad * (2 if align == "center" else 1)
    max_h = SIZE - pad * (2 if align == "center" else 1)
    scale = min(max_w / cw, max_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    if align == "left":
        ox, oy = 0, (SIZE - nh) // 2
    elif align == "right":
        ox, oy = SIZE - nw, (SIZE - nh) // 2
    elif align == "top":
        ox, oy = (SIZE - nw) // 2, 0
    elif align == "bottom":
        ox, oy = (SIZE - nw) // 2, SIZE - nh
    else:
        ox, oy = (SIZE - nw) // 2, (SIZE - nh) // 2

    canvas.alpha_composite(resized, (ox, oy))
    return canvas


def process_sheet(path: Path, specs: list[tuple[int, int, str, str]]) -> int:
    sheet = Image.open(path).convert("RGBA")
    sw, sh = sheet.size
    cell_w = sw // 4
    cell_h = sh // 2
    count = 0
    for row, col, name, align in specs:
        x0 = col * cell_w
        y0 = row * cell_h
        x1 = (col + 1) * cell_w if col < 3 else sw
        y1 = (row + 1) * cell_h if row < 1 else sh
        cell = sheet.crop((x0, y0, x1, y1))
        cut = remove_white_bg_floodfill(cell)
        out = place_aligned(cut, align)
        out.save(ANDROID_OUT / f"{name}.png", format="PNG", optimize=True)
        out.save(RN_OUT / f"{name}.webp", format="WEBP", quality=92, method=4)
        count += 1
        print(f"Exported {name} ({align})")
    return count


def main() -> None:
    ANDROID_OUT.mkdir(parents=True, exist_ok=True)
    RN_OUT.mkdir(parents=True, exist_ok=True)
    total = 0
    total += process_sheet(PEEK_SHEET, PEEK_FRAMES)
    total += process_sheet(IDLE_SHEET, IDLE_FRAMES)
    print(f"Done! Exported {total} frames to:\n  Android: {ANDROID_OUT}\n  RN/iOS:  {RN_OUT}")


if __name__ == "__main__":
    main()
