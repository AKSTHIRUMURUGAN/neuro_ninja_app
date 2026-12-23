"""
Pro AI background removal, edge polish, and clip-normalized WebP sprite-strip slicer
for NeuroNinja Cozy Chess.

Uses local, free, MIT-licensed `rembg` (`birefnet-general` or `isnet-anime`) paired with
OpenCV/NumPy post-processing:
  - Internal hole filling (protects white/ivory armor, crowns, highlights)
  - Connected-component noise cleanup (removes isolated dust/specks)
  - 1px anti-aliased alpha feather on edges only
  - RGB foreground color decontamination (kills cream halo on dark chess squares)
  - Clip-wide anchor & scale normalization (zero frame-to-frame jitter)
  - High-res crop directly from original 2688x1512 sheets into crisp 128x128 WebP strips

Usage:
  python scripts/slice-chess-anims.py --pilot               # A/B test 4 pilot sheets (QA)
  python scripts/slice-chess-anims.py --model isnet-anime   # Alternate stylized model
  python scripts/slice-chess-anims.py --resume              # Skip already-processed strips
  python scripts/slice-chess-anims.py                       # Full 240-sheet batch
"""

import argparse
import os
import sys
import time
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

ROOT = r'c:\Users\acer\Desktop\neuro_ninja\chess'
OUT_DIR = r'c:\Users\acer\Desktop\neuro_ninja\assets\chess-anims'
META_OUT = r'c:\Users\acer\Desktop\neuro_ninja\src\constants\chess-anims.ts'
PILOT_OUT = r'c:\Users\acer\Desktop\neuro_ninja\scripts\chess-bg-pilot'

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(os.path.dirname(META_OUT), exist_ok=True)

PIECE_CODE = {'king': 'k', 'queen': 'q', 'rook': 'r', 'bishop': 'b', 'knight': 'n', 'pawn': 'p'}
SIDE_CODE = {'white': 'w', 'black': 'b'}
ACTIONS = ['attack', 'capture', 'defend', 'die', 'hurt', 'idle', 'jump', 'run', 'victory', 'walk']

DETECT_W, DETECT_H = 672, 378
FRAME_SIZE = 128
INNER_MAX = FRAME_SIZE - 12
BASELINE_PAD = 6

PILOT_KEYS = {
    'w_k_idle_front',
    'w_k_hurt_front',
    'b_q_attack_back',
    'b_k_hurt_front',
}


def normalize_name(fname: str):
    if fname.startswith('Gemini_Generated_Image_'):
        return None
    stem = os.path.splitext(fname)[0]
    for pref in ('wk_', 'bk_'):
        if stem.startswith(pref):
            stem = stem[len(pref):]
    view = 'back' if stem.endswith('_b') else 'front'
    if view == 'back':
        stem = stem[:-2]
    aliases = {'defence': 'defend', 'still': 'idle', 'kill': 'die'}
    action = aliases.get(stem, stem)
    if action not in ACTIONS:
        return None
    return action, view


def spans(cnt, thr=3, gap=6):
    idx = [i for i, v in enumerate(cnt) if v > thr]
    if not idx:
        return []
    out = []
    s = p = idx[0]
    for i in idx[1:]:
        if i - p > gap:
            if p - s >= 12:
                out.append((s, p))
            s = i
        p = i
    if p - s >= 12:
        out.append((s, p))
    return out


def detect_cells_alpha(rgba_sheet: Image.Image, expected_per_row=None):
    """Detect exact sprite bounding boxes from the clean AI-matted ALPHA channel (zero shadow noise)."""
    ow, oh = rgba_sheet.size
    alpha = np.array(rgba_sheet.getchannel('A'))
    fg = alpha > 25

    row_cnt = fg.sum(axis=1)
    r_spans = spans(row_cnt, thr=2, gap=12)
    if not r_spans:
        return [(0, 0, ow, oh)]

    cells = []
    for y0, y1 in r_spans:
        col_cnt = fg[y0:y1 + 1, :].sum(axis=0)
        c_spans = spans(col_cnt, thr=2, gap=8)

        # Merge tiny satellite spans (e.g. floating wand tip / spark) into nearest neighbor
        merged = []
        min_body_w = max(40, int(ow * 0.055))
        for sp in c_spans:
            if merged and (sp[1] - sp[0] < min_body_w) and (sp[0] - merged[-1][1] < int(ow * 0.08)):
                merged[-1] = (merged[-1][0], sp[1])
            else:
                merged.append(sp)
        c_spans = [sp for sp in merged if (sp[1] - sp[0]) >= min_body_w or len(merged) <= 5]

        target = expected_per_row
        if target is None and len(r_spans) == 2:
            target = 4 if len(c_spans) <= 4 else (4 if len(c_spans) > 6 else len(c_spans))
        if target is not None and len(c_spans) < target:
            for thr in (6, 12, 20, 32):
                cand = spans(col_cnt, thr=thr, gap=6)
                cand = [sp for sp in cand if (sp[1] - sp[0]) >= int(min_body_w * 0.65)]
                if len(cand) == target:
                    c_spans = cand
                    break
                if len(c_spans) < len(cand) <= target:
                    c_spans = cand

        for i, (x0, x1) in enumerate(c_spans):
            left_lim = (c_spans[i - 1][1] + x0) // 2 if i > 0 else 0
            right_lim = (x1 + c_spans[i + 1][0]) // 2 if i < len(c_spans) - 1 else ow - 1
            pad = 4
            cells.append((
                max(left_lim, x0 - pad),
                max(0, y0 - pad),
                min(right_lim + 1, x1 + pad + 1),
                min(oh, y1 + pad + 1),
            ))
    return cells


