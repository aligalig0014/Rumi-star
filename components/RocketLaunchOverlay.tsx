import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Coins, Crown, Sparkles, Trophy, Volume2, X } from 'lucide-react';
import type { RoomRocketLaunchEvent } from '../types';
import { VideoVipFrame } from './VideoVipFrame';
import {
  playRocketCountdownTick,
  playRocketLaunchSound,
  playRocketRewardChime,
} from '../utils/arcadeAudio';
import {
  getRocketTierMeta,
  normalizeRocketTier,
  type RocketTierVisualMeta,
} from '../constants/rocketAssets';

interface RocketLaunchOverlayProps {
  event: RoomRocketLaunchEvent | null;
  currentUserId: string;
  soundEnabled: boolean;
  hideVisuals?: boolean;
  onComplete: (eventId: string) => void;
}

type RocketStagePhase = 'countdown' | 'launching' | 'reward';

const COUNTDOWN_SECONDS = 4; // Synchronized 4 -> 3 -> 2 -> 1 countdown
const COUNTDOWN_STEP_MS = 1000;
const COUNTDOWN_TOTAL_MS = COUNTDOWN_SECONDS * COUNTDOWN_STEP_MS; // 4000ms
const IGNITION_HOLD_MS = 1050; // Hold-down engine roar & smoke buildup before liftoff
const BUILTIN_LAUNCH_MS = 4850; // Total ignition + full-room supersonic liftoff
const VIDEO_MAX_FALLBACK_MS = 9500;
const REWARD_MS = 2600;

const POPUP_COINS = [
  { left: '10%', coinX: '-16px', delay: '0ms' },
  { left: '24%', coinX: '10px', delay: '180ms' },
  { left: '42%', coinX: '-8px', delay: '90ms' },
  { left: '62%', coinX: '14px', delay: '260ms' },
  { left: '78%', coinX: '-12px', delay: '140ms' },
  { left: '90%', coinX: '8px', delay: '320ms' },
];

interface FireParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  temp: number; // 0..1 hotter = whiter/yellower
}

interface SmokeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  grow: number;
  life: number;
  maxLife: number;
  lit: number; // fire illumination intensity 0..1
}

interface SparkParticle {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  hue: number;
}

interface RocketFlightCanvasProps {
  tierMeta: RocketTierVisualMeta;
  phase: 'countdown' | 'launching';
  phaseStartedAtMs: number;
  countDigit: number;
}

/**
 * 60fps transparent HTML5 Canvas Rocket Physics + Real Multi-Nozzle Exhaust Fire Engine.
 * Zero black background — composites directly over the live voice room.
 */
