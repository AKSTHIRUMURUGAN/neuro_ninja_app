import os
from collections import deque
from PIL import Image

ROOT = r"c:\Users\acer\Desktop\neuro_ninja"
SRC = os.path.join(ROOT, "assets", "game", "NEW", "01")
OUT = os.path.join(ROOT, "assets", "game", "v2")


def remove_panel_bg_floodfill(img: Image.Image, color_tol: int = 16) -> Image.Image:
    """
    Flood-fills from all 4 outer edges of a cropped cell to remove the panel
    background (solid or slightly gradient dark purple/indigo/brown) while
    preserving internal dark outlines & bright glows.
    """
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # Sample border median-ish color from corners
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    bg_r = sum(c[0] for c in corners) // 4
    bg_g = sum(c[1] for c in corners) // 4
    bg_b = sum(c[2] for c in corners) // 4

    def is_bg(r, g, b, a):
        if a < 30:
            return True
        # Close to corner bg OR very dark low-saturation background
        dist = abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b)
        if dist <= color_tol * 3:
            return True
        return False

    visited = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg(*px[x, y]):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and is_bg(*px[x, y]):
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                if is_bg(*px[nx, ny]):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    return rgba


def save_normalized(cell: Image.Image, out_path: str, target_size: int = 192, bottom_align: bool = True, strip_bg: bool = True):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    processed = remove_panel_bg_floodfill(cell) if strip_bg else cell.convert("RGBA")
    bbox = processed.getbbox()
    if not bbox:
        processed = cell.convert("RGBA")
        bbox = processed.getbbox()
    cropped = processed.crop(bbox) if bbox else processed

    cw, ch = cropped.size
    max_dim = int(target_size * 0.88)
    scale = min(max_dim / max(1, cw), max_dim / max(1, ch))
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    x = (target_size - nw) // 2
    y = (target_size - nh - int(target_size * 0.05)) if bottom_align else (target_size - nh) // 2
    canvas.paste(resized, (x, y), resized)
    canvas.save(out_path)


def slice_strip(sheet: Image.Image, box: tuple, cols: int, out_dir: str, prefix: str = "frame", target_size: int = 192, bottom_align: bool = True, inset: int = 6):
    x1, y1, x2, y2 = box
    panel = sheet.crop((x1 + inset, y1 + inset, x2 - inset, y2 - inset))
    pw, ph = panel.size
    cell_w = pw / cols
    for i in range(cols):
        cx1 = int(round(i * cell_w))
        cx2 = int(round((i + 1) * cell_w))
        cell = panel.crop((cx1, 0, cx2, ph))
        save_normalized(cell, os.path.join(out_dir, f"{prefix}_{i:02d}.png"), target_size=target_size, bottom_align=bottom_align)