def matte_full_sheet(orig_im: Image.Image, session, rembg_remove) -> Image.Image:
    """Run rembg ONCE per sheet at 1024x576 (8x faster than per-frame!) + OpenCV polish."""
    work = orig_im.resize((1024, 576), Image.LANCZOS)
    cut = rembg_remove(work, session=session, post_process_mask=False)
    return polish_rgba(cut)


def polish_rgba(rgba_img: Image.Image) -> Image.Image:
    """
    OpenCV + NumPy edge polish:
      1. Drop tiny stray alpha speckles outside main character.
      2. Fill small fully-enclosed holes inside solid character parts (protects white armor).
      3. Gentle 1px anti-aliased feather on the alpha edge band only.
      4. RGB color decontamination to remove cream/white background fringe on dark squares.
    """
    arr = np.array(rgba_img.convert('RGBA'), dtype=np.uint8)
    rgb = arr[:, :, :3].astype(np.float32)
    alpha = arr[:, :, 3]

    # 1. Remove isolated noise components (< 18px on cell scale)
    fg_bin = (alpha > 25).astype(np.uint8)
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(fg_bin, connectivity=8)
    if num_labels > 1:
        areas = stats[1:, cv2.CC_STAT_AREA]
        max_area = int(areas.max()) if len(areas) else 0
        min_keep = max(24, int(max_area * 0.004))
        keep = np.zeros_like(fg_bin)
        for lbl in range(1, num_labels):
            if stats[lbl, cv2.CC_STAT_AREA] >= min_keep:
                keep[labels == lbl] = 1
        alpha = np.where(keep == 1, alpha, 0).astype(np.uint8)

    # 2. Fill small enclosed interior holes (keeps big gaps like between legs open)
    solid = (alpha > 200).astype(np.uint8)
    inv = (1 - solid).astype(np.uint8)
    h, w = inv.shape
    num_h, h_labels, h_stats, _ = cv2.connectedComponentsWithStats(inv, connectivity=4)
    hole_cap = max(80, int(h * w * 0.015))
    for lbl in range(1, num_h):
        x = h_stats[lbl, cv2.CC_STAT_LEFT]
        y = h_stats[lbl, cv2.CC_STAT_TOP]
        bw = h_stats[lbl, cv2.CC_STAT_WIDTH]
        bh = h_stats[lbl, cv2.CC_STAT_HEIGHT]
        area = h_stats[lbl, cv2.CC_STAT_AREA]
        touches_border = (x == 0 or y == 0 or x + bw >= w or y + bh >= h)
        if not touches_border and area <= hole_cap:
            alpha[h_labels == lbl] = 255

    # 2b. Firm up semi-transparent interior confidence so dresses/hair never go ghostly
    alpha = np.where(alpha >= 165, 255, alpha).astype(np.uint8)
    alpha = np.where(alpha <= 18, 0, alpha).astype(np.uint8)

    # 3. Gentle 1px anti-aliased feather on the alpha edge band ONLY
    kernel = np.ones((3, 3), np.uint8)
    dilated = cv2.dilate(alpha, kernel, iterations=1)
    eroded = cv2.erode(alpha, kernel, iterations=1)
    edge_band = (dilated > 10) & (eroded < 245)
    blurred_alpha = cv2.GaussianBlur(alpha, (3, 3), sigmaX=0.75)
    alpha = np.where(edge_band, blurred_alpha, alpha).astype(np.uint8)

    # 4. Foreground RGB color decontamination for semi-transparent fringe pixels
    core_mask = alpha >= 235
    if core_mask.any():
        # Nearest solid foreground pixel indices for every pixel
        _, nearest_idx = distance_transform_edt(~core_mask, return_indices=True)
        nearest_rgb = rgb[nearest_idx[0], nearest_idx[1]]
        fringe = (alpha > 0) & (alpha < 235)
        # Stronger replacement closer to outer edge (eliminates cream halo on dark squares)
        blend = np.clip((235.0 - alpha.astype(np.float32)) / 180.0, 0.0, 1.0)[..., None]
        rgb = np.where(fringe[..., None], rgb * (1.0 - blend) + nearest_rgb * blend, rgb)

    out = np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), alpha])
    return Image.fromarray(out, 'RGBA')


