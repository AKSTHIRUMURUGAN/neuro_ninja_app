import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import scripts.slice_game_assets as sga

sga.SRC_DIR = "assets/game/NEW/28"
sga.OUT_DIR = "assets/game/v2"

def main():
    print("Slicing assets/game/NEW/28/ into assets/game/v2/...")
    sga.slice_grid_animation("Ninja Energy Attack Sprite Sheet.png", "characters/ninja/energy_attack", 2, 4, target_size=192, bottom_align=True)
    sga.slice_grid_animation("Ninja Jump Attack Sprite Sheet.png", "characters/ninja/jump_attack", 2, 4, target_size=192, bottom_align=True)
    sga.slice_grid_animation("Ninja Knockback Animation Sprite Sheet.png", "characters/ninja/knockback", 2, 4, target_size=192, bottom_align=True)
    sga.slice_grid_animation("Pixel Ninja Shadow Dash Sprite Sheet.png", "characters/ninja/shadow_dash", 2, 4, target_size=192, bottom_align=True)
    sga.slice_grid_animation("Purple Ninja Hero Emoji Set.png", "emojis", 2, 4, target_size=192, bottom_align=False)
    print("Done slicing NEW/28 assets!")

if __name__ == "__main__":
    main()