def main():
    # 1. Demon King Boss Animation Sheet (1536x1024)
    dk = Image.open(os.path.join(SRC, "Demon King Boss Animation Sheet.png"))
    dk_dir = os.path.join(OUT, "enemies", "demon_king")
    # Master portrait (left, full horns)
    save_normalized(dk.crop((170, 18, 565, 565)), os.path.join(dk_dir, "demon_king_master.png"), target_size=256, bottom_align=True, strip_bg=False)
    # Faces (top right 4 portraits)
    slice_strip(dk, (615, 55, 1510, 265), 4, os.path.join(dk_dir, "faces"), prefix="face", target_size=192, bottom_align=False, inset=8)
    # Idle (4 frames)
    slice_strip(dk, (570, 340, 995, 555), 4, os.path.join(dk_dir, "idle"), target_size=224, bottom_align=True)
    # Walk (6 frames)
    slice_strip(dk, (1015, 340, 1515, 555), 6, os.path.join(dk_dir, "walk"), target_size=224, bottom_align=True)
    # Attack (6 frames)
    slice_strip(dk, (25, 605, 845, 800), 6, os.path.join(dk_dir, "attack"), target_size=224, bottom_align=True)
    # Special Skill - Apocalypse (8 frames)
    slice_strip(dk, (870, 595, 1515, 800), 8, os.path.join(dk_dir, "special"), target_size=224, bottom_align=True)
    # Hit Reaction (6 frames)
    slice_strip(dk, (25, 845, 650, 995), 6, os.path.join(dk_dir, "hit"), target_size=224, bottom_align=True)
    # Defeat (8 frames)
    slice_strip(dk, (680, 845, 1515, 995), 8, os.path.join(dk_dir, "defeat"), target_size=224, bottom_align=True)

    # 2. Shadow Beast Boss Character Sheet (1536x1024)
    sb = Image.open(os.path.join(SRC, "Shadow Beast Boss Character Sheet.png"))
    sb_dir = os.path.join(OUT, "enemies", "shadow_beast")
    save_normalized(sb.crop((15, 175, 455, 565)), os.path.join(sb_dir, "shadow_beast_master.png"), target_size=256, bottom_align=True)
    slice_strip(sb, (515, 45, 1390, 265), 4, os.path.join(sb_dir, "faces"), prefix="face", target_size=192, bottom_align=False, inset=8)
    slice_strip(sb, (470, 355, 1495, 555), 4, os.path.join(sb_dir, "idle"), target_size=224, bottom_align=True)
    slice_strip(sb, (20, 610, 965, 800), 6, os.path.join(sb_dir, "attack"), target_size=224, bottom_align=True)
    slice_strip(sb, (985, 610, 1515, 800), 4, os.path.join(sb_dir, "hit"), target_size=224, bottom_align=True)
    slice_strip(sb, (20, 845, 815, 995), 5, os.path.join(sb_dir, "special"), target_size=224, bottom_align=True)
    slice_strip(sb, (845, 845, 1515, 995), 6, os.path.join(sb_dir, "defeat"), target_size=224, bottom_align=True)

    # 3. Legendary Weapon Collection (1536x1024)
    lw = Image.open(os.path.join(SRC, "NeuronNinja Legendary Weapon Collection.png"))
    lw_dir = os.path.join(OUT, "weapons", "legendary")
    # 8 weapon cards in 2 rows x 4 cols (below title banners)
    legendary_names = [
        ("dragon_katana", (28, 188, 368, 295)),
        ("frost_blade", (403, 188, 748, 295)),
        ("thunder_blade", (783, 188, 1128, 295)),
        ("shadow_blade", (1163, 188, 1508, 295)),
        ("phoenix_blade", (28, 448, 368, 555)),
        ("spirit_staff", (403, 448, 748, 555)),
        ("celestial_spear", (783, 448, 1128, 555)),
        ("void_scythe", (1163, 448, 1508, 555)),
    ]
    for name, box in legendary_names:
        save_normalized(lw.crop(box), os.path.join(lw_dir, f"wpn_{name}.png"), target_size=192, bottom_align=False)
    # Weapon Attack (6 frames) & Ultimate Slash (8 frames) & Auras (6) & Evolution (4)
    slice_strip(lw, (20, 695, 735, 825), 6, os.path.join(OUT, "characters", "ninja", "legendary_attack"), target_size=192, bottom_align=True)
    slice_strip(lw, (760, 695, 1515, 825), 8, os.path.join(OUT, "characters", "ninja", "ultimate_slash"), target_size=192, bottom_align=True)
    slice_strip(lw, (20, 865, 735, 1005), 6, os.path.join(OUT, "characters", "ninja", "auras"), prefix="aura", target_size=192, bottom_align=True)
    slice_strip(lw, (760, 885, 1275, 995), 4, os.path.join(lw_dir, "evolution"), prefix="lv", target_size=160, bottom_align=False)

    # 4. Core Weapon Collection Sheet (1536x1024)
    cw = Image.open(os.path.join(SRC, "NeuronNinja Weapon Collection Sheet.png"))
    cw_dir = os.path.join(OUT, "weapons", "core")
    core_names = [
        ("katana", (20, 145, 375, 265)),
        ("kunai", (395, 145, 755, 265)),
        ("shuriken", (775, 145, 1135, 265)),
        ("dual_blades", (1155, 145, 1515, 265)),
        ("bow_arrow", (20, 415, 375, 535)),
        ("ninja_chain", (395, 415, 755, 535)),
        ("magic_scroll", (775, 415, 1135, 535)),
        ("smoke_bomb", (1155, 415, 1515, 535)),
    ]
    for name, box in core_names:
        save_normalized(cw.crop(box), os.path.join(cw_dir, f"wpn_{name}.png"), target_size=192, bottom_align=False)
    slice_strip(cw, (20, 695, 735, 825), 6, os.path.join(OUT, "characters", "ninja", "katana_attack"), target_size=192, bottom_align=True)
    slice_strip(cw, (760, 695, 1515, 825), 6, os.path.join(OUT, "characters", "ninja", "kunai_throw"), target_size=192, bottom_align=True)
    slice_strip(cw, (20, 865, 650, 1005), 6, os.path.join(OUT, "characters", "ninja", "shuriken_throw"), target_size=192, bottom_align=True)
    slice_strip(cw, (680, 865, 1515, 1005), 8, os.path.join(OUT, "characters", "ninja", "dual_blade_combo"), target_size=192, bottom_align=True)

    # 5. Treasure Chest Collection (1536x1024)
    tc = Image.open(os.path.join(SRC, "NeuronNinja Treasure Chest Collection.png"))
    tc_dir = os.path.join(OUT, "chests", "new")
    chest_tiers = [
        ("common", (32, 185, 298, 392)),
        ("rare", (332, 185, 598, 392)),
        ("epic", (632, 185, 898, 392)),
        ("legendary", (932, 185, 1198, 392)),
        ("mythical", (1232, 185, 1502, 392)),
    ]
    for tier, box in chest_tiers:
        save_normalized(tc.crop(box), os.path.join(tc_dir, f"chest_{tier}.png"), target_size=224, bottom_align=False)
    # Chest opening animation (4 frames)
    slice_strip(tc, (615, 480, 1510, 695), 4, os.path.join(tc_dir, "opening"), target_size=224, bottom_align=True)
    # Reward items (2 rows x 5 cols)
    reward_r1 = ["coins", "gems", "exp", "skill_scroll", "hp_potion"]
    reward_r2 = ["energy", "key", "star_shard", "crown", "random_card"]
    for idx, name in enumerate(reward_r1):
        x1 = 25 + idx * 112
        save_normalized(tc.crop((x1, 465, x1 + 108, 565)), os.path.join(OUT, "ui", "rewards", f"reward_{name}.png"), target_size=128, bottom_align=False)
    for idx, name in enumerate(reward_r2):
        x1 = 25 + idx * 112
        save_normalized(tc.crop((x1, 590, x1 + 108, 690)), os.path.join(OUT, "ui", "rewards", f"reward_{name}.png"), target_size=128, bottom_align=False)

    print("Sliced all NEW/01 assets into assets/game/v2/!")


if __name__ == "__main__":
    main()
