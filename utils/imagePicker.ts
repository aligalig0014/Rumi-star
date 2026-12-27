const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i;

export function isImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  if (IMAGE_EXT_RE.test(file.name || '')) return true;
  // Some Android content:// gallery pickers omit MIME type and extension
  if (!file.type || file.type === 'application/octet-stream') return true;
  return false;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image file'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image'));
    img.src = src;
  });
}

export async function readImageFileAsDataUrl(
  file: File,
  options?: { maxDimension?: number; quality?: number }
): Promise<string> {
  if (!isImageFile(file)) {
    throw new Error('Please choose a valid image photo from your gallery.');
  }
  const maxDimension = options?.maxDimension ?? 1080;
  const quality = options?.quality ?? 0.88;

  // Keep GIF animation intact when reasonably sized
  if (file.type === 'image/gif' || /\.gif$/i.test(file.name)) {
    return fileToDataUrl(file);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    let source: CanvasImageSource | null = null;
    let srcW = 0;
    let srcH = 0;

    try {
      const img = await loadImageElement(objectUrl);
      srcW = img.naturalWidth || img.width;
      srcH = img.naturalHeight || img.height;
      source = img;
    } catch {
      if (typeof createImageBitmap === 'function') {
        const bitmap = await createImageBitmap(file);
        srcW = bitmap.width;
        srcH = bitmap.height;
        source = bitmap;
      }
    }

    if (!source || !srcW || !srcH) {
      const rawUrl = await fileToDataUrl(file);
      if (rawUrl.startsWith('data:image/')) return rawUrl;
      throw new Error('Please choose a valid image photo from your gallery.');
    }

    const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
    const outW = Math.max(1, Math.round(srcW * scale));
    const outH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return fileToDataUrl(file);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, outW, outH);
    if ('close' in source && typeof (source as ImageBitmap).close === 'function') {
      (source as ImageBitmap).close();
    }

    const outMime = file.type === 'image/png' && file.size < 900_000 ? 'image/png' : 'image/jpeg';
    return canvas.toDataURL(outMime, quality);
  } catch {
    const rawUrl = await fileToDataUrl(file);
    if (rawUrl.startsWith('data:image/')) return rawUrl;
    throw new Error('Please choose a valid image photo from your gallery.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Automatically trims any blank/uniform outer sidebars or top/bottom borders
 * and center-crops to exact 16:6 (1280x480) widescreen banner dimensions
 * so there are zero empty side gaps on any device.
 */
export async function formatBannerImageDataUrl(
  file: File,
  targetWidth = 1280,
  targetHeight = 480
): Promise<string> {
  if (!isImageFile(file)) {
    throw new Error('Please choose a valid image photo from your gallery.');
  }

  if (file.type === 'image/gif' || /\.gif$/i.test(file.name)) {
    return fileToDataUrl(file);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      return fileToDataUrl(file);
    }

    // Draw onto a small inspection canvas to detect & trim any baked-in blank/solid side margins
    let cropX = 0;
    let cropY = 0;
    let cropW = srcW;
    let cropH = srcH;

    const inspectScale = Math.min(1, 320 / Math.max(srcW, srcH));
    const inspectW = Math.max(16, Math.round(srcW * inspectScale));
    const inspectH = Math.max(16, Math.round(srcH * inspectScale));
    const inspectCanvas = document.createElement('canvas');
    inspectCanvas.width = inspectW;
    inspectCanvas.height = inspectH;
    const inspectCtx = inspectCanvas.getContext('2d');

    if (inspectCtx) {
      inspectCtx.drawImage(img, 0, 0, inspectW, inspectH);
      const { data } = inspectCtx.getImageData(0, 0, inspectW, inspectH);

      const isUniformColumn = (x: number): boolean => {
        const idx0 = x * 4;
        const r0 = data[idx0];
        const g0 = data[idx0 + 1];
        const b0 = data[idx0 + 2];
        const a0 = data[idx0 + 3];
        if (a0 < 12) {
          for (let y = 0; y < inspectH; y += 2) {
            if (data[(y * inspectW + x) * 4 + 3] >= 12) return false;
          }
          return true;
        }
        for (let y = 0; y < inspectH; y += 2) {
          const i = (y * inspectW + x) * 4;
          if (
            Math.abs(data[i] - r0) > 14 ||
            Math.abs(data[i + 1] - g0) > 14 ||
            Math.abs(data[i + 2] - b0) > 14 ||
            Math.abs(data[i + 3] - a0) > 14
          ) {
            return false;
          }
        }
        return true;
      };

      const isUniformRow = (y: number, minX: number, maxX: number): boolean => {
        const idx0 = (y * inspectW + minX) * 4;
        const r0 = data[idx0];
        const g0 = data[idx0 + 1];
        const b0 = data[idx0 + 2];
        const a0 = data[idx0 + 3];
        if (a0 < 12) {
          for (let x = minX; x <= maxX; x += 2) {
            if (data[(y * inspectW + x) * 4 + 3] >= 12) return false;
          }
          return true;
        }
        for (let x = minX; x <= maxX; x += 2) {
          const i = (y * inspectW + x) * 4;
          if (
            Math.abs(data[i] - r0) > 14 ||
            Math.abs(data[i + 1] - g0) > 14 ||
            Math.abs(data[i + 2] - b0) > 14 ||
            Math.abs(data[i + 3] - a0) > 14
          ) {
            return false;
          }
        }
        return true;
      };

      let left = 0;
      let right = inspectW - 1;
      while (left < right - 16 && isUniformColumn(left)) left++;
      while (right > left + 16 && isUniformColumn(right)) right--;

      let top = 0;
      let bottom = inspectH - 1;
      while (top < bottom - 16 && isUniformRow(top, left, right)) top++;
      while (bottom > top + 16 && isUniformRow(bottom, left, right)) bottom--;

      const trimmedW = right - left + 1;
      const trimmedH = bottom - top + 1;
      if (trimmedW > inspectW * 0.35 && trimmedH > inspectH * 0.35) {
        cropX = Math.floor((left / inspectW) * srcW);
        cropY = Math.floor((top / inspectH) * srcH);
        cropW = Math.max(1, Math.ceil((trimmedW / inspectW) * srcW));
        cropH = Math.max(1, Math.ceil((trimmedH / inspectH) * srcH));
      }
    }

    // Center-cover fit into exact 1280x480 banner aspect ratio (zero side gaps)
    const targetAspect = targetWidth / targetHeight;
    const cropAspect = cropW / cropH;
    let sx = cropX;
    let sy = cropY;
    let sw = cropW;
    let sh = cropH;

    if (cropAspect > targetAspect) {
      sw = cropH * targetAspect;
      sx = cropX + (cropW - sw) / 2;
    } else if (cropAspect < targetAspect) {
      sh = cropW / targetAspect;
      sy = cropY + (cropH - sh) / 2;
    }

    const outCanvas = document.createElement('canvas');
    outCanvas.width = targetWidth;
    outCanvas.height = targetHeight;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) {
      return fileToDataUrl(file);
    }
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(img, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);
    return outCanvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return fileToDataUrl(file);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function runEdgeFloodFillCutout(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  includeCenterSeed: boolean
): void {
  const sampleOffsets: [number, number][] = [
    [1, 1],
    [w - 2, 1],
    [1, h - 2],
    [w - 2, h - 2],
    [Math.floor(w / 2), 1],
    [Math.floor(w / 2), h - 2],
  ];
  const samples = sampleOffsets
    .map(([x, y]) => {
      const i = (y * w + x) * 4;
      return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
    })
    .filter((s) => s.a >= 200);

  if (samples.length === 0) return;

  const isGreenScreen = (r: number, g: number, b: number) => g > 130 && g > r * 1.32 && g > b * 1.32;
  const isNearDark = (r: number, g: number, b: number) => r < 34 && g < 34 && b < 34;
  const isNearWhite = (r: number, g: number, b: number) => r > 224 && g > 224 && b > 224;

  const avg = samples.reduce(
    (acc, s) => ({ r: acc.r + s.r / samples.length, g: acc.g + s.g / samples.length, b: acc.b + s.b / samples.length }),
    { r: 0, g: 0, b: 0 }
  );
  const bgGreen = isGreenScreen(avg.r, avg.g, avg.b);
  const bgDark = isNearDark(avg.r, avg.g, avg.b);
  const bgWhite = isNearWhite(avg.r, avg.g, avg.b);

  const matchesBg = (idx: number, seedR: number, seedG: number, seedB: number): boolean => {
    const a = data[idx + 3];
    if (a < 25) return true;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    if (bgGreen && isGreenScreen(r, g, b)) return true;
    if (bgDark && isNearDark(r, g, b)) return true;
    if (bgWhite && isNearWhite(r, g, b)) return true;
    const dist = Math.abs(r - seedR) + Math.abs(g - seedG) + Math.abs(b - seedB);
    return dist <= 78;
  };

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x: number, y: number, sr: number, sg: number, sb: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (visited[p]) return;
    if (matchesBg(p * 4, sr, sg, sb)) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    const topI = x * 4;
    pushIfBg(x, 0, data[topI], data[topI + 1], data[topI + 2]);
    const botI = ((h - 1) * w + x) * 4;
    pushIfBg(x, h - 1, data[botI], data[botI + 1], data[botI + 2]);
  }
  for (let y = 0; y < h; y++) {
    const leftI = (y * w) * 4;
    pushIfBg(0, y, data[leftI], data[leftI + 1], data[leftI + 2]);
    const rightI = (y * w + (w - 1)) * 4;
    pushIfBg(w - 1, y, data[rightI], data[rightI + 1], data[rightI + 2]);
  }

  if (includeCenterSeed) {
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);
    const ci = (cy * w + cx) * 4;
    if (data[ci + 3] >= 200) {
      pushIfBg(cx, cy, data[ci], data[ci + 1], data[ci + 2]);
    }
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    const i = p * 4;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    data[i + 3] = 0;

    if (x > 0) pushIfBg(x - 1, y, r, g, b);
    if (x + 1 < w) pushIfBg(x + 1, y, r, g, b);
    if (y > 0) pushIfBg(x, y - 1, r, g, b);
    if (y + 1 < h) pushIfBg(x, y + 1, r, g, b);
  }
}

