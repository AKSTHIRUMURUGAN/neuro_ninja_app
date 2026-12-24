"""
Slices the two cozy 4x2 (8-in-1) Forge & Chest sprite sheets into clean,
flood-fill-transparent WebP assets for NeuroNinja Realm.

Usage:
  python scripts/slice-cozy-chests.py <sheet_a_icons_path> <sheet_b_anim_path>
"""
import sys
import os
from collections import deque
from PIL import Image

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "assets", "game", "cozy-chests")
os.makedirs(OUT_DIR, exist_ok=True)

ICON_NAMES = [
    "chest_bamboo.webp",
    "chest_jade.webp",
    "chest_shadow.webp",
    "chest_mythic.webp",
    "forge_anvil.webp",
    "forge_hammer.webp",
    "forge_stone.webp",
    "soul_shard.webp",
]

ANIM_NAMES = [f"chest_open_{i:02d}.webp" for i in range(1, 9)]


def flood_fill_white_to_alpha(img: Image.Image, threshold: int = 236) -> Image.Image:
    """Edge flood-fill removes outer white/near-white background while keeping interior highlights."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = [[False] * w for _ in range(h)]
    q = deque()

    def is_bg(r, g, b, a):
        if a < 10:
            return True
        return r >= threshold and g >= threshold and b >= threshold

    for x in range(w):
        for y in (0, h - 1):
            if not visited[y][x] and is_bg(*px[x, y]):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and is_bg(*px[x, y]):
                visited[y][x] = True
                q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                if is_bg(*px[nx, ny]):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Soft feather 1px fringe around transparent boundary to avoid white halo
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r > 220 and g > 220 and b > 220:
                neighbors_clear = (
                    px[x - 1, y][3] == 0
                    or px[x + 1, y][3] == 0
                    or px[x, y - 1][3] == 0
                    or px[x, y + 1][3] == 0
                )
                if neighbors_clear:
                    px[x, y] = (r, g, b, 90)

    return rgba


def trim_and_center(img: Image.Image, target_size: int, fill_ratio: float = 0.84) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    cropped = img.crop(bbox)
    cw, ch = cropped.size
    max_dim = int(target_size * fill_ratio)
    scale = min(max_dim / max(cw, 1), max_dim / max(ch, 1))
    nw, nh = max(1, int(cw * scale)), max(1, int(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    canvas.paste(resized, ((target_size - nw) // 2, (target_size - nh) // 2), resized)
    return canvas


def slice_grid(sheet_path: str, names: list[str], out_size: int, fill_ratio: float, align_bottom: bool = False):
    sheet = Image.open(sheet_path).convert("RGBA")
    sw, sh = sheet.size
    cols, rows = 4, 2
    cell_w = sw / cols
    cell_h = sh / rows
    pad_x = cell_w * 0.03
    pad_y = cell_h * 0.03

    print(f"Slicing {sheet_path} ({sw}x{sh}) -> {len(names)} assets at {out_size}px")
    for idx, name in enumerate(names):
        col = idx % cols
        row = idx // cols
        x0 = int(col * cell_w + pad_x)
        y0 = int(row * cell_h + pad_y)
        x1 = int((col + 1) * cell_w - pad_x)
        y1 = int((row + 1) * cell_h - pad_y)
        cell = sheet.crop((x0, y0, x1, y1))
        clean = flood_fill_white_to_alpha(cell)
        if align_bottom:
            # Keep animation frames anchored smoothly to bottom center so lid pops UP without jitter
            bbox = clean.getbbox()
            if bbox:
                cropped = clean.crop(bbox)
                cw, ch = cropped.size
                max_dim = int(out_size * fill_ratio)
                scale = min(max_dim / max(cw, 1), max_dim / max(ch, 1))
                nw, nh = max(1, int(cw * scale)), max(1, int(ch * scale))
                resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
                canvas = Image.new("RGBA", (out_size, out_size), (0, 0, 0, 0))
                bx = (out_size - nw) // 2
                by = out_size - nh - int(out_size * 0.08)
                canvas.paste(resized, (bx, by), resized)
                final = canvas
            else:
                final = Image.new("RGBA", (out_size, out_size), (0, 0, 0, 0))
        else:
            final = trim_and_center(clean, out_size, fill_ratio)

        out_path = os.path.join(OUT_DIR, name)
        final.save(out_path, "WEBP", quality=90, method=6)
        size_kb = os.path.getsize(out_path) / 1024
        print(f"  -> {name} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("Usage: python scripts/slice-cozy-chests.py <icons_sheet> <anim_sheet>")
        sys.exit(1)
    slice_grid(sys.argv[1], ICON_NAMES, out_size=256, fill_ratio=0.86, align_bottom=False)
    slice_grid(sys.argv[2], ANIM_NAMES, out_size=320, fill_ratio=0.84, align_bottom=True)
    print(f"Done! All 16 transparent WebP assets saved to {OUT_DIR}")
