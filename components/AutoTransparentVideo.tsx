import React, { useEffect, useRef, useState } from 'react';

type DetectedBgMode = 'native_alpha' | 'black' | 'green' | 'blue' | 'solid' | 'soft_edge';

interface DetectedBgProfile {
  mode: DetectedBgMode;
  r: number;
  g: number;
  b: number;
}

interface AutoTransparentVideoProps {
  src: string;
  poster?: string;
  videoRef?: React.MutableRefObject<HTMLVideoElement | null>;
  muted?: boolean;
  autoPlay?: boolean;
  loop?: boolean;
  playsInline?: boolean;
  preload?: 'auto' | 'metadata' | 'none';
  className?: string;
  maxProcessWidth?: number;
  onCanPlay?: () => void;
  onPlaying?: () => void;
  onError?: () => void;
}

function detectBackgroundProfile(data: Uint8ClampedArray, w: number, h: number): DetectedBgProfile {
  // Sample 16 points along outer corners and border strips
  const pts: Array<[number, number]> = [
    [2, 2],
    [w - 3, 2],
    [2, h - 3],
    [w - 3, h - 3],
    [Math.floor(w * 0.25), 2],
    [Math.floor(w * 0.75), 2],
    [Math.floor(w * 0.25), h - 3],
    [Math.floor(w * 0.75), h - 3],
    [2, Math.floor(h * 0.25)],
    [2, Math.floor(h * 0.75)],
    [w - 3, Math.floor(h * 0.25)],
    [w - 3, Math.floor(h * 0.75)],
    [6, 6],
    [w - 7, 6],
    [6, h - 7],
    [w - 7, h - 7],
  ];

  let transCount = 0;
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];

  for (const [px, py] of pts) {
    const x = Math.max(0, Math.min(w - 1, px));
    const y = Math.max(0, Math.min(h - 1, py));
    const idx = (y * w + x) * 4;
    if (data[idx + 3] < 220) {
      transCount++;
    }
    rs.push(data[idx]);
    gs.push(data[idx + 1]);
    bs.push(data[idx + 2]);
  }

  // Already has native alpha (transparent WebM)
  if (transCount >= 6) {
    return { mode: 'native_alpha', r: 0, g: 0, b: 0 };
  }

  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length / 2);
  const bgR = rs[mid];
  const bgG = gs[mid];
  const bgB = bs[mid];

  // Check color consistency across the sampled border pixels
  let darkCount = 0;
  let greenCount = 0;
  let blueCount = 0;
  let closeToMedianCount = 0;

  for (let i = 0; i < rs.length; i++) {
    const r = rs[i];
    const g = gs[i];
    const b = bs[i];
    if (Math.max(r, g, b) < 50) darkCount++;
    if (g > r + 26 && g > b + 26 && g > 70) greenCount++;
    if (b > r + 30 && b > g + 22 && b > 75) blueCount++;
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
    if (dist < 42) closeToMedianCount++;
  }

  if (greenCount >= 9) {
    return { mode: 'green', r: bgR, g: bgG, b: bgB };
  }
  if (blueCount >= 9) {
    return { mode: 'blue', r: bgR, g: bgG, b: bgB };
  }
  if (darkCount >= 9 || Math.max(bgR, bgG, bgB) < 42) {
    return { mode: 'black', r: bgR, g: bgG, b: bgB };
  }
  if (closeToMedianCount >= 10) {
    return { mode: 'solid', r: bgR, g: bgG, b: bgB };
  }
  return { mode: 'soft_edge', r: bgR, g: bgG, b: bgB };
}

function applyAutoBackgroundRemoval(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  profile: DetectedBgProfile
) {
  const { mode, r: bgR, g: bgG, b: bgB } = profile;
  const halfW = w * 0.5;
  const halfH = h * 0.5;

  if (mode === 'black') {
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
      if (maxC <= 18) {
        data[i + 3] = 0;
      } else if (maxC < 78) {
        const t = (maxC - 18) / 60;
        const alpha = Math.round(t * t * 255);
        data[i + 3] = alpha;
        // Gently brighten edge glow so dark background halo disappears cleanly
        const lift = 1 + (1 - t) * 0.35;
        data[i] = Math.min(255, Math.round(r * lift));
        data[i + 1] = Math.min(255, Math.round(g * lift));
        data[i + 2] = Math.min(255, Math.round(b * lift));
      }
    }
    return;
  }

  if (mode === 'green') {
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxRB = r > b ? r : b;
      const dom = g - maxRB;
      if (dom >= 34 && g > 65) {
        data[i + 3] = 0;
      } else if (dom > 10 && g > 55) {
        const t = 1 - (dom - 10) / 24;
        data[i + 3] = Math.max(0, Math.min(255, Math.round(t * 255)));
        data[i + 1] = maxRB; // suppress green edge spill
      }
    }
    return;
  }

  if (mode === 'blue') {
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxRG = r > g ? r : g;
      const dom = b - maxRG;
      if (dom >= 36 && b > 70) {
        data[i + 3] = 0;
      } else if (dom > 12 && b > 60) {
        const t = 1 - (dom - 12) / 24;
        data[i + 3] = Math.max(0, Math.min(255, Math.round(t * 255)));
        data[i + 2] = maxRG; // suppress blue edge spill
      }
    }
    return;
  }

  if (mode === 'solid') {
    const lowSq = 34 * 34;
    const highSq = 76 * 76;
    const span = 76 - 34;
    for (let i = 0; i < data.length; i += 4) {
      const dr = data[i] - bgR;
      const dg = data[i + 1] - bgG;
      const db = data[i + 2] - bgB;
      const dSq = dr * dr + dg * dg + db * db;
      if (dSq <= lowSq) {
        data[i + 3] = 0;
      } else if (dSq < highSq) {
        const dist = Math.sqrt(dSq);
        const t = (dist - 34) / span;
        data[i + 3] = Math.max(0, Math.min(255, Math.round(t * t * 255)));
      }
    }
    return;
  }

  // soft_edge: fade out dark/outer edges smoothly so no hard rectangular frame ever appears
  for (let y = 0; y < h; y++) {
    const ny = (y - halfH) / halfH;
    const nySq = ny * ny;
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      const nx = (x - halfW) / halfW;
      const rad = Math.sqrt(nx * nx + nySq);
      const idx = rowOff + x * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
      let alpha = 255;
      if (rad > 0.72) {
        const edgeFade = Math.max(0, Math.min(1, (1.0 - rad) / 0.28));
        alpha = Math.round(edgeFade * edgeFade * 255);
      }
      if (maxC < 26 && rad > 0.45) {
        alpha = Math.min(alpha, Math.round((maxC / 26) * 255));
      }
      data[idx + 3] = alpha;
    }
  }
}

