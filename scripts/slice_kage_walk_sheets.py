"""
Slices existing transparent 6-frame clay Kage walk sheets (kage_walk_right.webp
and kage_walk_left.webp) into 12 Android drawable-nodpi PNG frames with
normalized bottom foot baselines so Kage walks smoothly with zero jitter.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SHEETS_DIR = ROOT / "assets/moscot-sheets"
ANDROID_OUT = ROOT / "android/app/src/main/res/drawable-nodpi"

SIZE = 256
BOTTOM_PAD = 10
MAX_HEIGHT = SIZE - 24


def slice_walk_sheet(filename: str, prefix: str, frame_count: int = 6) -> None:
    path = SHEETS_DIR / filename
    sheet = Image.open(path).convert("RGBA")
    sw, sh = sheet.size
    cell_w = sw / frame_count

    crops: list[Image.Image] = []
    max_h = 1
    max_w = 1
    for i in range(frame_count):
        x0 = int(round(i * cell_w))
        x1 = int(round((i + 1) * cell_w)) if i < frame_count - 1 else sw
        cell = sheet.crop((x0, 0, x1, sh))
        bbox = cell.getbbox()
        if not bbox:
            crops.append(Image.new("RGBA", (1, 1), (0, 0, 0, 0)))
            continue
        c = cell.crop(bbox)
        crops.append(c)
        max_h = max(max_h, c.height)
        max_w = max(max_w, c.width)

    # Use one uniform scale across all 6 frames so stride bobbing stays natural
    scale = min(MAX_HEIGHT / max_h, (SIZE - 16) / max_w)

    for i, c in enumerate(crops):
        nw = max(1, int(round(c.width * scale)))
        nh = max(1, int(round(c.height * scale)))
        resized = c.resize((nw, nh), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
        ox = (SIZE - nw) // 2
        oy = SIZE - BOTTOM_PAD - nh  # Aligned bottom foot baseline
        canvas.alpha_composite(resized, (ox, oy))
        out_path = ANDROID_OUT / f"{prefix}_{i}.png"
        canvas.save(out_path, format="PNG", optimize=True)
        print(f"Exported {out_path.name} ({nw}x{nh}, oy={oy})")


def main() -> None:
    ANDROID_OUT.mkdir(parents=True, exist_ok=True)
    slice_walk_sheet("kage_walk_right.webp", "kage_walk_right", 6)
    slice_walk_sheet("kage_walk_left.webp", "kage_walk_left", 6)
    print("Done! Exported 12 aligned Kage walk frames.")


if __name__ == "__main__":
    main()