const RocketFlightCanvas: React.FC<RocketFlightCanvasProps> = ({
  tierMeta,
  phase,
  phaseStartedAtMs,
  countDigit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spriteRef = useRef<HTMLImageElement | null>(null);
  const stateRef = useRef({
    phase,
    phaseStartedAtMs,
    countDigit,
    tierMeta,
  });

  stateRef.current = { phase, phaseStartedAtMs, countDigit, tierMeta };

  // Preload transparent rocket PNG sprite
  useEffect(() => {
    let active = true;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (active) spriteRef.current = img;
    };
    img.src = tierMeta.imageUrl;
    return () => {
      active = false;
    };
  }, [tierMeta.imageUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fireParticles: FireParticle[] = [];
    const smokeParticles: SmokeParticle[] = [];
    const sparkParticles: SparkParticle[] = [];

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTs = performance.now();

    const drawNozzleFlame = (
      nx: number,
      ny: number,
      nozzleWidth: number,
      plumeLength: number,
      thrust: number,
      timeSec: number,
      nozzleIdx: number
    ) => {
      if (thrust <= 0.03 || plumeLength <= 4) return;

      const flickerA = Math.sin(timeSec * 46 + nozzleIdx * 2.1) * 0.09;
      const flickerB = Math.cos(timeSec * 73 + nozzleIdx * 4.3) * 0.06;
      const sway = Math.sin(timeSec * 31 + nozzleIdx * 1.7) * nozzleWidth * 0.14 * thrust;
      const len = plumeLength * (1 + flickerA + flickerB);
      const baseW = Math.max(6, nozzleWidth * (0.95 + thrust * 0.45));

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // 1. Wide radiant heat bloom directly around nozzle lip & upper plume
      const bloomRadius = Math.max(baseW * 2.5, len * 0.44);
      const bloomGrad = ctx.createRadialGradient(
        nx,
        ny + len * 0.14,
        baseW * 0.15,
        nx,
        ny + len * 0.18,
        bloomRadius
      );
      bloomGrad.addColorStop(0, `rgba(255, 245, 190, ${0.58 * thrust})`);
      bloomGrad.addColorStop(0.32, `rgba(255, 138, 28, ${0.42 * thrust})`);
      bloomGrad.addColorStop(0.68, `rgba(234, 56, 18, ${0.18 * thrust})`);
      bloomGrad.addColorStop(1, 'rgba(234, 56, 18, 0)');
      ctx.fillStyle = bloomGrad;
      ctx.beginPath();
      ctx.arc(nx, ny + len * 0.16, bloomRadius, 0, Math.PI * 2);
      ctx.fill();

      // 2. Outer blazing crimson-orange turbulent fire envelope
      const outerGrad = ctx.createLinearGradient(nx, ny - 4, nx + sway, ny + len);
      outerGrad.addColorStop(0, `rgba(255, 224, 120, ${0.92 * thrust})`);
      outerGrad.addColorStop(0.26, `rgba(255, 126, 20, ${0.88 * thrust})`);
      outerGrad.addColorStop(0.64, `rgba(239, 54, 16, ${0.65 * thrust})`);
      outerGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');

      ctx.fillStyle = outerGrad;
      ctx.beginPath();
      ctx.moveTo(nx - baseW * 0.56, ny - 2);
      ctx.bezierCurveTo(
        nx - baseW * 0.96,
        ny + len * 0.28,
        nx - baseW * 0.62 + sway * 0.6,
        ny + len * 0.72,
        nx + sway,
        ny + len
      );
      ctx.bezierCurveTo(
        nx + baseW * 0.62 + sway * 0.6,
        ny + len * 0.72,
        nx + baseW * 0.96,
        ny + len * 0.28,
        nx + baseW * 0.56,
        ny - 2
      );
      ctx.closePath();
      ctx.fill();

      // 3. Intense golden-yellow mid-core supersonic flame jet
      const midLen = len * 0.74;
      const midGrad = ctx.createLinearGradient(nx, ny - 2, nx + sway * 0.5, ny + midLen);
      midGrad.addColorStop(0, `rgba(255, 255, 245, ${0.98 * thrust})`);
      midGrad.addColorStop(0.28, `rgba(254, 240, 138, ${0.94 * thrust})`);
      midGrad.addColorStop(0.7, `rgba(251, 146, 60, ${0.72 * thrust})`);
      midGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');

      ctx.fillStyle = midGrad;
      ctx.beginPath();
      ctx.moveTo(nx - baseW * 0.4, ny - 2);
      ctx.bezierCurveTo(
        nx - baseW * 0.58,
        ny + midLen * 0.34,
        nx - baseW * 0.3 + sway * 0.4,
        ny + midLen * 0.78,
        nx + sway * 0.5,
        ny + midLen
      );
      ctx.bezierCurveTo(
        nx + baseW * 0.3 + sway * 0.4,
        ny + midLen * 0.78,
        nx + baseW * 0.58,
        ny + midLen * 0.34,
        nx + baseW * 0.4,
        ny - 2
      );
      ctx.closePath();
      ctx.fill();

      // 4. White-hot inner plasma core + realistic supersonic Mach Shock Diamonds
      const coreLen = len * 0.42;
      const coreGrad = ctx.createLinearGradient(nx, ny - 2, nx, ny + coreLen);
      coreGrad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, 0.98 * thrust)})`);
      coreGrad.addColorStop(0.55, `rgba(255, 250, 210, ${0.88 * thrust})`);
      coreGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.moveTo(nx - baseW * 0.27, ny - 2);
      ctx.quadraticCurveTo(nx - baseW * 0.22, ny + coreLen * 0.55, nx + sway * 0.2, ny + coreLen);
      ctx.quadraticCurveTo(nx + baseW * 0.22, ny + coreLen * 0.55, nx + baseW * 0.27, ny - 2);
      ctx.closePath();
      ctx.fill();

      if (thrust > 0.45) {
        const diamondCount = 4;
        for (let d = 0; d < diamondCount; d += 1) {
          const frac = (d + 0.45) / (diamondCount + 0.5);
          const dy = ny + coreLen * frac * 1.15;
          const dw = baseW * (0.28 - d * 0.045) * (0.9 + Math.sin(timeSec * 65 + d * 1.9) * 0.14);
          const dh = Math.max(4, coreLen * 0.13);
          const alpha = Math.max(0, (0.82 - d * 0.16) * thrust);
          ctx.fillStyle = `rgba(255, 252, 235, ${alpha})`;
          ctx.beginPath();
          ctx.moveTo(nx + sway * frac * 0.25, dy - dh);
          ctx.lineTo(nx + sway * frac * 0.25 + dw, dy);
          ctx.lineTo(nx + sway * frac * 0.25, dy + dh);
          ctx.lineTo(nx + sway * frac * 0.25 - dw, dy);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.restore();
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const timeSec = now / 1000;

      const { phase: curPhase, phaseStartedAtMs: startMs, countDigit: curDigit, tierMeta: meta } =
        stateRef.current;

      // Clear to 100% transparent so live voice room remains fully visible behind the rocket
      ctx.clearRect(0, 0, width, height);

      // Compute responsive rocket dimensions so rocket + fire fills the full room screen dramatically
      const targetHeight = Math.min(height * 0.68, Math.max(330, width * 0.96));
      const spriteHeight = Math.min(targetHeight, 640);
      const spriteWidth = spriteHeight * meta.aspectRatio;

      // Pad floor near bottom of room (leaving room below nozzles for visible roaring fire + smoke)
      const floorY = height - 14;
      const padBottomY = height * 0.80; // bottom of rocket nozzles during countdown/ignition

      let rocketBottomY = padBottomY;
      let thrust = 0.22;
      let rumbleAmp = 0.8;
      let ignitionFlash = 0;
      let liftoffProgress = 0;

      if (curPhase === 'countdown') {
        // Ramp pre-ignition fire & smoke progressively from 4 -> 3 -> 2 -> 1
        const stepProgress = (COUNTDOWN_SECONDS - Math.max(1, Math.min(COUNTDOWN_SECONDS, curDigit))) / (COUNTDOWN_SECONDS - 1);
        thrust = 0.16 + stepProgress * 0.42;
        rumbleAmp = 0.5 + stepProgress * 2.2;
        rocketBottomY = padBottomY + Math.sin(timeSec * 3.8) * 2.5;
      } else {
        const elapsedMs = Math.max(0, Date.now() - startMs);
        if (elapsedMs < IGNITION_HOLD_MS) {
          // Explosive main engine ignition + hold-down thrust build
          const holdU = elapsedMs / IGNITION_HOLD_MS;
          thrust = 0.78 + Math.min(0.28, holdU * 0.35);
          rumbleAmp = 3.2 + holdU * 2.4;
          // Initial blast flash during first 350ms
          ignitionFlash = Math.max(0, 1 - elapsedMs / 380);
          // Slight heavy hover lift as clamps release
          rocketBottomY = padBottomY - Math.pow(holdU, 2.2) * 34;
        } else {
          // Real physics exponential liftoff climb all the way out of the top of the room
          const flightDuration = Math.max(1800, BUILTIN_LAUNCH_MS - IGNITION_HOLD_MS);
          const u = Math.min(1.15, (elapsedMs - IGNITION_HOLD_MS) / flightDuration);
          liftoffProgress = Math.min(1, u);
          const totalClimbDistance = padBottomY + spriteHeight * 1.45;
          const curve = 0.06 * u + 0.94 * Math.pow(Math.max(0, u), 2.55);
          rocketBottomY = padBottomY - 34 - totalClimbDistance * curve;
          thrust = 1.08 + Math.min(0.35, liftoffProgress * 0.35);
          rumbleAmp = Math.max(0.8, 3.8 * (1 - liftoffProgress * 0.75));
        }
      }

      const jitterX = (Math.random() - 0.5) * 2 * rumbleAmp;
      const jitterY = (Math.random() - 0.5) * 1.6 * rumbleAmp;

      const rocketCenterX = width * 0.5 + jitterX;
      const rocketTopY = rocketBottomY - spriteHeight + jitterY;
      const rocketLeftX = rocketCenterX - spriteWidth * 0.5;

      // Ground proximity factor (1 when near launchpad floor -> 0 when high in sky)
      const nozzleBaseY = rocketTopY + spriteHeight * 0.97;
      const distToFloor = Math.max(0, floorY - nozzleBaseY);
      const groundFactor = Math.max(0, Math.min(1, 1 - distToFloor / (height * 0.42)));

      // Spawn realistic volumetric exhaust smoke, roaring fireballs & molten sparks from EVERY nozzle
      if (rocketTopY < height + 100 && nozzleBaseY > -spriteHeight * 0.8) {
        for (let nIdx = 0; nIdx < meta.nozzles.length; nIdx += 1) {
          const nz = meta.nozzles[nIdx];
          const nx = rocketLeftX + spriteWidth * nz.x;
          const ny = rocketTopY + spriteHeight * nz.y;
          const nw = spriteWidth * nz.width;

          // Fire particles shooting out of each nozzle
          const fireCount = curPhase === 'launching' ? 4 : thrust > 0.32 ? 2 : 1;
          for (let f = 0; f < fireCount; f += 1) {
            if (fireParticles.length < 240) {
              fireParticles.push({
                x: nx + (Math.random() - 0.5) * nw * 0.65,
                y: ny + Math.random() * 8,
                vx: (Math.random() - 0.5) * (48 + thrust * 95),
                vy: (260 + Math.random() * 340) * (0.65 + thrust * 0.75) * nz.power,
                size: Math.max(7, nw * (0.45 + Math.random() * 0.55)),
                life: 0,
                maxLife: 0.22 + Math.random() * 0.24,
                temp: 0.75 + Math.random() * 0.25,
              });
            }
          }

          // Volumetric smoke clouds billowing below fire & rolling outward at ground level
          const smokeProb = curPhase === 'launching' ? 0.92 : 0.4 + thrust * 0.4;
          if (Math.random() < smokeProb && smokeParticles.length < 150) {
            const sideDir =
              nIdx === 0 && meta.nozzles.length > 1
                ? -1
                : nIdx === meta.nozzles.length - 1 && meta.nozzles.length > 1
                ? 1
                : Math.random() < 0.5
                ? -1
                : 1;
            const spreadSpeed =
              groundFactor > 0.2
                ? sideDir * (75 + Math.random() * 195) * (0.5 + groundFactor * 0.9)
                : (Math.random() - 0.5) * 90;

            smokeParticles.push({
              x: nx + (Math.random() - 0.5) * nw * 0.9,
              y: ny + Math.min(distToFloor, 35 + Math.random() * 75 * thrust),
              vx: spreadSpeed,
              vy: groundFactor > 0.35 ? 45 + Math.random() * 70 : 120 + Math.random() * 140,
              radius: Math.max(16, nw * (0.85 + Math.random() * 0.8)),
              grow: 55 + Math.random() * 75,
              life: 0,
              maxLife: 0.95 + Math.random() * 0.85,
              lit: Math.min(1, 0.55 + thrust * 0.45),
            });
          }

          // Glowing high-velocity molten sparks blasting downward
          const sparkCount = curPhase === 'launching' ? 3 : thrust > 0.3 ? 1 : 0;
          for (let s = 0; s < sparkCount; s += 1) {
            if (sparkParticles.length < 180) {
              const sx = nx + (Math.random() - 0.5) * nw * 0.85;
              const sy = ny + Math.random() * 12;
              sparkParticles.push({
                x: sx,
                y: sy,
                prevX: sx,
                prevY: sy,
                vx: (Math.random() - 0.5) * (130 + thrust * 240),
                vy: (320 + Math.random() * 480) * (0.6 + thrust * 0.65),
                size: 1.4 + Math.random() * 2.4,
                life: 0,
                maxLife: 0.45 + Math.random() * 0.55,
                hue: 26 + Math.random() * 28, // fiery orange -> gold -> white-yellow
              });
            }
          }
        }
      }

      // --- LAYER 1: Volumetric Exhaust Smoke Clouds (lit from inside by rocket fire) ---
      for (let i = smokeParticles.length - 1; i >= 0; i -= 1) {
        const sp = smokeParticles[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          smokeParticles.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        // Deflect smoke outward horizontally when it hits the bottom floor of the room!
        if (sp.y > floorY - 8) {
          sp.y = floorY - 8;
          sp.vy = -Math.abs(sp.vy) * 0.16;
          sp.vx += (sp.x < width * 0.5 ? -1 : 1) * 260 * dt;
        }
        sp.vx *= 0.965;
        sp.vy *= 0.96;
        sp.radius += sp.grow * dt;

        const progress = sp.life / sp.maxLife;
        const fadeIn = Math.min(1, progress * 4.5);
        const fadeOut = Math.pow(1 - progress, 1.55);
        const alpha = fadeIn * fadeOut * 0.42;

        // Inner firelight fades as smoke cools & expands
        const fireWarmth = Math.max(0, sp.lit * (1 - progress * 1.15));
        const r = Math.round(175 + fireWarmth * 80);
        const g = Math.round(165 + fireWarmth * 25 - (1 - fireWarmth) * 25);
        const b = Math.round(170 - fireWarmth * 95);

        const grad = ctx.createRadialGradient(sp.x, sp.y, sp.radius * 0.1, sp.x, sp.y, sp.radius);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha})`);
        grad.addColorStop(0.55, `rgba(${Math.round(r * 0.82)}, ${Math.round(g * 0.74)}, ${Math.round(b * 0.76)}, ${alpha * 0.55})`);
        grad.addColorStop(1, 'rgba(120, 115, 130, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // --- LAYER 2: Ground Fire Splash & Warm Launchpad Glow (transparent — no black!) ---
      if (groundFactor > 0.04 && thrust > 0.18) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const splashW = spriteWidth * (1.2 + thrust * 1.45) * (0.65 + groundFactor * 0.5);
        const splashH = 44 + thrust * 42 * groundFactor;
        const splashGrad = ctx.createRadialGradient(
          rocketCenterX,
          floorY,
          8,
          rocketCenterX,
          floorY,
          splashW
        );
        splashGrad.addColorStop(0, `rgba(255, 245, 200, ${0.58 * groundFactor * thrust})`);
        splashGrad.addColorStop(0.32, `rgba(255, 130, 24, ${0.42 * groundFactor * thrust})`);
        splashGrad.addColorStop(0.7, `rgba(234, 62, 16, ${0.16 * groundFactor * thrust})`);
        splashGrad.addColorStop(1, 'rgba(234, 62, 16, 0)');

        ctx.save();
        ctx.translate(rocketCenterX, floorY);
        ctx.scale(1, splashH / Math.max(1, splashW));
        ctx.fillStyle = splashGrad;
        ctx.beginPath();
        ctx.arc(0, 0, splashW, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.restore();
      }

      // --- LAYER 3: Dynamic Fire Particles (turbulent combustion plumes below nozzles) ---
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = fireParticles.length - 1; i >= 0; i -= 1) {
        const fp = fireParticles[i];
        fp.life += dt;
        if (fp.life >= fp.maxLife) {
          fireParticles.splice(i, 1);
          continue;
        }
        fp.x += fp.vx * dt;
        fp.y += fp.vy * dt;
        if (fp.y > floorY - 4) {
          fp.y = floorY - 4;
          fp.vy = -Math.abs(fp.vy) * 0.12;
          fp.vx += (fp.x < rocketCenterX ? -1 : 1) * 520 * dt;
        }
        const p = fp.life / fp.maxLife;
        const curSize = fp.size * (1 + p * 0.85) * (1 - p * 0.35);
        const a = Math.pow(1 - p, 1.35) * 0.72;
        const g = ctx.createRadialGradient(fp.x, fp.y, 1, fp.x, fp.y, curSize);
        if (p < 0.35) {
          g.addColorStop(0, `rgba(255, 255, 235, ${a})`);
          g.addColorStop(0.45, `rgba(255, 200, 65, ${a * 0.88})`);
          g.addColorStop(1, 'rgba(249, 115, 22, 0)');
        } else {
          g.addColorStop(0, `rgba(255, 165, 35, ${a * 0.9})`);
          g.addColorStop(0.55, `rgba(234, 58, 18, ${a * 0.65})`);
          g.addColorStop(1, 'rgba(180, 20, 10, 0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(fp.x, fp.y, curSize, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // --- LAYER 4: Primary Multi-Nozzle Roaring Rocket Flames ---
      const basePlumeLen =
        curPhase === 'launching'
          ? spriteHeight * (0.58 + thrust * 0.52 + liftoffProgress * 0.65)
          : spriteHeight * (0.14 + thrust * 0.42);

      for (let nIdx = 0; nIdx < meta.nozzles.length; nIdx += 1) {
        const nz = meta.nozzles[nIdx];
        const nx = rocketLeftX + spriteWidth * nz.x;
        const ny = rocketTopY + spriteHeight * nz.y;
        const nw = spriteWidth * nz.width;
        drawNozzleFlame(
          nx,
          ny,
          nw,
          basePlumeLen * nz.power,
          Math.min(1.25, thrust * nz.power),
          timeSec,
          nIdx
        );
      }

      // --- LAYER 5: Crisp Transparent PNG Rocket Body (ZERO black background!) ---
      const sprite = spriteRef.current;
      if (sprite && sprite.complete && sprite.naturalWidth > 0) {
        ctx.save();
        // Warm realistic fire underlighting reflection around the rocket hull
        ctx.shadowColor =
          curPhase === 'launching'
            ? 'rgba(255, 150, 40, 0.85)'
            : meta.glowRgba;
        ctx.shadowBlur = curPhase === 'launching' ? 28 : 16;
        ctx.shadowOffsetY = 6;
        ctx.drawImage(sprite, rocketLeftX, rocketTopY, spriteWidth, spriteHeight);
        ctx.restore();
      }

      // --- LAYER 6: Nozzle Rim Incandescent Ignition Flash (blends nozzles into fire naturally) ---
      if (thrust > 0.2) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let nIdx = 0; nIdx < meta.nozzles.length; nIdx += 1) {
          const nz = meta.nozzles[nIdx];
          const nx = rocketLeftX + spriteWidth * nz.x;
          const ny = rocketTopY + spriteHeight * nz.y;
          const nw = spriteWidth * nz.width;
          const rimGrad = ctx.createRadialGradient(nx, ny + 2, 1, nx, ny + 4, nw * 1.15);
          rimGrad.addColorStop(0, `rgba(255, 255, 240, ${Math.min(0.92, thrust * 0.72)})`);
          rimGrad.addColorStop(0.45, `rgba(255, 195, 70, ${Math.min(0.55, thrust * 0.42)})`);
          rimGrad.addColorStop(1, 'rgba(255, 120, 20, 0)');
          ctx.fillStyle = rimGrad;
          ctx.beginPath();
          ctx.arc(nx, ny + 3, nw * 1.15, 0, Math.PI * 2);
          ctx.fill();
        }

        // Explosive initial ignition flash right at liftoff start
        if (ignitionFlash > 0.01) {
          const flashR = Math.max(spriteWidth * 1.45, 220);
          const fGrad = ctx.createRadialGradient(
            rocketCenterX,
            nozzleBaseY,
            10,
            rocketCenterX,
            nozzleBaseY,
            flashR
          );
          fGrad.addColorStop(0, `rgba(255, 255, 235, ${ignitionFlash * 0.88})`);
          fGrad.addColorStop(0.4, `rgba(255, 175, 50, ${ignitionFlash * 0.55})`);
          fGrad.addColorStop(1, 'rgba(255, 90, 20, 0)');
          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.arc(rocketCenterX, nozzleBaseY, flashR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // --- LAYER 7: High-Speed Glowing Sparks & Molten Embers ---
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = sparkParticles.length - 1; i >= 0; i -= 1) {
        const sk = sparkParticles[i];
        sk.life += dt;
        if (sk.life >= sk.maxLife) {
          sparkParticles.splice(i, 1);
          continue;
        }
        sk.prevX = sk.x;
        sk.prevY = sk.y;
        sk.x += sk.vx * dt;
        sk.y += sk.vy * dt;
        sk.vy += 260 * dt; // slight gravity drag
        if (sk.y > floorY) {
          sk.y = floorY;
          sk.vy = -Math.abs(sk.vy) * (0.28 + Math.random() * 0.25);
          sk.vx += (sk.x < rocketCenterX ? -1 : 1) * (160 + Math.random() * 240);
        }
        const a = Math.max(0, 1 - sk.life / sk.maxLife);
        ctx.strokeStyle = `hsla(${sk.hue}, 100%, ${65 + a * 30}%, ${a})`;
        ctx.lineWidth = sk.size;
        ctx.beginPath();
        ctx.moveTo(sk.prevX, sk.prevY);
        ctx.lineTo(sk.x, sk.y);
        ctx.stroke();
      }
      ctx.restore();

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none"
    />
  );
};

export const RocketLaunchOverlay: React.FC<RocketLaunchOverlayProps> = ({
  event,
  currentUserId,
  soundEnabled,
  hideVisuals = false,
  onComplete,
}) => {
  const [phase, setPhase] = useState<RocketStagePhase>('countdown');
  const [phaseStartedAtMs, setPhaseStartedAtMs] = useState<number>(() => Date.now());
  const [countDigit, setCountDigit] = useState<number>(COUNTDOWN_SECONDS);
  const [videoMutedFallback, setVideoMutedFallback] = useState<boolean>(false);
  const [videoFailed, setVideoFailed] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rewardTriggeredRef = useRef<boolean>(false);
  const rewardTimerRef = useRef<number | null>(null);
  const endTimerRef = useRef<number | null>(null);

  const rocketTier = useMemo(() => {
    if (!event) return 1;
    return normalizeRocketTier(event.rocketTier || ((event.cycleNumber - 1) % 5) + 1);
  }, [event]);

  const tierMeta = useMemo(() => getRocketTierMeta(rocketTier), [rocketTier]);
  const hasCustomVideo = Boolean(event?.videoUrl && !videoFailed);

  const clearPhaseTimers = useCallback(() => {
    if (rewardTimerRef.current !== null) {
      window.clearTimeout(rewardTimerRef.current);
      rewardTimerRef.current = null;
    }
    if (endTimerRef.current !== null) {
      window.clearTimeout(endTimerRef.current);
      endTimerRef.current = null;
    }
  }, []);

  const enterRewardPhase = useCallback(
    (eventId: string) => {
      if (rewardTriggeredRef.current) return;
      rewardTriggeredRef.current = true;
      clearPhaseTimers();
      setPhase('reward');
      playRocketRewardChime(soundEnabled);
      endTimerRef.current = window.setTimeout(() => {
        onComplete(eventId);
      }, REWARD_MS);
    },
    [clearPhaseTimers, onComplete, soundEnabled]
  );

  // Main synchronized 4-second countdown -> transparent full-room realistic launch timeline
  useEffect(() => {
    if (!event) return;

    rewardTriggeredRef.current = false;
    setPhase('countdown');
    setPhaseStartedAtMs(Date.now());
    setCountDigit(COUNTDOWN_SECONDS);
    setVideoMutedFallback(false);
    setVideoFailed(false);
    clearPhaseTimers();

    const timers: number[] = [];

    // 4 -> 3 -> 2 -> 1 (exact 4-second countdown)
    playRocketCountdownTick(soundEnabled, 4);
    for (let step = 1; step < COUNTDOWN_SECONDS; step += 1) {
      const nextDigit = COUNTDOWN_SECONDS - step;
      timers.push(
        window.setTimeout(() => {
          setCountDigit(nextDigit);
          playRocketCountdownTick(soundEnabled, nextDigit);
        }, step * COUNTDOWN_STEP_MS)
      );
    }

    // Main Engine Ignition & Liftoff at 4.0s
    timers.push(
      window.setTimeout(() => {
        setPhase('launching');
        setPhaseStartedAtMs(Date.now());
        if (!event.videoUrl) {
          playRocketLaunchSound(soundEnabled, BUILTIN_LAUNCH_MS / 1000);
        }

        rewardTimerRef.current = window.setTimeout(
          () => enterRewardPhase(event.id),
          event.videoUrl ? VIDEO_MAX_FALLBACK_MS : BUILTIN_LAUNCH_MS
        );
      }, COUNTDOWN_TOTAL_MS)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      clearPhaseTimers();
    };
  }, [event, soundEnabled, clearPhaseTimers, enterRewardPhase]);

  // Attempt native unmuted playback for uploaded real rocket MP4 video
  useEffect(() => {
    if (!event || phase !== 'launching' || !hasCustomVideo) return;
    const vid = videoRef.current;
    if (!vid) return;

    let cancelled = false;
    vid.currentTime = 0;
    vid.volume = 1;
    vid.muted = !soundEnabled;

    const tryPlay = async () => {
      try {
        await vid.play();
        if (!cancelled) setVideoMutedFallback(false);
      } catch {
        try {
          vid.muted = true;
          await vid.play();
          if (!cancelled && soundEnabled) {
            setVideoMutedFallback(true);
          }
        } catch {
          if (!cancelled) {
            setVideoFailed(true);
            playRocketLaunchSound(soundEnabled, BUILTIN_LAUNCH_MS / 1000);
          }
        }
      }
    };
    void tryPlay();

    return () => {
      cancelled = true;
      try {
        vid.pause();
      } catch {
        // ignore
      }
    };
  }, [event, phase, hasCustomVideo, soundEnabled]);

  const handleUnmuteVideo = () => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = false;
    vid.volume = 1;
    vid.play().catch(() => undefined);
    setVideoMutedFallback(false);
  };

  const featuredWinner = useMemo(() => {
    if (!event || event.winners.length === 0) return null;
    const myWin = event.winners.find((w) => w.userId === currentUserId);
    return myWin || event.winners[0];
  }, [event, currentUserId]);

  if (!event || hideVisuals) return null;

  return (
    <div
      className={`fixed inset-0 z-[85] flex items-center justify-center overflow-hidden ${
        phase === 'reward'
          ? 'bg-black/55 backdrop-blur-[2px] px-3'
          : 'bg-transparent pointer-events-none'
      }`}
    >
      {/* TRANSPARENT REAL-TIME CANVAS ROCKET + LIVE ROARING FIRE & SMOKE (Countdown + Liftoff) */}
      {(phase === 'countdown' || (phase === 'launching' && !hasCustomVideo)) && (
        <RocketFlightCanvas
          tierMeta={tierMeta}
          phase={phase}
          phaseStartedAtMs={phaseStartedAtMs}
          countDigit={countDigit}
        />
      )}

      {/* PRE-LAUNCH 4 -> 3 -> 2 -> 1 SYNCHRONIZED COUNTDOWN (Floats cleanly above warming rocket) */}
      {phase === 'countdown' && (
        <div className="fixed top-[12%] inset-x-0 z-20 flex flex-col items-center justify-center gap-2 pointer-events-none px-4">
          <div
            className="w-28 h-28 sm:w-32 sm:h-32 rounded-full p-1"
            style={{
              background: tierMeta.isFinal
                ? 'linear-gradient(135deg, #fde047 0%, #f59e0b 45%, #111827 100%)'
                : `linear-gradient(135deg, ${tierMeta.accentHex} 0%, #fbbf24 55%, #ec4899 100%)`,
              boxShadow: `0 0 42px ${tierMeta.glowRgba}`,
            }}
          >
            <div className="w-full h-full rounded-full bg-[#090d24]/85 backdrop-blur-md flex flex-col items-center justify-center border border-amber-200/65">
              <span className="text-[9.5px] font-black uppercase tracking-widest text-amber-200">
                {tierMeta.badge} · Launch
              </span>
              <span
                key={countDigit}
                className="font-display text-5xl sm:text-6xl font-black text-amber-300 drop-shadow-[0_0_22px_rgba(251,191,36,0.95)] tabular-nums animate-bounce-in leading-none"
              >
                {countDigit}
              </span>
            </div>
          </div>
          <div className="px-4 py-1 rounded-full bg-[#070b1e]/80 backdrop-blur-md border border-amber-300/60 text-[11px] sm:text-xs font-black text-white shadow-xl text-center">
            {tierMeta.isFinal
              ? 'BLACK & GOLD FINAL ROCKET'
              : `LV${rocketTier} ${tierMeta.shortTheme.toUpperCase()} ROCKET`}{' '}
            · {countDigit}s
          </div>
        </div>
      )}

      {/* CUSTOM UPLOADED VIDEO (BLACK BACKGROUND REMOVED VIA SCREEN BLENDING OVER LIVE ROOM) */}
      {phase === 'launching' && hasCustomVideo && event.videoUrl && (
        <div className="fixed inset-0 w-full h-full bg-transparent overflow-hidden pointer-events-none flex items-center justify-center">
          <video
            ref={videoRef}
            src={event.videoUrl}
            playsInline
            autoPlay
            preload="auto"
            onEnded={() => enterRewardPhase(event.id)}
            onError={() => {
              setVideoFailed(true);
              playRocketLaunchSound(soundEnabled, BUILTIN_LAUNCH_MS / 1000);
            }}
            className="w-full h-full object-contain mix-blend-screen"
          />
          {videoMutedFallback && (
            <button
              type="button"
              onClick={handleUnmuteVideo}
              className="pointer-events-auto fixed bottom-16 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-amber-400 text-black font-black text-xs shadow-[0_0_24px_rgba(251,191,36,0.9)] flex items-center gap-1.5 animate-pulse"
            >
              <Volume2 className="w-4 h-4" />
              <span>Tap for Real Rocket Sound</span>
            </button>
          )}
        </div>
      )}

      {/* SUBTLE TOP LAUNCH BANNER DURING LIFTOFF */}
      {phase === 'launching' && (
        <div className="fixed top-6 inset-x-4 z-20 flex justify-center pointer-events-none">
          <div className="px-4 py-1.5 rounded-full bg-[#070b1f]/75 backdrop-blur-md border border-amber-300/70 shadow-[0_0_26px_rgba(251,191,36,0.5)] text-center">
            <div className="text-[11px] sm:text-xs font-black tracking-wide text-amber-200 flex items-center justify-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>
                {tierMeta.badge} · {tierMeta.shortTheme.toUpperCase()} ROCKET LAUNCH · #{event.cycleNumber}
              </span>
            </div>
            <div className="text-[10px] font-bold text-cyan-200/90">
              Triggered by {event.triggerUsername}
            </div>
          </div>
        </div>
      )}

      {/* PHASE 3: SYNCHRONIZED REWARD POPUP */}
      {phase === 'reward' && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="animate-rocket-reward2s relative w-full max-w-[360px] rounded-3xl bg-gradient-to-b from-[#23104c]/95 via-[#150d34]/95 to-[#0b071e]/98 border-2 border-amber-300/80 shadow-[0_18px_60px_rgba(168,85,247,0.55),0_0_32px_rgba(56,189,248,0.35)] p-4 text-white overflow-hidden"
        >
          {/* Animated Golden Coins Burst */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-24 overflow-hidden">
            {POPUP_COINS.map((c, idx) => (
              <span
                key={idx}
                className="animate-rocket-coin absolute top-4 text-base drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]"
                style={
                  {
                    left: c.left,
                    animationDelay: c.delay,
                    '--coin-x': c.coinX,
                  } as React.CSSProperties
                }
              >
                🪙
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onComplete(event.id)}
            aria-label="Close Rocket Reward"
            className="absolute top-3 right-3 p-1 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 z-20"
          >
            <X className="w-3.5 h-3.5" />
          </button>

          {/* Header */}
          <div className="relative z-10 text-center space-y-1 mb-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-gradient-to-r from-amber-400/25 via-fuchsia-500/25 to-cyan-400/25 border border-amber-300/60 text-[10px] font-black text-amber-200 uppercase tracking-wider">
              <Trophy className="w-3 h-3 text-amber-300" />
              <span>{tierMeta.badge} Rocket Rewards · #{event.cycleNumber}</span>
            </div>
          </div>

          {/* Highlighted Winner Card */}
          {featuredWinner ? (
            <div className="relative z-10 rounded-2xl bg-gradient-to-br from-amber-500/20 via-purple-600/25 to-cyan-500/20 border border-amber-300/50 p-3 space-y-2.5 mb-2.5">
              <div className="flex items-center gap-3">
                <VideoVipFrame
                  src={featuredWinner.avatarUrl}
                  name={featuredWinner.username}
                  svipLevel={featuredWinner.svipLevel}
                  equippedFrame={featuredWinner.equippedFrame}
                  selectedFrameId={featuredWinner.selectedFrameId}
                  frameEquipped={featuredWinner.frameEquipped}
                  size="sm"
                  showBadge={false}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-black uppercase tracking-wide text-cyan-300">
                    {featuredWinner.userId === currentUserId
                      ? `Your Reward · ${featuredWinner.roleLabel}`
                      : featuredWinner.roleLabel}
                  </div>
                  <div className="text-sm font-black text-white truncate">
                    {featuredWinner.username}
                  </div>
                  <div className="flex items-center gap-1 text-lg font-black text-amber-300 tabular-nums">
                    <Coins className="w-4 h-4 text-yellow-300 shrink-0" />
                    <span>+{featuredWinner.totalCoins.toLocaleString()}</span>
                    <span className="text-[10px] font-bold text-amber-100/80">Total</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-center">
                <div className="rounded-xl bg-black/45 border border-fuchsia-400/35 px-2 py-1.5">
                  <div className="text-[9.5px] font-bold text-fuchsia-200">Entry Frame (29%)</div>
                  <div className="text-xs font-black text-amber-200 tabular-nums">
                    +{featuredWinner.entryFrameCoins.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl bg-black/45 border border-cyan-400/35 px-2 py-1.5">
                  <div className="text-[9.5px] font-bold text-cyan-200">Backup Coins</div>
                  <div className="text-xs font-black text-cyan-200 tabular-nums">
                    +{featuredWinner.backupCoins.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center text-xs text-slate-300 mb-2.5">
              Rocket launched! No eligible senders met the qualification threshold.
            </div>
          )}

          {/* Full Eligible Winner Breakdown */}
          {event.winners.length > 0 && (
            <div className="relative z-10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-extrabold text-slate-300 px-0.5">
                <span>Total Reward Breakdown</span>
                <span className="text-amber-300 tabular-nums">
                  +{event.totalDistributedCoins.toLocaleString()} Coins
                </span>
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {event.winners.slice(0, 4).map((w) => (
                  <div
                    key={`${w.userId}_${w.rank}`}
                    className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 border text-[11px] ${
                      w.userId === currentUserId
                        ? 'bg-amber-400/15 border-amber-300/60'
                        : 'bg-white/5 border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-gradient-to-br from-amber-400 to-fuchsia-500 text-black text-[10px] font-black flex items-center justify-center shrink-0">
                        {w.rank === 1 ? <Crown className="w-3 h-3" /> : `#${w.rank}`}
                      </span>
                      <VideoVipFrame
                        src={w.avatarUrl}
                        name={w.username}
                        svipLevel={w.svipLevel}
                        equippedFrame={w.equippedFrame}
                        selectedFrameId={w.selectedFrameId}
                        frameEquipped={w.frameEquipped}
                        size="xs"
                        showBadge={false}
                      />
                      <div className="min-w-0">
                        <div className="font-extrabold text-white truncate max-w-[115px]">
                          {w.username}
                        </div>
                        <div className="text-[9px] text-cyan-200/90 truncate">
                          EF +{w.entryFrameCoins.toLocaleString()} · Bk +{w.backupCoins.toLocaleString()}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-black text-amber-300 tabular-nums">
                        +{w.totalCoins.toLocaleString()}
                      </div>
                      <div className="text-[8.5px] text-slate-400 tabular-nums">
                        Sent {w.coinsSent.toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
