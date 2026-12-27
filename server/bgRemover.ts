import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

export interface BgRemovalResult {
  outputPath: string;
  removed: boolean;
  mode: 'already_transparent' | 'auto_removed' | 'passthrough';
}

const PY_BG_REMOVE_SCRIPT = `
import sys, math
from collections import deque

raw_in, raw_out, w_str, h_str = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
W, H = int(w_str), int(h_str)
data = bytearray(open(raw_in, "rb").read())
total = W * H
if len(data) != total * 4:
    sys.exit(2)

# Check if already transparent (>4% transparent pixels)
trans_cnt = 0
for i in range(3, len(data), 4):
    if data[i] < 20:
        trans_cnt += 1
if trans_cnt > total * 0.04:
    print("ALREADY_TRANSPARENT")
    sys.exit(0)

# Sample outer border pixels to detect background color(s)
border_pixels = []
step_x = max(1, W // 40)
step_y = max(1, H // 40)
for x in range(0, W, step_x):
    for y in (0, 1, H - 2, H - 1):
        idx = (y * W + x) * 4
        border_pixels.append((data[idx], data[idx+1], data[idx+2]))
for y in range(0, H, step_y):
    for x in (0, 1, W - 2, W - 1):
        idx = (y * W + x) * 4
        border_pixels.append((data[idx], data[idx+1], data[idx+2]))

# Median border RGB
rs = sorted(p[0] for p in border_pixels)
gs = sorted(p[1] for p in border_pixels)
bs = sorted(p[2] for p in border_pixels)
mid = len(border_pixels) // 2
bg_r, bg_g, bg_b = rs[mid], gs[mid], bs[mid]

# Detect background type
is_green = (bg_g > bg_r + 28) and (bg_g > bg_b + 28) and (bg_g > 70)
is_blue = (bg_b > bg_r + 32) and (bg_b > bg_g + 22) and (bg_b > 75)
is_black = max(bg_r, bg_g, bg_b) < 42

# Check for baked white/light-gray checkerboard around border
light_neutral = sum(
    1 for (r, g, b) in border_pixels
    if min(r, g, b) > 165 and max(abs(r-g), abs(g-b), abs(r-b)) < 18
)
has_white = sum(1 for (r, g, b) in border_pixels if min(r, g, b) > 235)
has_gray = sum(1 for (r, g, b) in border_pixels if 170 <= min(r, g, b) <= 228 and max(abs(r-g), abs(g-b), abs(r-b)) < 16)
is_checker = (light_neutral > len(border_pixels) * 0.65) and (has_white > 4) and (has_gray > 4)

def is_bg_pixel(r, g, b):
    if is_checker:
        return min(r, g, b) > 165 and max(abs(r-g), abs(g-b), abs(r-b)) < 22
    if is_green:
        return g > r + 24 and g > b + 24 and g > 65
    if is_blue:
        return b > r + 28 and b > g + 20 and b > 70
    if is_black:
        return max(r, g, b) < 44
    dr = r - bg_r
    dg = g - bg_g
    db = b - bg_b
    return (dr*dr + dg*dg + db*db) < (42 * 42)

# Border flood-fill so interior subject pixels of matching color are preserved
bg_mask = bytearray(total)
q = deque()

for x in range(W):
    for y in (0, H - 1):
        i = y * W + x
        p = i * 4
        if not bg_mask[i] and is_bg_pixel(data[p], data[p+1], data[p+2]):
            bg_mask[i] = 1
            q.append((x, y))
for y in range(H):
    for x in (0, W - 1):
        i = y * W + x
        p = i * 4
        if not bg_mask[i] and is_bg_pixel(data[p], data[p+1], data[p+2]):
            bg_mask[i] = 1
            q.append((x, y))

while q:
    cx, cy = q.popleft()
    for nx, ny in ((cx-1, cy), (cx+1, cy), (cx, cy-1), (cx, cy+1)):
        if 0 <= nx < W and 0 <= ny < H:
            ni = ny * W + nx
            if not bg_mask[ni]:
                p = ni * 4
                if is_bg_pixel(data[p], data[p+1], data[p+2]):
                    bg_mask[ni] = 1
                    q.append((nx, ny))

# Apply hard zero alpha on bg_mask
for i in range(total):
    if bg_mask[i]:
        data[i * 4 + 3] = 0

# Smooth 2px feathering / despill on pixels touching removed background
edge_mask = bytearray(total)
for y in range(1, H - 1):
    row = y * W
    for x in range(1, W - 1):
        i = row + x
        if bg_mask[i]:
            continue
        if bg_mask[i-1] or bg_mask[i+1] or bg_mask[i-W] or bg_mask[i+W]:
            edge_mask[i] = 1
            p = i * 4
            r, g, b = data[p], data[p+1], data[p+2]
            if is_green:
                dom = g - max(r, b)
                if dom > 10:
                    data[p+1] = max(r, b)
                    data[p+3] = max(0, min(255, int(255 * (1.0 - min(1.0, (dom - 10) / 28.0)))))
            elif is_blue:
                dom = b - max(r, g)
                if dom > 10:
                    data[p+2] = max(r, g)
                    data[p+3] = max(0, min(255, int(255 * (1.0 - min(1.0, (dom - 10) / 28.0)))))
            elif is_black:
                m = max(r, g, b)
                if m < 75:
                    data[p+3] = max(0, min(255, int(255 * max(0.0, (m - 18) / 57.0))))
            elif is_checker:
                sat = max(abs(r-g), abs(g-b), abs(r-b))
                if min(r, g, b) > 150 and sat < 35:
                    data[p+3] = max(0, min(255, int(255 * (sat / 35.0))))
            else:
                dist = math.sqrt((r - bg_r)**2 + (g - bg_g)**2 + (b - bg_b)**2)
                if dist < 68:
                    data[p+3] = max(0, min(255, int(255 * max(0.0, (dist - 36) / 32.0))))

open(raw_out, "wb").write(data)
print("REMOVED")
`;