def remove_bg_ai(cell_img: Image.Image, session, rembg_remove) -> Image.Image:
    """Run local open-source AI segmentation + OpenCV polish."""
    # Downscale very tall cells gently to <= 512px before ONNX for fast crisp inference
    cw, ch = cell_img.size
    max_side = max(cw, ch)
    if max_side > 512:
        scale = 512.0 / max_side
        work = cell_img.resize((max(1, int(cw * scale)), max(1, int(ch * scale))), Image.LANCZOS)
    else:
        work = cell_img
    cut = rembg_remove(work, session=session, post_process_mask=False)
    return polish_rgba(cut)


def build_normalized_strip(frames_rgba):
    """
    Pack frames into a horizontal strip with CLIP-WIDE shared scale & ground baseline
    so characters never jump vertically or breathe/pop in size across frames.
    """
    n = len(frames_rgba)
    cropped = []
    heights = []
    widths = []

    for f in frames_rgba:
        bbox = f.getbbox()
        if bbox:
            t = f.crop(bbox)
            cropped.append(t)
            widths.append(t.size[0])
            heights.append(t.size[1])
        else:
            cropped.append(None)

    if not heights:
        return Image.new('RGBA', (FRAME_SIZE * n, FRAME_SIZE), (0, 0, 0, 0))

    # Shared scale based on 90th-percentile frame height & width across the clip
    ref_h = max(1.0, float(np.percentile(heights, 90)))
    ref_w = max(1.0, float(np.percentile(widths, 90)))
    shared_scale = min(INNER_MAX / ref_h, INNER_MAX / ref_w)

    strip = Image.new('RGBA', (FRAME_SIZE * n, FRAME_SIZE), (0, 0, 0, 0))
    for idx, t in enumerate(cropped):
        if t is None:
            continue
        tw, th = t.size
        # Clamp individual extreme frames (e.g. giant attack slash) gently inside cell
        frame_scale = min(shared_scale, (FRAME_SIZE - 4) / max(1.0, float(tw)), (FRAME_SIZE - 4) / max(1.0, float(th)))
        nw = max(1, int(round(tw * frame_scale)))
        nh = max(1, int(round(th * frame_scale)))
        resized = t.resize((nw, nh), Image.LANCZOS)
        dx = idx * FRAME_SIZE + (FRAME_SIZE - nw) // 2
        dy = max(2, FRAME_SIZE - BASELINE_PAD - nh)
        strip.paste(resized, (dx, dy), resized)
    return strip


def save_pilot_qa(key: str, strip: Image.Image, n: int):
    os.makedirs(PILOT_OUT, exist_ok=True)
    # Composite strip over Dark Walnut (#5A4A3A) and Light Cream (#F0DFC8) side by side
    w, h = strip.size
    qa = Image.new('RGBA', (w, h * 2 + 8), (30, 30, 30, 255))
    dark_bg = Image.new('RGBA', (w, h), (90, 74, 58, 255))
    light_bg = Image.new('RGBA', (w, h), (240, 223, 200, 255))
    dark_bg.alpha_composite(strip)
    light_bg.alpha_composite(strip)
    qa.paste(dark_bg, (0, 0))
    qa.paste(light_bg, (0, h + 8))
    qa_path = os.path.join(PILOT_OUT, f'{key}_{n}f_qa.png')
    qa.save(qa_path, 'PNG')
    return qa_path


