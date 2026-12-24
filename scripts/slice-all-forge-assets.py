"""
Slices w1.png..w5.png (40 cozy weapons) and c1.png..c6.png (6 distinct 8-frame
cozy chest-opening animations) from the project root into lightweight,
flood-fill-transparent WebP assets for NeuroNinja Realm.
"""
import os
from collections import deque
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
WEAPONS_OUT = os.path.join(ROOT, "assets", "game", "cozy-weapons")
CHESTS_OUT = os.path.join(ROOT, "assets", "game", "cozy-chests", "tiers")

WEAPON_SHEETS = {
    "w1.png": [
        "w01_wooden_bokken",
        "w02_bamboo_staff",
        "w03_paper_fan",
        "w04_practice_kunai",
        "w05_iron_tanto",
        "w06_rope_shuriken",
        "w07_wooden_nunchaku",
        "w08_bamboo_blowdart",
    ],
    "w2.png": [
        "w09_steel_katana",
        "w10_sakura_wakizashi",
        "w11_jade_twin_daggers",
        "w12_azure_odachi",
        "w13_amber_naginata",
        "w14_frost_kunai_set",
        "w15_copper_kusarigama",
        "w16_velvet_scimitar",
    ],
    "w3.png": [
        "w17_stoneforge_hammer",
        "w18_jade_guardian_axe",
        "w19_golden_kanabo",
        "w20_iron_mengu_buckler",
        "w21_mossy_oak_shield",
        "w22_ember_pickaxe",
        "w23_cloud_steel_halberd",
        "w24_lotus_bell_mace",
    ],
    "w4.png": [
        "w25_matcha_spirit_staff",
        "w26_wind_war_fan",
        "w27_lantern_bow",
        "w28_moonbeam_crossbow",
        "w29_starlight_flute_blade",
        "w30_koi_banner_spear",
        "w31_foxfire_talisman",
        "w32_aurora_chakram",
    ],
    "w5.png": [
        "w33_sunfire_katana",
        "w34_shadow_eclipse_scythe",
        "w35_dragon_sovereign_glaive",
        "w36_void_shuriken_halo",
        "w37_phoenix_feather_fan",
        "w38_thunderbolt_twin_blades",
        "w39_celestial_lotus_hammer",
        "w40_akuma_crown_blade",
    ],
}

CHEST_SHEETS = {
    "c1.png": "bamboo",
    "c2.png": "sakura",
    "c3.png": "jade",
    "c4.png": "shadow",
    "c5.png": "sun",
    "c6.png": "mythic",
}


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

    # 1px soft anti-halo feather on white fringe pixels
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


def place_in_canvas(
    img: Image.Image, out_size: int, fill_ratio: float, align_bottom: bool
) -> Image.Image:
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
    by = (out_size - nh - int(out_size * 0.08)) if align_bottom else (out_size - nh) // 2
    canvas.paste(resized, (bx, by), resized)
    return canvas


def main():
    os.makedirs(WEAPONS_OUT, exist_ok=True)
    os.makedirs(CHESTS_OUT, exist_ok=True)

    total_bytes = 0
    total_files = 0

    # 1. Slice 40 weapons (w1-w5)
    for fname, names in WEAPON_SHEETS.items():
        path = os.path.join(ROOT, fname)
        if not os.path.exists(path):
            print(f"SKIP missing {path}")
            continue
        sheet = Image.open(path).convert("RGBA")
        sw, sh = sheet.size
        cw, ch = sw / 4, sh / 2
        px, py = cw * 0.02, ch * 0.02
        print(f"Weapons {fname} ({sw}x{sh})...")
        for idx, item_name in enumerate(names):
            col, row = idx % 4, idx // 4
            cell = sheet.crop((int(col * cw + px), int(row * ch + py), int((col + 1) * cw - px), int((row + 1) * ch - py)))
            # Downscale slightly before flood-fill for 4x speed while keeping crisp detail
            cell = cell.resize((360, 405), Image.Resampling.LANCZOS)
            clean = flood_fill_white_to_alpha(cell)
            final = place_in_canvas(clean, 192, 0.86, align_bottom=False)
            out_path = os.path.join(WEAPONS_OUT, f"{item_name}.webp")
            final.save(out_path, "WEBP", quality=88, method=4)
            total_bytes += os.path.getsize(out_path)
            total_files += 1

    # 2. Slice 6 chest animations x 8 frames = 48 frames (c1-c6)
    for fname, tier in CHEST_SHEETS.items():
        path = os.path.join(ROOT, fname)
        if not os.path.exists(path):
            print(f"SKIP missing {path}")
            continue
        tier_dir = os.path.join(CHESTS_OUT, tier)
        os.makedirs(tier_dir, exist_ok=True)
        sheet = Image.open(path).convert("RGBA")
        sw, sh = sheet.size
        cw, ch = sw / 4, sh / 2
        px, py = cw * 0.02, ch * 0.02
        print(f"Chest {fname} -> {tier} ({sw}x{sh})...")
        for idx in range(8):
            col, row = idx % 4, idx // 4
            cell = sheet.crop((int(col * cw + px), int(row * ch + py), int((col + 1) * cw - px), int((row + 1) * ch - py)))
            cell = cell.resize((400, 450), Image.Resampling.LANCZOS)
            clean = flood_fill_white_to_alpha(cell)
            final = place_in_canvas(clean, 280, 0.84, align_bottom=True)
            out_path = os.path.join(tier_dir, f"open_{idx + 1:02d}.webp")
            final.save(out_path, "WEBP", quality=86, method=4)
            total_bytes += os.path.getsize(out_path)
            total_files += 1

    print(f"DONE! Sliced {total_files} transparent WebP assets ({total_bytes / (1024 * 1024):.2f} MB total).")


if __name__ == "__main__":
    main()
