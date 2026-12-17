import os
import math
from collections import deque
from pathlib import Path
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "assets" / "icon"
GRID_DIR = ROOT / "assets" / "icon-grid"
DETAIL_DIR = ROOT / "assets" / "icon-detail"


def color_dist(c1, c2):
    return math.sqrt(
        (c1[0] - c2[0]) ** 2 + (c1[1] - c2[1]) ** 2 + (c1[2] - c2[2]) ** 2
    )


def remove_solid_bg_if_opaque(img: Image.Image, tolerance: float = 34.0) -> Image.Image:
    """
    If corners are opaque and uniform-ish, flood-fill from image edges to turn
    the studio backdrop into true alpha transparency with soft edge feathering.
    """
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    corners = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    corner_alphas = [px[x, y][3] for x, y in corners]
    # Already transparent background -> keep original alpha
    if min(corner_alphas) < 20:
        return rgba

    # Sample average corner color
    bg_samples = [px[x, y][:3] for x, y in corners]
    avg_bg = tuple(sum(c[i] for c in bg_samples) // 4 for i in range(3))

    # Verify corners are reasonably similar to each other
    if max(color_dist(c, avg_bg) for c in bg_samples) > 45:
        return rgba

    visited = bytearray(w * h)
    mask = bytearray(w * h)
    q = deque()

    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if not visited[idx] and color_dist(px[x, y][:3], avg_bg) <= tolerance:
                visited[idx] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx] and color_dist(px[x, y][:3], avg_bg) <= tolerance:
                visited[idx] = 1
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        mask[cy * w + cx] = 255
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if not visited[nidx]:
                    if color_dist(px[nx, ny][:3], avg_bg) <= tolerance:
                        visited[nidx] = 1
                        q.append((nx, ny))

    # Build alpha channel: 0 where background mask=255, 255 otherwise, then lightly feather
    alpha = Image.frombytes("L", (w, h), bytes(255 - m for m in mask))
    alpha = alpha.filter(ImageFilter.GaussianBlur(radius=0.8))
    r, g, b, orig_a = rgba.split()
    # Combine with original alpha
    merged_a = Image.composite(alpha, Image.new("L", (w, h), 0), orig_a)
    rgba.putalpha(merged_a)
    return rgba


def save_webp_under_limit(img: Image.Image, out_path: Path, max_size: int, max_kb: float, start_q: int = 80):
    resized = img.copy()
    resized.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    # Center on exact square canvas so 84x84 layout never shifts aspect ratio
    canvas = Image.new("RGBA", (max_size, max_size), (0, 0, 0, 0))
    ox = (max_size - resized.width) // 2
    oy = (max_size - resized.height) // 2
    canvas.paste(resized, (ox, oy), resized)

    for q in (start_q, 76, 72, 68, 60):
        canvas.save(out_path, "WEBP", quality=q, method=6, lossless=False)
        size_kb = out_path.stat().st_size / 1024.0
        if size_kb <= max_kb or q == 60:
            return size_kb, q
    return out_path.stat().st_size / 1024.0, start_q


def main():
    GRID_DIR.mkdir(parents=True, exist_ok=True)
    DETAIL_DIR.mkdir(parents=True, exist_ok=True)

    pngs = sorted(SRC_DIR.glob("*.png"))
    if not pngs:
        print("NO_PNGS_FOUND")
        return

    before_bytes = sum(p.stat().st_size for p in pngs)
    grid_bytes = 0
    detail_bytes = 0
    max_grid_kb = 0.0

    for p in pngs:
        stem = p.stem
        with Image.open(p) as im:
            im_rgba = im.convert("RGBA")
            im_rgba.thumbnail((512, 512), Image.Resampling.LANCZOS)
            clean = remove_solid_bg_if_opaque(im_rgba)
            g_out = GRID_DIR / f"{stem}.webp"
            d_out = DETAIL_DIR / f"{stem}.webp"
            g_kb, g_q = save_webp_under_limit(clean, g_out, 256, 39.5, start_q=80)
            d_kb, _ = save_webp_under_limit(clean, d_out, 512, 120.0, start_q=82)
            grid_bytes += g_out.stat().st_size
            detail_bytes += d_out.stat().st_size
            if g_kb > max_grid_kb:
                max_grid_kb = g_kb
            print(f"{stem}: grid={g_kb:.1f}KB (q={g_q}) detail={d_kb:.1f}KB", flush=True)

    print("---")
    print(f"COUNT:{len(pngs)}")
    print(f"BEFORE_PNG_MB:{before_bytes / (1024 * 1024):.2f}")
    print(f"AFTER_GRID_WEBP_KB:{grid_bytes / 1024:.1f} ({grid_bytes / (1024 * 1024):.2f} MB) MAX_ICON_KB:{max_grid_kb:.1f}")
    print(f"AFTER_DETAIL_WEBP_KB:{detail_bytes / 1024:.1f} ({detail_bytes / (1024 * 1024):.2f} MB)")


if __name__ == "__main__":
    main()
