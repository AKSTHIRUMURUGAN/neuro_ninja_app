"""
Slices b1.png..b7.png (7 Cozy Daily Bosses) and t1.png..t3.png (3 Cozy Weekly
Raid Titans) into 80 lightweight bottom-aligned transparent WebP frames:
  assets/game/cozy-bosses/<id>/frame_01..08.webp
"""
import os
from collections import deque
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DOWNLOADS = os.path.join(os.environ.get("USERPROFILE", ""), "Downloads")
OUT_ROOT = os.path.join(ROOT, "assets", "game", "cozy-bosses")

BOSS_SHEETS = {
    "b1.png": "scroll_slime",
    "b2.png": "snooze_moth",
    "b3.png": "snack_goblin",
    "b4.png": "tab_gremlin",
    "b5.png": "worry_cloud",
    "b6.png": "delay_snail",
    "b7.png": "burnout_ember",
    "t1.png": "doomscroll_hydra",
    "t2.png": "clockwork_golem",
    "t3.png": "akuma_emperor",
}


def find_sheet(fname: str) -> str | None:
    p1 = os.path.join(ROOT, fname)
    if os.path.exists(p1):
        return p1
    p2 = os.path.join(DOWNLOADS, fname)
    if os.path.exists(p2):
        return p2
    return None


def flood_fill_white_to_alpha(img: Image.Image, threshold: int = 235) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = [[False] * w for _ in range(h)]
    q = deque()

    def is_bg(r, g, b, a):
        return a < 10 or (r >= threshold and g >= threshold and b >= threshold)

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

    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r > 218 and g > 218 and b > 218:
                if (
                    px[x - 1, y][3] == 0
                    or px[x + 1, y][3] == 0
                    or px[x, y - 1][3] == 0
                    or px[x, y + 1][3] == 0
                ):
                    px[x, y] = (r, g, b, 85)
    return rgba


def place_bottom_center(img: Image.Image, out_size: int = 260, fill_ratio: float = 0.85) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return Image.new("RGBA", (out_size, out_size), (0, 0, 0, 0))
    cropped = img.crop(bbox)
    cw, ch = cropped.size
    max_dim = int(out_size * fill_ratio)
    scale = min(max_dim / max(cw, 1), max_dim / max(ch, 1))
    nw, nh = max(1, int(cw * scale)), max(1, int(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (out_size, out_size), (0, 0, 0, 0))
    bx = (out_size - nw) // 2
    by = out_size - nh - int(out_size * 0.06)
    canvas.paste(resized, (bx, by), resized)
    return canvas


def main():
    os.makedirs(OUT_ROOT, exist_ok=True)
    total_bytes = 0
    total_files = 0

    for fname, boss_id in BOSS_SHEETS.items():
        path = find_sheet(fname)
        if not path:
            print(f"MISSING {fname}")
            continue
        boss_dir = os.path.join(OUT_ROOT, boss_id)
        os.makedirs(boss_dir, exist_ok=True)
        sheet = Image.open(path).convert("RGBA")
        sw, sh = sheet.size
        cw, ch = sw / 4, sh / 2
        px, py = cw * 0.02, ch * 0.02
        print(f"Slicing {fname} -> {boss_id} ({sw}x{sh})...")
        for idx in range(8):
            col, row = idx % 4, idx // 4
            cell = sheet.crop((int(col * cw + px), int(row * ch + py), int((col + 1) * cw - px), int((row + 1) * ch - py)))
            cell = cell.resize((380, 428), Image.Resampling.LANCZOS)
            clean = flood_fill_white_to_alpha(cell)
            final = place_bottom_center(clean, 260, 0.85)
            out_path = os.path.join(boss_dir, f"frame_{idx + 1:02d}.webp")
            final.save(out_path, "WEBP", quality=86, method=4)
            total_bytes += os.path.getsize(out_path)
            total_files += 1

    print(f"DONE! Sliced {total_files} cozy boss WebP frames ({total_bytes / (1024 * 1024):.2f} MB total).")


if __name__ == "__main__":
    main()