/**
 * Automatically removes black, green-screen, blue-screen, white, or solid backgrounds
 * from any SVIP entry video in real time so the animated subject floats seamlessly
 * over the room with full embedded audio preserved across Chrome, Safari, iOS & Android.
 */
export const AutoTransparentVideo: React.FC<AutoTransparentVideoProps> = ({
  src,
  poster,
  videoRef: externalVideoRef,
  muted = true,
  autoPlay = true,
  loop = true,
  playsInline = true,
  preload = 'auto',
  className = 'w-full h-full object-contain',
  maxProcessWidth = 720,
  onCanPlay,
  onPlaying,
  onError,
}) => {
  const internalVideoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const profileRef = useRef<DetectedBgProfile | null>(null);
  const sampleAttemptsRef = useRef(0);
  const [fallbackToNativeVideo, setFallbackToNativeVideo] = useState(false);
  const [hasDrawnFrame, setHasDrawnFrame] = useState(false);

  const setVideoElement = (el: HTMLVideoElement | null) => {
    internalVideoRef.current = el;
    if (externalVideoRef) {
      externalVideoRef.current = el;
    }
  };

  useEffect(() => {
    profileRef.current = null;
    sampleAttemptsRef.current = 0;
    setFallbackToNativeVideo(false);
    setHasDrawnFrame(false);
  }, [src]);

  useEffect(() => {
    if (!src || fallbackToNativeVideo) return;

    let rafId = 0;
    let active = true;
    let lastDrawTs = 0;
    const minFrameIntervalMs = 20; // ~50fps crisp HD real-time keying

    const renderLoop = (ts: number) => {
      if (!active) return;
      rafId = window.requestAnimationFrame(renderLoop);

      if (ts - lastDrawTs < minFrameIntervalMs) return;
      const video = internalVideoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;
      if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) return;

      lastDrawTs = ts;

      const scale = Math.min(1, maxProcessWidth / video.videoWidth);
      const targetW = Math.max(2, Math.round(video.videoWidth * scale));
      const targetH = Math.max(2, Math.round(video.videoHeight * scale));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        setFallbackToNativeVideo(true);
        return;
      }

      try {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const frame = ctx.getImageData(0, 0, targetW, targetH);

        // Wait up to 8 frames if first frame is pure pitch black fade-in before locking profile
        if (!profileRef.current) {
          const detected = detectBackgroundProfile(frame.data, targetW, targetH);
          sampleAttemptsRef.current += 1;
          if (detected.mode === 'native_alpha') {
            profileRef.current = detected;
            setFallbackToNativeVideo(true);
            return;
          }
          // Check if frame actually has some non-black content before locking profile
          let hasBright = false;
          for (let i = 0; i < frame.data.length; i += 64) {
            if (frame.data[i] > 28 || frame.data[i + 1] > 28 || frame.data[i + 2] > 28) {
              hasBright = true;
              break;
            }
          }
          if (hasBright || sampleAttemptsRef.current >= 10) {
            profileRef.current = detected;
          } else {
            // Still fade-in black frame — apply black removal transparently right away
            applyAutoBackgroundRemoval(frame.data, targetW, targetH, { mode: 'black', r: 0, g: 0, b: 0 });
            ctx.putImageData(frame, 0, 0);
            if (!hasDrawnFrame) setHasDrawnFrame(true);
            return;
          }
        }

        applyAutoBackgroundRemoval(frame.data, targetW, targetH, profileRef.current);
        ctx.putImageData(frame, 0, 0);
        if (!hasDrawnFrame) setHasDrawnFrame(true);
      } catch {
        // Cross-origin tainted canvas fallback
        setFallbackToNativeVideo(true);
      }
    };

    rafId = window.requestAnimationFrame(renderLoop);
    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
    };
  }, [src, fallbackToNativeVideo, maxProcessWidth, hasDrawnFrame]);

  if (!src) return null;

  return (
    <div className="relative w-full h-full flex items-center justify-center bg-transparent">
      <video
        ref={setVideoElement}
        src={src}
        poster={poster}
        crossOrigin="anonymous"
        muted={muted}
        autoPlay={autoPlay}
        loop={loop}
        playsInline={playsInline}
        preload={preload}
        onCanPlay={onCanPlay}
        onPlaying={onPlaying}
        onError={onError}
        className={
          fallbackToNativeVideo
            ? className
            : 'pointer-events-none absolute opacity-0 w-px h-px overflow-hidden'
        }
      />
      {!fallbackToNativeVideo && (
        <canvas
          ref={canvasRef}
          className={`${className} ${hasDrawnFrame ? 'opacity-100' : 'opacity-0'} transition-opacity duration-150`}
        />
      )}
    </div>
  );
};
