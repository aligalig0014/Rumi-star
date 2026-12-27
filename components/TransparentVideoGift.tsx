import React, { useEffect, useRef } from 'react';
import {
  playGiftSignatureSound,
  playVideoGiftRealAudio,
  stopVideoGiftRealAudio,
} from '../utils/arcadeAudio';

export type VideoKeyMode = 'auto' | 'white' | 'grey' | 'green' | 'black' | 'cinematic';

/**
 * Returns the exact studio HD WebGL rendering & chroma-key mode for every video gift.
 * - 'green': Green-screen videos (Cosmic Galaxy Whale, Fire Phoenix) with YCbCr broadcast key + despill
 * - 'white': White/light-grey studio background videos (New Year Train, Pakistan Flag, Superbike, President)
 * - 'grey': Mid-grey background videos (Christmas Santa)
 * - 'black': Pure-black-background luxury videos (Gold Lambo, Lava Dragon, Cyber Mustang, Blue Dragon)
 * - 'cinematic': Full-scene HD videos rendered with CAS sharpening + soft feathered vignette (never ghostly screen-blend)
 */
export function getVideoGiftKeyMode(
  giftId?: string | null,
  videoUrl?: string | null
): VideoKeyMode {
  const id = String(giftId || '').toLowerCase();
  const url = String(videoUrl || '').toLowerCase();

  // Green-screen videos (Cosmic Galaxy Whale, Fire Phoenix)
  if (
    id === 'g_vid_whale' ||
    id === 'g_vid_phoenix' ||
    url.includes('323924157_') ||
    url.includes('805865252_')
  ) {
    return 'green';
  }

  // White / light-grey studio background videos (Happy New Year Train, Pakistan Flag, Red Superbike, Mr President)
  if (
    id === 'g_new_year_train_video' ||
    id === 'g_vid_pakflag' ||
    id === 'g_vid_superbike' ||
    id === 'g_vid_president' ||
    url.includes('gemini_generated_video_b5bb9350') ||
    url.includes('1036585657_') ||
    url.includes('986829027_') ||
    url.includes('873303231_')
  ) {
    return 'white';
  }

  // Mid-grey studio background video (Christmas Santa)
  if (id === 'g_christmas_santa_video' || url.includes('christmas_santa_video')) {
    return 'grey';
  }

  // Pure-black-background luxury videos (solid gold/dragon HD with clean transparent black matte)
  if (
    id === 'g_vid_lambo' ||
    id === 'g_vid_lava_dragon' ||
    id === 'g_vid_cyber_mustang' ||
    id === 'g_vid_blue_dragon' ||
    url.includes('104415242_') ||
    url.includes('wa0075_') ||
    url.includes('wa0077_') ||
    url.includes('gemini_generated_video_d3460204')
  ) {
    return 'black';
  }

  // Full-scene rich cinematic HD videos (Bitcoin Ship, Porsche, Rolls-Royce, Golden Dragon, Palace, Tiger)
  if (
    id === 'g_vid_bitcoin_ship' ||
    id === 'g_vid_porsche_gt3' ||
    id === 'g_vid_rolls_royce' ||
    id === 'g_vid_golden_dragon' ||
    id === 'g_vid_magic_palace' ||
    id === 'g_vid_tiger_dragon' ||
    url.includes('wa0103_') ||
    url.includes('wa0102_') ||
    url.includes('wa0101_') ||
    url.includes('wa0100_') ||
    url.includes('726999988_') ||
    url.includes('ssstik.io_')
  ) {
    return 'cinematic';
  }

  return 'auto';
}

interface TransparentVideoGiftProps {
  src: string;
  muted: boolean;
  volume?: number;
  keyMode?: VideoKeyMode;
  giftId?: string;
  giftName?: string;
  coinPrice?: number;
  videoRef?: React.MutableRefObject<HTMLVideoElement | null>;
  onEnded?: () => void;
  onError?: () => void;
  onPlaying?: () => void;
  onSoundBlocked?: () => void;
  className?: string;
}

const VERTEX_SHADER_SRC = `
  attribute vec2 a_pos;
  attribute vec2 a_uv;
  varying vec2 v_uv;
  void main() {
    gl_Position = vec4(a_pos, 0.0, 1.0);
    v_uv = a_uv;
  }
`;