/**
 * Automatically removes solid/corner/center backgrounds from any uploaded Avatar Frame
 * and carves a clean circular transparent aperture so the frame fits any user DP cleanly.
 * Preserves animated WebP/GIF files that already carry proper alpha transparency.
 */
export async function removeFrameBackgroundDataUrl(file: File, size = 320): Promise<string> {
  if (!isImageFile(file)) {
    throw new Error('Please choose a valid PNG, WebP, or JPG image file.');
  }

  const rawDataUrl = await fileToDataUrl(file);
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return rawDataUrl;

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUrl;

    ctx.clearRect(0, 0, size, size);
    const scale = Math.min(size / srcW, size / srcH);
    const dw = Math.round(srcW * scale);
    const dh = Math.round(srcH * scale);
    const dx = Math.floor((size - dw) / 2);
    const dy = Math.floor((size - dh) / 2);
    ctx.drawImage(img, dx, dy, dw, dh);

    const imgData = ctx.getImageData(0, 0, size, size);
    const data = imgData.data;

    let transparentCount = 0;
    const totalPixels = size * size;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 30) transparentCount++;
    }
    const cx = size / 2;
    const cy = size / 2;
    const centerAlpha = data[(Math.floor(cy) * size + Math.floor(cx)) * 4 + 3];
    const isAnimatedFile = file.type === 'image/webp' || file.type === 'image/gif' || /\.(webp|gif)$/i.test(file.name || '');

    // If animated WebP/GIF already has clean outer + center transparency, keep animation intact!
    if (isAnimatedFile && transparentCount > totalPixels * 0.16 && centerAlpha < 40) {
      return rawDataUrl;
    }

    // Otherwise auto-strip outer background + center backdrop + crisp inner DP aperture
    if (transparentCount < totalPixels * 0.12 || centerAlpha > 80) {
      runEdgeFloodFillCutout(data, size, size, true);
    }

    // Ensure clean circular inner aperture for DP (radius ~31% of frame size, smooth edge)
    const innerCutR = size * 0.305;
    const featherR = size * 0.328;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dist = Math.hypot(x - cx, y - cy);
        if (dist < featherR) {
          const i = (y * size + x) * 4;
          if (dist <= innerCutR) {
            data[i + 3] = 0;
          } else {
            const factor = (dist - innerCutR) / (featherR - innerCutR);
            data[i + 3] = Math.min(data[i + 3], Math.round(data[i + 3] * factor));
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return rawDataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Automatically strips solid background from uploaded VIP Entry artwork (preserving transparent PNG/WebP/GIF).
 */
export async function removeEntryImageBackgroundFile(file: File): Promise<File> {
  if (!isImageFile(file)) return file;
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return file;

    const maxDim = 720;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const w = Math.max(32, Math.round(srcW * scale));
    const h = Math.max(32, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    let transparentCount = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 30) transparentCount++;
    }
    // Already transparent artwork: return untouched
    if (transparentCount > w * h * 0.08) {
      return file;
    }

    runEdgeFloodFillCutout(data, w, h, false);
    ctx.putImageData(imgData, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return file;
    const baseName = (file.name || 'entry').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}_cutout.png`, { type: 'image/png' });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Compresses any data:image/... URL or live same-origin /uploads/... image into a compact
 * data:image/jpeg (or intact small GIF) strictly under maxChars for permanent Cloud Firestore backup.
 */
export async function compressImageToCloudDataUrl(
  inputSrc: string,
  options?: { maxDimension?: number; maxChars?: number }
): Promise<string | null> {
  const src = String(inputSrc || '').trim();
  if (!src) return null;
  // Skip videos
  if (/\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(src) || src.startsWith('data:video/')) {
    return null;
  }

  const maxDimension = options?.maxDimension ?? 440;
  const maxChars = Math.min(235000, Math.max(20000, options?.maxChars ?? 185000));

  // Preserve small animated GIFs intact when already within cloud budget
  if (src.startsWith('data:image/gif;base64,') && src.length <= maxChars) {
    return src;
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (/^https?:\/\//i.test(src)) {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to decode image for cloud backup'));
      el.src = src;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return null;

    const baseScale = Math.min(1, maxDimension / Math.max(srcW, srcH));
    const attempts: Array<{ scaleMul: number; quality: number }> = [
      { scaleMul: 1, quality: 0.82 },
      { scaleMul: 1, quality: 0.72 },
      { scaleMul: 0.82, quality: 0.68 },
      { scaleMul: 0.68, quality: 0.62 },
      { scaleMul: 0.55, quality: 0.54 },
    ];

    for (const attempt of attempts) {
      const outW = Math.max(48, Math.round(srcW * baseScale * attempt.scaleMul));
      const outH = Math.max(48, Math.round(srcH * baseScale * attempt.scaleMul));
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, outW, outH);
      const encoded = canvas.toDataURL('image/jpeg', attempt.quality);
      if (encoded.startsWith('data:image/') && encoded.length <= maxChars) {
        return encoded;
      }
    }
    return null;
  } catch {
    return null;
  }
}