def write_meta_ts(meta: dict):
    keys = sorted(meta.keys())
    lines = [
        "import type { ImageSource } from 'expo-image';",
        '',
        'export type ChessAnimAction =',
        "  | 'idle'",
        "  | 'walk'",
        "  | 'run'",
        "  | 'jump'",
        "  | 'attack'",
        "  | 'capture'",
        "  | 'defend'",
        "  | 'hurt'",
        "  | 'die'",
        "  | 'victory';",
        '',
        f'export const CHESS_ANIM_FRAME_SIZE = {FRAME_SIZE};',
        '',
        'export const CHESS_ANIM_FRAMES: Record<string, number> = {',
    ]
    for k in keys:
        lines.append(f"  '{k}': {meta[k]},")
    lines.extend([
        '};',
        '',
        'export const CHESS_ANIMS: Record<string, ImageSource> = {',
    ])
    for k in keys:
        lines.append(f"  '{k}': require('../../assets/chess-anims/{k}.webp'),")
    lines.extend([
        '};',
        '',
        'export function resolveChessAnim(',
        "  color: 'w' | 'b',",
        "  piece: 'k' | 'q' | 'r' | 'b' | 'n' | 'p',",
        '  action: ChessAnimAction,',
        "  view: 'front' | 'back'",
        '): { source: ImageSource; frameCount: number } | undefined {',
        '  const key = `${color}_${piece}_${action}_${view}`;',
        '  const source = CHESS_ANIMS[key];',
        '  if (!source) return undefined;',
        '  return { source, frameCount: CHESS_ANIM_FRAMES[key] ?? 1 };',
        '}',
        '',
    ])
    with open(META_OUT, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines))


def collect_jobs():
    jobs = []
    for side in ['white', 'black']:
        sdir = os.path.join(ROOT, side)
        if not os.path.isdir(sdir):
            continue
        for piece in sorted(os.listdir(sdir)):
            pdir = os.path.join(sdir, piece)
            if not os.path.isdir(pdir) or piece not in PIECE_CODE:
                continue
            for fname in sorted(os.listdir(pdir)):
                if not fname.lower().endswith('.png'):
                    continue
                norm = normalize_name(fname)
                if not norm:
                    continue
                action, view = norm
                key = f'{SIDE_CODE[side]}_{PIECE_CODE[piece]}_{action}_{view}'
                jobs.append((key, action, os.path.join(pdir, fname), os.path.join(OUT_DIR, f'{key}.webp')))
    return jobs


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', default='birefnet-general', help='rembg model (birefnet-general | isnet-anime | u2net)')
    parser.add_argument('--pilot', action='store_true', help='Process only 4 pilot sheets and save QA PNGs')
    parser.add_argument('--resume', action='store_true', help='Skip WebP outputs already >= 128px tall')
    parser.add_argument('--quality', type=int, default=84, help='WebP quality (default 84)')
    args = parser.parse_args()

    from rembg import new_session, remove as rembg_remove

    print(f'Loading rembg model "{args.model}"...', flush=True)
    session = new_session(args.model)

    jobs = collect_jobs()
    if args.pilot:
        jobs = [j for j in jobs if j[0] in PILOT_KEYS]
        print(f'PILOT mode: processing {len(jobs)} sheets -> {PILOT_OUT}', flush=True)

    meta = {}
    total_bytes = 0
    t0 = time.time()

    for idx, (key, action, src, out) in enumerate(jobs, 1):
        if args.resume and not args.pilot and os.path.exists(out):
            with Image.open(out) as ex:
                ew, eh = ex.size
                if eh == FRAME_SIZE:
                    meta[key] = max(1, ew // FRAME_SIZE)
                    total_bytes += os.path.getsize(out)
                    continue

        orig = Image.open(src).convert('RGBA')
        expected = 5 if action == 'hurt' else None
        matted = matte_full_sheet(orig, session, rembg_remove)
        cells = detect_cells_alpha(matted, expected_per_row=expected)
        cut_frames = [matted.crop(box) for box in cells]
        strip = build_normalized_strip(cut_frames)
        n = len(cut_frames)

        if args.pilot:
            qa_path = save_pilot_qa(key, strip, n)
            print(f'  [{idx}/{len(jobs)}] PILOT {key}: {n}f -> {qa_path}', flush=True)
        else:
            strip.save(out, 'WEBP', quality=args.quality, method=4)
            sz = os.path.getsize(out)
            total_bytes += sz
            meta[key] = n
            if idx % 10 == 0 or idx == len(jobs) or action == 'hurt':
                elapsed = time.time() - t0
                print(f'  [{idx}/{len(jobs)}] {key}: {n}f ({sz / 1024:.1f} KB) [{elapsed:.0f}s]', flush=True)

    if not args.pilot:
        write_meta_ts(meta)
        print(f'DONE! {len(meta)} strips ({FRAME_SIZE}px AI-matted WebP) -> {total_bytes / 1024 / 1024:.2f} MB in {time.time() - t0:.1f}s', flush=True)


if __name__ == '__main__':
    main()