/**
 * Automatically removes solid, black, white, green-screen, blue-screen, or checkerboard
 * backgrounds from uploaded SVIP entry images and writes a crisp transparent PNG32.
 * Preserves images that already contain native alpha transparency.
 */
export function autoRemoveImageBackground(inputPath: string, outputDir: string, baseName: string): BgRemovalResult {
  const ext = path.extname(inputPath).toLowerCase();
  // Preserve animated GIFs untouched
  if (ext === '.gif') {
    return { outputPath: inputPath, removed: false, mode: 'passthrough' };
  }

  const tmpId = `bg_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
  const tmpResized = path.join(os.tmpdir(), `${tmpId}_src.png`);
  const tmpRawIn = path.join(os.tmpdir(), `${tmpId}_in.rgba`);
  const tmpRawOut = path.join(os.tmpdir(), `${tmpId}_out.rgba`);

  try {
    // Normalize orientation, cap max dimension to 1024px for speed & crispness, ensure RGBA
    execFileSync(
      'convert',
      [inputPath, '-auto-orient', '-resize', '1024x1024>', '-alpha', 'set', `PNG32:${tmpResized}`],
      { timeout: 12000, stdio: 'pipe' }
    );

    const dims = execFileSync('identify', ['-format', '%w %h', tmpResized], {
      timeout: 5000,
      encoding: 'utf8',
    })
      .trim()
      .split(/\s+/);
    const width = Number(dims[0] || 0);
    const height = Number(dims[1] || 0);
    if (!width || !height) {
      return { outputPath: inputPath, removed: false, mode: 'passthrough' };
    }

    execFileSync('convert', [tmpResized, '-depth', '8', `rgba:${tmpRawIn}`], {
      timeout: 8000,
      stdio: 'pipe',
    });

    const pyResult = execFileSync(
      'python3',
      ['-c', PY_BG_REMOVE_SCRIPT, tmpRawIn, tmpRawOut, String(width), String(height)],
      { timeout: 15000, encoding: 'utf8' }
    ).trim();

    if (pyResult === 'ALREADY_TRANSPARENT') {
      return { outputPath: inputPath, removed: false, mode: 'already_transparent' };
    }

    if (pyResult === 'REMOVED' && fs.existsSync(tmpRawOut)) {
      const outPath = path.join(outputDir, `${baseName}_nobg.png`);
      execFileSync(
        'convert',
        ['-size', `${width}x${height}`, '-depth', '8', `rgba:${tmpRawOut}`, '-strip', `PNG32:${outPath}`],
        { timeout: 10000, stdio: 'pipe' }
      );
      if (fs.existsSync(outPath) && fs.statSync(outPath).size > 256) {
        if (outPath !== inputPath && fs.existsSync(inputPath)) {
          try {
            fs.unlinkSync(inputPath);
          } catch {
            // ignore
          }
        }
        return { outputPath: outPath, removed: true, mode: 'auto_removed' };
      }
    }

    return { outputPath: inputPath, removed: false, mode: 'passthrough' };
  } catch (err) {
    console.warn('[bgRemover] Falling back to original image:', err instanceof Error ? err.message : err);
    return { outputPath: inputPath, removed: false, mode: 'passthrough' };
  } finally {
    for (const p of [tmpResized, tmpRawIn, tmpRawOut]) {
      try {
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } catch {
        // ignore
      }
    }
  }
}