// Studio Full-HD GPU Shader:
// - Real-time 5-tap Contrast Adaptive Sharpening (CAS) for razor-sharp HD detail
// - Broadcast YCbCr chroma-key + despill for green screens (u_mode == 2)
// - Edge-preserving color-distance matte + anti-halo defringe for white/light-grey studio BG (u_mode == 0)
// - Tight sampled slate-grey chroma matte for grey BG (u_mode == 1)
// - Solid-color-preserving pure black transparency matte (u_mode == 3)
// - Full-HD vivid cinema mode with soft feathered vignette border (u_mode == 4)
// Outputs premultiplied RGBA (rgb * alpha, alpha) for 100% halo-free browser compositing!
const FRAGMENT_SHADER_SRC = `
  precision highp float;
  uniform sampler2D u_tex;
  uniform int u_mode;
  uniform vec2 u_texel;
  uniform vec3 u_bgColor;
  varying vec2 v_uv;

  vec3 toYCbCr(vec3 c) {
    float y  =  0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
    float cb = -0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b;
    float cr =  0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b;
    return vec3(y, cb, cr);
  }

  // Real-time Contrast Adaptive Sharpening (CAS) + subtle HD clarity boost
  vec3 sampleHD(vec2 uv) {
    vec3 c = texture2D(u_tex, uv).rgb;
    vec3 n = texture2D(u_tex, uv + vec2(0.0, -u_texel.y)).rgb;
    vec3 s = texture2D(u_tex, uv + vec2(0.0,  u_texel.y)).rgb;
    vec3 w = texture2D(u_tex, uv + vec2(-u_texel.x, 0.0)).rgb;
    vec3 e = texture2D(u_tex, uv + vec2( u_texel.x, 0.0)).rgb;

    vec3 mn = min(c, min(min(n, s), min(w, e)));
    vec3 mx = max(c, max(max(n, s), max(w, e)));
    vec3 blur = (n + s + w + e) * 0.25;
    vec3 detail = c - blur;

    // Adaptive gain: sharpen crisp edges strongly without amplifying compression blocks
    float localContrast = max(mx.r - mn.r, max(mx.g - mn.g, mx.b - mn.b));
    float sharpAmt = mix(0.22, 0.58, smoothstep(0.04, 0.28, localContrast));
    vec3 sharp = clamp(c + detail * sharpAmt, 0.0, 1.0);

    // Subtle vivid HD micro-contrast & color punch
    float luma = dot(sharp, vec3(0.299, 0.587, 0.114));
    vec3 vivid = mix(vec3(luma), sharp, 1.08);
    return clamp(vivid, 0.0, 1.0);
  }

  void main() {
    vec3 raw = texture2D(u_tex, v_uv).rgb;
    vec3 hd = sampleHD(v_uv);

    float r = raw.r;
    float g = raw.g;
    float b = raw.b;
    float mx = max(r, max(g, b));
    float mn = min(r, min(g, b));
    float sat = mx - mn;
    float lum = dot(raw, vec3(0.299, 0.587, 0.114));

    if (u_mode == 2) {
      // Broadcast YCbCr Green Screen Removal + Clean Despill (Whale, Fire Phoenix)
      vec3 ycc = toYCbCr(raw);
      vec3 keyYcc = toYCbCr(u_bgColor);
      float chromaDist = distance(ycc.yz, keyYcc.yz);
      float rbMax = max(r, b);
      float greenExcess = g - rbMax;

      // Primary chroma matte + fallback green-dominance matte for dark green compression shadows
      float matteChroma = smoothstep(0.095, 0.245, chromaDist);
      float matteExcess = 1.0 - smoothstep(0.045, 0.195, greenExcess) * smoothstep(0.14, 0.32, g);
      float alpha = clamp(max(matteChroma, matteExcess * 0.85), 0.0, 1.0);

      // Protect bright glowing highlights / flames even if slightly tinted
      if (alpha < 0.03) {
        gl_FragColor = vec4(0.0);
        return;
      }

      // Broadcast Despill: cleanly neutralize green edge bounce without darkening real colors
      vec3 outCol = hd;
      float hdRbMax = max(outCol.r, outCol.b);
      float spill = max(0.0, outCol.g - hdRbMax);
      float spillMask = smoothstep(0.015, 0.18, spill);
      float newG = outCol.g - spill * spillMask * 0.88;
      // Preserve perceived brightness lost from green removal
      float lumRecovery = (outCol.g - newG) * 0.26;
      outCol = clamp(vec3(outCol.r + lumRecovery * 0.7, newG, outCol.b + lumRecovery * 0.7), 0.0, 1.0);

      gl_FragColor = vec4(outCol * alpha, alpha);
      return;
    }

    if (u_mode == 0) {
      // Studio White / Light-Grey Background Removal (New Year Train, Pakistan Flag, Superbike, President)
      // Computes exact color distance to sampled border background while protecting solid colored/metallic edges
      float bgLum = dot(u_bgColor, vec3(0.299, 0.587, 0.114));
      float distBg = distance(raw, u_bgColor);

      // Check local neighborhood saturation so crisp white subject details (flag crescent/stripe, headlights)
      // immediately adjacent to vivid subject colors stay intact while pure studio background vanishes!
      vec3 n = texture2D(u_tex, v_uv + vec2(0.0, -u_texel.y * 2.0)).rgb;
      vec3 s = texture2D(u_tex, v_uv + vec2(0.0,  u_texel.y * 2.0)).rgb;
      vec3 w = texture2D(u_tex, v_uv + vec2(-u_texel.x * 2.0, 0.0)).rgb;
      vec3 e = texture2D(u_tex, v_uv + vec2( u_texel.x * 2.0, 0.0)).rgb;
      float nbSat = max(
        max(max(n.r, max(n.g, n.b)) - min(n.r, min(n.g, n.b)), max(s.r, max(s.g, s.b)) - min(s.r, min(s.g, s.b))),
        max(max(w.r, max(w.g, w.b)) - min(w.r, min(w.g, w.b)), max(e.r, max(e.g, e.b)) - min(e.r, min(e.g, e.b)))
      );

      // Pure neutral bright background close to sampled u_bgColor
      float isNeutral = 1.0 - smoothstep(0.042, 0.115, sat);
      float isNearBgLum = smoothstep(max(0.68, bgLum - 0.18), max(0.79, bgLum - 0.045), lum);
      float isCloseColor = 1.0 - smoothstep(0.09, 0.24, distBg);
      float bgProb = isNeutral * max(isNearBgLum, isCloseColor * smoothstep(0.66, 0.80, lum));

      float alpha = clamp(1.0 - bgProb, 0.0, 1.0);
      if (alpha < 0.03) {
        gl_FragColor = vec4(0.0);
        return;
      }

      // Clean white halo defringe on silhouette edge pixels without blackening highlights
      vec3 outCol = hd;
      if (alpha < 0.94 && nbSat > 0.08) {
        // Gently pull fringe pixel color away from white studio bounce toward richest neighbor hue
        vec3 darkestNb = n;
        float minNbLum = dot(n, vec3(0.299, 0.587, 0.114));
        float sl = dot(s, vec3(0.299, 0.587, 0.114)); if (sl < minNbLum) { minNbLum = sl; darkestNb = s; }
        float wl = dot(w, vec3(0.299, 0.587, 0.114)); if (wl < minNbLum) { minNbLum = wl; darkestNb = w; }
        float el = dot(e, vec3(0.299, 0.587, 0.114)); if (el < minNbLum) { minNbLum = el; darkestNb = e; }
        outCol = mix(darkestNb, outCol, smoothstep(0.18, 0.92, alpha));
      }

      gl_FragColor = vec4(outCol * alpha, alpha);
      return;
    }

    if (u_mode == 1) {
      // Tight Sampled Slate-Grey Background Removal (Christmas Santa)
      float distBg = distance(raw, u_bgColor);
      float isNeutral = 1.0 - smoothstep(0.045, 0.12, sat);
      float isBg = (1.0 - smoothstep(0.055, 0.145, distBg)) * isNeutral;
      float alpha = clamp(1.0 - isBg, 0.0, 1.0);
      if (alpha < 0.03) {
        gl_FragColor = vec4(0.0);
        return;
      }
      gl_FragColor = vec4(hd * alpha, alpha);
      return;
    }

    if (u_mode == 3) {
      // Pure-Black-Background HD Mode (Solid Metallic Gold / Neon / Fire with Clean Transparent Black)
      // Keeps mid/bright subject colors 100% solid and vivid (never ghostly like CSS screen blend!)
      float energy = max(mx, lum * 1.15);
      float alpha = smoothstep(0.035, 0.21, energy);
      if (alpha < 0.02) {
        gl_FragColor = vec4(0.0);
        return;
      }
      // Subtle glow un-premultiplication on dark anti-aliased edges so sparks & rims stay vibrant
      vec3 outCol = clamp(hd / max(pow(alpha, 0.42), 0.35), 0.0, 1.0);
      gl_FragColor = vec4(outCol * alpha, alpha);
      return;
    }

    // u_mode == 4: Full-Scene Cinematic HD Mode with Soft Feathered Outer Edge
    vec2 edge = min(v_uv, 1.0 - v_uv);
    float featherX = smoothstep(0.0, 0.045, edge.x);
    float featherY = smoothstep(0.0, 0.045, edge.y);
    float alpha = clamp(featherX * featherY, 0.0, 1.0);
    gl_FragColor = vec4(hd * alpha, alpha);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function resolveModeInt(mode: VideoKeyMode): number {
  if (mode === 'white') return 0;
  if (mode === 'grey') return 1;
  if (mode === 'green') return 2;
  if (mode === 'black') return 3;
  if (mode === 'cinematic') return 4;
  return -1;
}

function sampleVideoCorners(
  video: HTMLVideoElement,
  sampleCanvas: HTMLCanvasElement
): { mode: number; bgR: number; bgG: number; bgB: number } {
  try {
    const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sctx) return { mode: 4, bgR: 0, bgG: 0, bgB: 0 };
    sctx.drawImage(video, 0, 0, 24, 24);
    const data = sctx.getImageData(0, 0, 24, 24).data;
    // Sample 12 border points (corners + outer edges) and take median RGB for rock-solid key color
    const pts = [
      [1, 1], [22, 1], [1, 22], [22, 22],
      [6, 1], [17, 1], [6, 22], [17, 22],
      [1, 6], [1, 17], [22, 6], [22, 17],
    ];
    const rs: number[] = [];
    const gs: number[] = [];
    const bs: number[] = [];
    for (const [x, y] of pts) {
      const i = (y * 24 + x) * 4;
      rs.push(data[i]);
      gs.push(data[i + 1]);
      bs.push(data[i + 2]);
    }
    rs.sort((a, b) => a - b);
    gs.sort((a, b) => a - b);
    bs.sort((a, b) => a - b);
    const mid = Math.floor(rs.length / 2);
    const r = rs[mid];
    const g = gs[mid];
    const b = bs[mid];
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const sat = mx - mn;
    const lum = (r + g + b) / 3;

    let mode = 4; // cinematic default
    if (g > 82 && g - Math.max(r, b) > 28) {
      mode = 2; // green screen
    } else if (lum < 26 && sat < 26) {
      mode = 3; // pure black background
    } else if (lum > 188 && sat < 34) {
      mode = 0; // white / light-grey studio background
    } else if (lum >= 52 && lum <= 188 && sat < 26) {
      mode = 1; // mid-grey studio background
    }

    return { mode, bgR: r / 255, bgG: g / 255, bgB: b / 255 };
  } catch {
    return { mode: 4, bgR: 0, bgG: 0, bgB: 0 };
  }
}

/**
 * Full-HD GPU-accelerated 60fps transparent video overlay for room gifts & VIP entries.
 * - Real-time WebGL Contrast Adaptive Sharpening (CAS) at high-DPR Full HD resolution
 * - Studio-grade YCbCr green-screen, white/grey studio background, pure-black & cinematic rendering
 * - Guaranteed real audio playback via pre-unlocked Web Audio broadcast normalizer (with native fallback)
 */
export const TransparentVideoGift: React.FC<TransparentVideoGiftProps> = ({
  src,
  muted,
  volume = 1.0,
  keyMode = 'auto',
  giftId,
  giftName,
  coinPrice = 2000000,
  videoRef,
  onEnded,
  onError,
  onPlaying,
  onSoundBlocked,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  // Keep latest callbacks & metadata in refs so parent re-renders NEVER interrupt playback
  const onEndedRef = useRef(onEnded);
  const onErrorRef = useRef(onError);
  const onPlayingRef = useRef(onPlaying);
  const onSoundBlockedRef = useRef(onSoundBlocked);
  const mutedRef = useRef(muted);
  const volumeRef = useRef(volume);
  const keyModeRef = useRef(keyMode);
  const giftMetaRef = useRef({ giftId, giftName, coinPrice });
  const webAudioHandledRef = useRef(false);

  onEndedRef.current = onEnded;
  onErrorRef.current = onError;
  onPlayingRef.current = onPlaying;
  onSoundBlockedRef.current = onSoundBlocked;
  mutedRef.current = muted;
  volumeRef.current = volume;
  keyModeRef.current = keyMode;
  giftMetaRef.current = { giftId, giftName, coinPrice };

  // Sync mute/volume toggle live without restarting the video
  useEffect(() => {
    const video = localVideoRef.current;
    if (!video) return;
    if (muted) {
      stopVideoGiftRealAudio();
      video.muted = true;
      return;
    }
    if (webAudioHandledRef.current) {
      // Restart real audio synced to current video timestamp if user unmuted mid-play
      video.muted = true;
      void playVideoGiftRealAudio(src, true, {
        ...giftMetaRef.current,
        offsetSec: video.currentTime || 0,
        volume,
      });
    } else {
      video.muted = false;
      video.volume = Math.max(0, Math.min(1, volume));
    }
  }, [muted, volume, src]);

  useEffect(() => {
    const video = localVideoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    if (videoRef) {
      videoRef.current = video;
    }

    let cancelled = false;
    let rafId = 0;
    let vfcId = 0;
    let resolvedMode = resolveModeInt(keyModeRef.current);
    let bgColor: [number, number, number] =
      resolvedMode === 2
        ? [0.09, 0.66, 0.24]
        : resolvedMode === 1
        ? [0.31, 0.34, 0.35]
        : resolvedMode === 0
        ? [0.97, 0.97, 0.97]
        : [0.0, 0.0, 0.0];
    let bgSampleCount = 0;
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 24;
    sampleCanvas.height = 24;

    // Premultiplied alpha WebGL context guarantees 100% halo-free HD compositing
    const gl =
      (canvas.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      }) as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl', {
        alpha: true,
        premultipliedAlpha: true,
      }) as WebGLRenderingContext | null);

    let program: WebGLProgram | null = null;
    let texture: WebGLTexture | null = null;
    let modeUniform: WebGLUniformLocation | null = null;
    let texelUniform: WebGLUniformLocation | null = null;
    let bgColorUniform: WebGLUniformLocation | null = null;
    let ctx2d: CanvasRenderingContext2D | null = null;

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      if (vs && fs) {
        program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.deleteProgram(program);
            program = null;
          }
        }
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      }

      if (program) {
        gl.useProgram(program);
        const posBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );
        const posLoc = gl.getAttribLocation(program, 'a_pos');
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        const uvBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0]),
          gl.STATIC_DRAW
        );
        const uvLoc = gl.getAttribLocation(program, 'a_uv');
        gl.enableVertexAttribArray(uvLoc);
        gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0);

        texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

        modeUniform = gl.getUniformLocation(program, 'u_mode');
        texelUniform = gl.getUniformLocation(program, 'u_texel');
        bgColorUniform = gl.getUniformLocation(program, 'u_bgColor');
        gl.clearColor(0, 0, 0, 0);
      }
    }

    if (!gl || !program || !texture) {
      ctx2d = canvas.getContext('2d', { willReadFrequently: true });
    }

    const drawCurrentFrame = () => {
      if (cancelled || video.readyState < 2) return;
      const vw = video.videoWidth || 720;
      const vh = video.videoHeight || 1280;

      // Sample exact studio background color from early active frames (skip pure pitch-black fade-in frames)
      if (bgSampleCount < 6) {
        const sampled = sampleVideoCorners(video, sampleCanvas);
        if (resolvedMode < 0) {
          resolvedMode = sampled.mode;
        }
        const sumBg = sampled.bgR + sampled.bgG + sampled.bgB;
        if (
          (resolvedMode === 2 && sampled.bgG > Math.max(sampled.bgR, sampled.bgB) + 0.1) ||
          (resolvedMode === 0 && sumBg > 2.0) ||
          (resolvedMode === 1 && sumBg > 0.45 && sumBg < 2.2) ||
          resolvedMode === 3 ||
          resolvedMode === 4
        ) {
          bgColor = [sampled.bgR, sampled.bgG, sampled.bgB];
          bgSampleCount += 1;
        }
      }

      if (gl && program && texture) {
        // Full-HD high-DPR canvas backing size so GPU CAS sharpening produces razor-sharp output on retina phones & desktop!
        const dpr = Math.min(window.devicePixelRatio || 1, 2.25);
        const cssW = canvas.clientWidth || Math.min(window.innerWidth || 720, 720);
        const idealW = Math.round(cssW * dpr);
        const targetW = Math.max(vw, Math.min(1440, idealW));
        const targetH = Math.max(2, Math.round((vh / Math.max(1, vw)) * targetW));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
          gl.viewport(0, 0, targetW, targetH);
        }
        gl.useProgram(program);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
        if (modeUniform) gl.uniform1i(modeUniform, resolvedMode < 0 ? 4 : resolvedMode);
        if (texelUniform) gl.uniform2f(texelUniform, 1.0 / Math.max(1, vw), 1.0 / Math.max(1, vh));
        if (bgColorUniform) gl.uniform3f(bgColorUniform, bgColor[0], bgColor[1], bgColor[2]);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        return;
      }

      // Clean 2D Canvas fallback (only if device lacks WebGL)
      if (ctx2d) {
        const procW = Math.min(vw, 540);
        const procH = Math.max(2, Math.round((vh / Math.max(1, vw)) * procW));
        if (canvas.width !== procW || canvas.height !== procH) {
          canvas.width = procW;
          canvas.height = procH;
        }
        ctx2d.imageSmoothingEnabled = true;
        ctx2d.imageSmoothingQuality = 'high';
        ctx2d.drawImage(video, 0, 0, procW, procH);
        if (resolvedMode === 4) return;
        const img = ctx2d.getImageData(0, 0, procW, procH);
        const d = img.data;
        const len = d.length;
        const bR = Math.round(bgColor[0] * 255);
        const bG = Math.round(bgColor[1] * 255);
        const bB = Math.round(bgColor[2] * 255);
        for (let i = 0; i < len; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          const mx = r > g ? (r > b ? r : b) : g > b ? g : b;
          const mn = r < g ? (r < b ? r : b) : g < b ? g : b;
          const sat = mx - mn;
          const lum = (r + g + b) / 3;
          if (resolvedMode === 2) {
            const rbMax = r > b ? r : b;
            const excess = g - rbMax;
            if (g > 65 && excess > 18) {
              d[i + 3] = excess > 48 ? 0 : Math.round(((48 - excess) / 30) * 255);
              if (d[i + 3] > 0) d[i + 1] = rbMax;
            }
          } else if (resolvedMode === 0) {
            if (sat < 26 && lum > 195) {
              d[i + 3] = lum > 228 ? 0 : Math.round(((228 - lum) / 33) * 255);
            }
          } else if (resolvedMode === 1) {
            const dist = Math.hypot(r - bR, g - bG, b - bB);
            if (sat < 26 && dist < 36) {
              d[i + 3] = dist < 16 ? 0 : Math.round(((dist - 16) / 20) * 255);
            }
          } else if (resolvedMode === 3) {
            if (mx < 44) {
              d[i + 3] = mx < 12 ? 0 : Math.round(((mx - 12) / 32) * 255);
            }
          }
        }
        ctx2d.putImageData(img, 0, 0);
      }
    };

    const videoWithRvfc = video as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
      cancelVideoFrameCallback?: (id: number) => void;
    };

    const scheduleNext = () => {
      if (cancelled) return;
      if (typeof videoWithRvfc.requestVideoFrameCallback === 'function') {
        vfcId = videoWithRvfc.requestVideoFrameCallback(() => {
          drawCurrentFrame();
          scheduleNext();
        });
      } else {
        rafId = window.requestAnimationFrame(() => {
          if (!video.paused && !video.ended) {
            drawCurrentFrame();
          }
          scheduleNext();
        });
      }
    };

    const handleLoadedData = () => {
      drawCurrentFrame();
    };

    video.addEventListener('loadeddata', handleLoadedData);

    // Start guaranteed smooth HD video + real audio engine!
    // Try our pre-unlocked broadcast-normalized Web Audio MP4 player first:
    // - Never rejected after async network calls
    // - Auto-boosts quiet MP4 tracks cleanly
    // - Automatically plays rich real gift SFX if MP4 track is silent
    webAudioHandledRef.current = false;
    const startPlayback = async () => {
      if (cancelled) return;
      if (!mutedRef.current) {
        const handled = await playVideoGiftRealAudio(src, true, {
          ...giftMetaRef.current,
          offsetSec: 0,
          volume: Math.min(0.34, volumeRef.current),
        });
        if (cancelled) {
          stopVideoGiftRealAudio();
          return;
        }
        if (handled) {
          webAudioHandledRef.current = true;
          video.muted = true;
          try {
            await video.play();
          } catch {
            // ignore
          }
          return;
        }
      }

      // Fallback when AudioContext is not yet unlocked (passive visitor before first tap):
      // Keep volume gentle so mobile OS does not duck live voice room audio
      video.muted = mutedRef.current;
      video.volume = mutedRef.current ? 0 : Math.max(0, Math.min(0.26, volumeRef.current * 0.28));
      try {
        await video.play();
      } catch {
        if (!video.muted && !cancelled) {
          video.muted = true;
          onSoundBlockedRef.current?.();
          // Also attempt signature chime if AudioContext unlocks
          playGiftSignatureSound(
            giftMetaRef.current.giftId || 'video_gift',
            giftMetaRef.current.giftName || 'Gift',
            Number(giftMetaRef.current.coinPrice || 2000000),
            false
          );
          try {
            await video.play();
          } catch {
            // ignore
          }
        }
      }
    };

    void startPlayback();
    scheduleNext();

    return () => {
      cancelled = true;
      stopVideoGiftRealAudio();
      video.removeEventListener('loadeddata', handleLoadedData);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (vfcId && typeof videoWithRvfc.cancelVideoFrameCallback === 'function') {
        try {
          videoWithRvfc.cancelVideoFrameCallback(vfcId);
        } catch {
          // ignore
        }
      }
      if (gl) {
        if (texture) gl.deleteTexture(texture);
        if (program) gl.deleteProgram(program);
      }
      try {
        video.pause();
      } catch {
        // ignore
      }
      if (videoRef && videoRef.current === video) {
        videoRef.current = null;
      }
    };
  }, [src, videoRef]);

  return (
    <div className={`relative w-full h-full flex items-center justify-center pointer-events-none ${className}`}>
      {/* Keep hidden source video inside viewport (opacity 0.001) so iOS/Android never throttle decoding or audio */}
      <video
        ref={localVideoRef}
        src={src}
        autoPlay
        playsInline
        preload="auto"
        muted={muted}
        crossOrigin="anonymous"
        onPlaying={() => onPlayingRef.current?.()}
        onEnded={() => {
          stopVideoGiftRealAudio();
          onEndedRef.current?.();
        }}
        onError={() => {
          stopVideoGiftRealAudio();
          onErrorRef.current?.();
        }}
        className="absolute top-0 left-0 w-1 h-1 opacity-[0.001] pointer-events-none"
      />
      <canvas
        ref={canvasRef}
        className="max-w-full max-h-full w-auto h-full object-contain pointer-events-none select-none"
        style={{ background: 'transparent' }}
      />
    </div>
  );
};
