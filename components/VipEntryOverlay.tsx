import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Rocket, Volume2, VolumeX, X } from 'lucide-react';
import { RoomEntryEvent, VipEntryConfig } from '../types';
import { getVipEntryDefault, VIP_ENTRY_DEFAULTS } from '../constants/vipEntries';
import { getVipEmblemAsset, getVipWingBannerAsset } from '../constants/frameCatalog';
import { getSvipCardTopAsset } from '../constants/svipStyles';
import {
  getRocketEntryByTier,
  getRocketTierMeta,
  parseRocketEntryTier,
} from '../constants/rocketAssets';
import { playRocketEntryWhoosh } from '../utils/arcadeAudio';
import { VideoVipFrame } from './VideoVipFrame';
import { getVideoGiftKeyMode, TransparentVideoGift } from './TransparentVideoGift';

interface VipEntryOverlayProps {
  entry: RoomEntryEvent | null;
  vipCatalog?: VipEntryConfig[];
  soundEnabled?: boolean;
  userVolume?: number;
  onComplete: (entryId: string) => void;
}

function isSafariOnlyBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/i.test(ua);
}

/** Real-time HTML5 Canvas animated Rocket Entry flight (transparent rocket + blazing thruster plume + speed streaks + shockwave rings) */
const AnimatedRocketEntryCanvas: React.FC<{ tier: number }> = ({ tier }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const entryMeta = useMemo(() => getRocketEntryByTier(tier), [tier]);
  const tierMeta = useMemo(() => getRocketTierMeta(tier), [tier]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rocketImg = new Image();
    let imgReady = false;
    rocketImg.onload = () => {
      imgReady = true;
    };
    rocketImg.src = entryMeta.rocketSpriteUrl;

    interface TrailParticle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      life: number;
      maxLife: number;
      kind: 'fire' | 'spark';
    }
    interface SpeedStreak {
      x: number;
      y: number;
      len: number;
      speed: number;
      alpha: number;
    }

    const particles: TrailParticle[] = [];
    const streaks: SpeedStreak[] = [];
    const startMs = performance.now();
    let lastMs = startMs;
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, window.innerWidth);
      const h = Math.max(480, window.innerHeight);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    for (let i = 0; i < 34; i++) {
      streaks.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        len: 40 + Math.random() * 110,
        speed: 450 + Math.random() * 680,
        alpha: 0.16 + Math.random() * 0.42,
      });
    }

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastMs) / 1000));
      lastMs = now;
      const elapsed = (now - startMs) / 1000;
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // Luminous radial tier aura behind the arrival
      const auraGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, Math.max(w, h) * 0.58);
      auraGrad.addColorStop(0, entryMeta.glowRgba.replace(/[\d.]+\)$/, '0.32)'));
      auraGrad.addColorStop(0.5, entryMeta.glowRgba.replace(/[\d.]+\)$/, '0.12)'));
      auraGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = auraGrad;
      ctx.fillRect(0, 0, w, h);

      // Diagonal supersonic speed streaks
      ctx.save();
      ctx.lineCap = 'round';
      for (const s of streaks) {
        s.x -= s.speed * dt * 0.7;
        s.y += s.speed * dt * 0.7;
        if (s.x < -140 || s.y > h + 140) {
          s.x = Math.random() * (w + 220);
          s.y = -60 - Math.random() * 140;
        }
        ctx.strokeStyle = entryMeta.secondaryColor;
        ctx.globalAlpha = s.alpha;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + s.len * 0.7, s.y - s.len * 0.7);
        ctx.stroke();
      }
      ctx.restore();

      // Smooth 3-phase flight path: sweep in diagonally -> hover proudly in center -> blast upward & out!
      let rx = w * 0.5;
      let ry = h * 0.44;
      let angleRad = 0.62;
      let scale = 1;
      if (elapsed < 1.15) {
        const p = elapsed / 1.15;
        const ease = 1 - Math.pow(1 - p, 3);
        rx = -w * 0.25 + (w * 0.75) * ease;
        ry = h * 0.85 - (h * 0.42) * ease;
        angleRad = 0.72 - 0.58 * ease;
        scale = 0.72 + 0.34 * ease;
      } else if (elapsed < 4.2) {
        const hoverT = elapsed - 1.15;
        rx = w * 0.5 + Math.sin(hoverT * 2.4) * 14;
        ry = h * 0.43 + Math.cos(hoverT * 3.1) * 10;
        angleRad = 0.14 + Math.sin(hoverT * 2.1) * 0.06;
        scale = 1.06 + Math.sin(hoverT * 4.5) * 0.03;
      } else {
        const outP = Math.min(1, (elapsed - 4.2) / 1.35);
        const easeIn = outP * outP * outP;
        rx = w * 0.5 + w * 0.45 * easeIn;
        ry = h * 0.43 - h * 0.95 * easeIn;
        angleRad = 0.14 + 0.45 * easeIn;
        scale = 1.06 + 0.18 * easeIn;
      }

      // Expanding shockwave rings when rocket reaches center showcase
      if (elapsed > 0.85 && elapsed < 3.6) {
        for (let rIdx = 0; rIdx < 2; rIdx++) {
          const ringT = (elapsed - 0.85 - rIdx * 0.55) / 1.6;
          if (ringT > 0 && ringT < 1) {
            ctx.save();
            ctx.strokeStyle = rIdx === 0 ? entryMeta.primaryColor : '#ffffff';
            ctx.globalAlpha = (1 - ringT) * 0.58;
            ctx.lineWidth = 3.5 * (1 - ringT) + 1;
            ctx.beginPath();
            ctx.arc(w * 0.5, h * 0.44, 38 + ringT * Math.min(w, h) * 0.44, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      const spriteH = Math.min(h * 0.48, Math.max(210, w * 0.58)) * scale;
      const spriteW = spriteH * tierMeta.aspectRatio;

      // Spawn fire & spark trail particles behind the rocket's tail vector
      const tailDist = spriteH * 0.48;
      const tailX = rx - Math.sin(angleRad) * tailDist;
      const tailY = ry + Math.cos(angleRad) * tailDist;
      const dirX = -Math.sin(angleRad);
      const dirY = Math.cos(angleRad);

      for (let i = 0; i < 4; i++) {
        const spread = (Math.random() - 0.5) * spriteW * 0.34;
        const perpX = Math.cos(angleRad) * spread;
        const perpY = Math.sin(angleRad) * spread;
        const speed = 150 + Math.random() * 210;
        particles.push({
          x: tailX + perpX,
          y: tailY + perpY,
          vx: dirX * speed + (Math.random() - 0.5) * 45,
          vy: dirY * speed + (Math.random() - 0.5) * 45,
          r: 8 + Math.random() * 14,
          life: 0,
          maxLife: 0.36 + Math.random() * 0.32,
          kind: i === 3 ? 'spark' : 'fire',
        });
      }

      // Draw fire & spark particles
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        const pRatio = 1 - pt.life / pt.maxLife;
        if (pt.kind === 'spark') {
          ctx.fillStyle = '#fef08a';
          ctx.globalAlpha = pRatio * 0.95;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(1.5, pt.r * 0.2 * pRatio), 0, Math.PI * 2);
          ctx.fill();
        } else {
          const rad = pt.r * (0.4 + pRatio * 0.9);
          const fg = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, rad);
          fg.addColorStop(0, '#ffffff');
          fg.addColorStop(0.35, '#fde047');
          fg.addColorStop(0.7, entryMeta.primaryColor);
          fg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = fg;
          ctx.globalAlpha = pRatio * 0.85;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Draw transparent Rocket sprite with glowing thruster cones
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(angleRad);

      // Blazing thruster cone behind nozzles
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const flicker = 0.85 + Math.sin(elapsed * 42) * 0.15;
      const flameLen = spriteH * (0.48 + 0.14 * flicker);
      const flameGrad = ctx.createLinearGradient(0, spriteH * 0.42, 0, spriteH * 0.42 + flameLen);
      flameGrad.addColorStop(0, '#ffffff');
      flameGrad.addColorStop(0.28, '#fef08a');
      flameGrad.addColorStop(0.62, entryMeta.primaryColor);
      flameGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-spriteW * 0.24, spriteH * 0.44);
      ctx.quadraticCurveTo(0, spriteH * 0.44 + flameLen * 1.15, spriteW * 0.24, spriteH * 0.44);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (imgReady) {
        ctx.shadowColor = entryMeta.glowRgba;
        ctx.shadowBlur = 24;
        if (tier === 2) {
          ctx.filter = 'hue-rotate(92deg) saturate(1.25)';
        } else if (tier === 4) {
          ctx.filter = 'hue-rotate(82deg) saturate(1.35)';
        }
        ctx.drawImage(rocketImg, -spriteW / 2, -spriteH / 2, spriteW, spriteH);
      }
      ctx.restore();

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [tier, entryMeta, tierMeta]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 w-full h-full"
    />
  );
};

export const VipEntryOverlay: React.FC<VipEntryOverlayProps> = ({
  entry,
  vipCatalog,
  soundEnabled = true,
  userVolume = 0.85,
  onComplete,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const soundEnabledRef = useRef(soundEnabled);
  const userVolumeRef = useRef(userVolume);
  const entryIdRef = useRef<string | null>(entry?.id || null);
  const timersRef = useRef<{ fade?: number; finish?: number }>({});

  onCompleteRef.current = onComplete;
  soundEnabledRef.current = soundEnabled;
  userVolumeRef.current = userVolume;
  entryIdRef.current = entry?.id || null;

  const [videoFailed, setVideoFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);

  const rocketEntryTier = useMemo(() => {
    if (!entry) return null;
    return (
      parseRocketEntryTier(entry.equippedVehicle) ||
      parseRocketEntryTier(entry.selectedEntryId) ||
      parseRocketEntryTier(entry.entryConfig?.videoUrl) ||
      null
    );
  }, [entry]);

  const rocketEntryMeta = useMemo(
    () => (rocketEntryTier ? getRocketEntryByTier(rocketEntryTier) : null),
    [rocketEntryTier]
  );

  const resolvedLevel = useMemo(() => {
    if (!entry) return 1;
    const raw = entry.vipLevel || entry.svipLevel || 1;
    return Math.max(1, Math.min(7, Math.trunc(raw)));
  }, [entry]);

  const defaultMeta = useMemo(() => getVipEntryDefault(resolvedLevel), [resolvedLevel]);

  const config: VipEntryConfig = useMemo(() => {
    const fromEvent = entry?.entryConfig;
    const fromCatalog = vipCatalog?.find((c) => c.vipLevel === resolvedLevel);
    const base = fromEvent || fromCatalog;
    return {
      vipLevel: resolvedLevel,
      entryName: rocketEntryMeta?.name || base?.entryName || defaultMeta.entryName,
      subtitle: rocketEntryMeta?.subtitle || base?.subtitle || defaultMeta.subtitle,
      imageUrl: base?.imageUrl || defaultMeta.imageUrl,
      videoUrl: base?.videoUrl || defaultMeta.videoUrl,
      soundUrl: base?.soundUrl || defaultMeta.soundUrl,
      duration: rocketEntryMeta
        ? rocketEntryMeta.duration
        : base?.duration && base.duration >= 2
        ? base.duration
        : defaultMeta.duration,
      soundVolume:
        base?.soundVolume !== undefined ? Math.max(0, Math.min(1, base.soundVolume)) : defaultMeta.soundVolume,
      enabled: base?.enabled ?? true,
      updatedAt: base?.updatedAt || '',
    };
  }, [entry, vipCatalog, resolvedLevel, defaultMeta, rocketEntryMeta]);

  const isWebmVideo = useMemo(() => /\.webm(\?|$)/i.test(config.videoUrl || ''), [config.videoUrl]);
  const skipWebmForSafariAlpha = isWebmVideo && isSafariOnlyBrowser();
  const videoKeyMode = useMemo(
    () => getVideoGiftKeyMode(undefined, config.videoUrl),
    [config.videoUrl]
  );

  const finishEntrySmoothly = (targetId: string) => {
    if (completedRef.current || entryIdRef.current !== targetId) return;
    completedRef.current = true;
    if (timersRef.current.fade) window.clearTimeout(timersRef.current.fade);
    if (timersRef.current.finish) window.clearTimeout(timersRef.current.finish);
    setIsFadingOut(true);
    window.setTimeout(() => {
      onCompleteRef.current(targetId);
    }, 320);
  };

  // Sync audio mute/volume changes live without ever restarting or interrupting the playing entry video
  useEffect(() => {
    const effectiveVol = Math.max(0, Math.min(1, userVolume * config.soundVolume));
    const useEmbeddedVideoAudio = Boolean(!config.soundUrl && soundEnabled && effectiveVol > 0);
    const vid = videoRef.current;
    if (vid && !soundBlocked) {
      vid.muted = !useEmbeddedVideoAudio;
      if (useEmbeddedVideoAudio) vid.volume = effectiveVol;
    }
    const aud = audioRef.current;
    if (aud) {
      aud.muted = !(soundEnabled && effectiveVol > 0);
      if (soundEnabled && effectiveVol > 0) aud.volume = effectiveVol;
    }
  }, [soundEnabled, userVolume, config.soundVolume, config.soundUrl, soundBlocked]);

  useEffect(() => {
    if (!entry) return;
    const activeEntryId = entry.id;
    completedRef.current = false;
    const willUseVideo = Boolean(!rocketEntryTier && config.videoUrl && !skipWebmForSafariAlpha);
    setVideoFailed(!willUseVideo);
    setVideoReady(false);
    setIsFadingOut(false);
    setSoundBlocked(false);

    // For Rocket Canvas or Image-only fallback entries, use the configured duration;
    // For video entries, let the FULL video play smoothly to onEnded, with a generous safety watchdog!
    const fallbackDurationMs = Math.max(3000, Math.min(16000, Math.round(config.duration * 1000)));
    const videoWatchdogMs = Math.max(20000, Math.round((config.duration + 12) * 1000));
    const activeTimerMs = willUseVideo ? videoWatchdogMs : fallbackDurationMs;
    const fadeLeadMs = Math.max(400, activeTimerMs - 450);

    if (rocketEntryTier) {
      playRocketEntryWhoosh(soundEnabledRef.current && userVolumeRef.current > 0, rocketEntryTier);
    } else {
      const effectiveVol = Math.max(0, Math.min(1, userVolumeRef.current * config.soundVolume));
      const useEmbeddedVideoAudio = Boolean(!config.soundUrl && soundEnabledRef.current && effectiveVol > 0);

      // Plain native <video> playback (TransparentVideoGift handles its own smooth autoplay)
      if (willUseVideo && !videoKeyMode) {
        const vid = videoRef.current;
        if (vid) {
          try {
            vid.muted = !useEmbeddedVideoAudio;
            if (useEmbeddedVideoAudio) {
              vid.volume = effectiveVol;
            }
            const p = vid.play();
            if (p && typeof p.catch === 'function') {
              p.catch(() => {
                if (useEmbeddedVideoAudio) {
                  vid.muted = true;
                  setSoundBlocked(true);
                  const fallbackPlay = vid.play();
                  if (fallbackPlay && typeof fallbackPlay.catch === 'function') {
                    fallbackPlay.catch(() => setVideoFailed(true));
                  }
                } else {
                  setVideoFailed(true);
                }
              });
            }
          } catch {
            setVideoFailed(true);
          }
        }
      }

      // Synchronize separate Sound Effect playback cleanly when soundUrl is set
      const aud = audioRef.current;
      if (aud && soundEnabledRef.current && effectiveVol > 0 && config.soundUrl) {
        try {
          aud.volume = effectiveVol;
          aud.currentTime = 0;
          const ap = aud.play();
          if (ap && typeof ap.catch === 'function') {
            ap.catch(() => {
              setSoundBlocked(true);
            });
          }
        } catch {
          setSoundBlocked(true);
        }
      }
    }

    timersRef.current.fade = window.setTimeout(() => {
      setIsFadingOut(true);
    }, fadeLeadMs);

    timersRef.current.finish = window.setTimeout(() => {
      if (!completedRef.current) {
        completedRef.current = true;
        onCompleteRef.current(activeEntryId);
      }
    }, activeTimerMs);

    const vidCleanup = videoRef.current;
    const audCleanup = audioRef.current;
    return () => {
      if (timersRef.current.fade) window.clearTimeout(timersRef.current.fade);
      if (timersRef.current.finish) window.clearTimeout(timersRef.current.finish);
      if (vidCleanup) {
        try {
          vidCleanup.pause();
        } catch {
          // ignore
        }
      }
      if (audCleanup) {
        try {
          audCleanup.pause();
        } catch {
          // ignore
        }
      }
    };
  }, [
    entry?.id,
    rocketEntryTier,
    config.videoUrl,
    config.soundUrl,
    config.duration,
    config.soundVolume,
    skipWebmForSafariAlpha,
    videoKeyMode,
  ]);

  if (!entry) return null;

  const themeMeta = VIP_ENTRY_DEFAULTS[resolvedLevel - 1] || defaultMeta;
  const hasVideo = Boolean(!rocketEntryTier && !videoFailed && config.videoUrl && !skipWebmForSafariAlpha);
  const hasImage = Boolean(!rocketEntryTier && config.imageUrl && config.imageUrl.trim());
  const showImageBackdrop = hasImage && (!hasVideo || !videoReady);
  const effectiveVol = Math.max(0, Math.min(1, userVolume * config.soundVolume));
  const useEmbeddedVideoAudio = Boolean(!config.soundUrl && soundEnabled && effectiveVol > 0);

  const triggerFinishNow = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    if (timersRef.current.fade) window.clearTimeout(timersRef.current.fade);
    if (timersRef.current.finish) window.clearTimeout(timersRef.current.finish);
    onCompleteRef.current(entry.id);
  };

  return (
    <div
      className={`fixed inset-0 z-[75] w-screen h-[100dvh] transition-opacity duration-300 pointer-events-none select-none overflow-hidden ${
        isFadingOut ? 'opacity-0' : 'opacity-100'
      }`}
      aria-live="polite"
    >
      {/* Optional Preview-Only Dismiss Button */}
      {entry.isPreview && (
        <button
          type="button"
          onClick={triggerFinishNow}
          className="pointer-events-auto fixed top-4 right-4 z-[85] px-3 py-1.5 rounded-full bg-black/70 border border-amber-300/50 text-white text-xs font-extrabold flex items-center gap-1 shadow-lg hover:bg-black"
          aria-label="Close Preview"
        >
          <X className="w-3.5 h-3.5" /> Close
        </button>
      )}

      {/* Full-Room-Screen Entry Stage: Animated Rocket Entry OR Classic VIP/Store Entry */}
      {rocketEntryTier && rocketEntryMeta ? (
        <div className="absolute inset-0 w-full h-full">
          <AnimatedRocketEntryCanvas tier={rocketEntryTier} />
        </div>
      ) : (
        <div className="absolute inset-0 w-full h-full bg-transparent">
          {hasImage && (
            <img
              src={config.imageUrl}
              alt={config.entryName}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
                showImageBackdrop ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}

          {hasVideo && videoKeyMode ? (
            <TransparentVideoGift
              key={`${entry.id}_${config.videoUrl}`}
              src={config.videoUrl}
              muted={!useEmbeddedVideoAudio}
              volume={effectiveVol}
              keyMode={videoKeyMode}
              videoRef={videoRef}
              onPlaying={() => setVideoReady(true)}
              onSoundBlocked={() => setSoundBlocked(true)}
              onEnded={() => finishEntrySmoothly(entry.id)}
              onError={() => setVideoFailed(true)}
              className="absolute inset-0 w-full h-full"
            />
          ) : hasVideo ? (
            <video
              key={`${entry.id}_${config.videoUrl}`}
              ref={videoRef}
              src={config.videoUrl}
              playsInline
              muted={!useEmbeddedVideoAudio}
              autoPlay
              preload="auto"
              onCanPlay={() => setVideoReady(true)}
              onPlaying={() => setVideoReady(true)}
              onEnded={() => finishEntrySmoothly(entry.id)}
              onError={() => setVideoFailed(true)}
              className={`absolute inset-0 w-full h-full object-contain sm:object-cover transition-opacity duration-200 ${
                videoReady ? 'opacity-100' : 'opacity-0'
              }`}
              style={{ mixBlendMode: 'screen' }}
            />
          ) : null}
        </div>
      )}

      {/* Sleek Floating Royal Nameplate Ribbon Layered at Bottom of Full-Screen Entry */}
      <div className="absolute bottom-8 inset-x-0 z-20 px-3 flex flex-col items-center">
        {rocketEntryTier && rocketEntryMeta ? (
          <div className="relative z-20 px-4 py-2.5 rounded-full bg-gradient-to-r from-black/88 via-[#1f0b36]/95 to-black/88 backdrop-blur-md border-2 flex items-center gap-3 max-w-[94vw] shadow-[0_8px_36px_rgba(0,0,0,0.65)]"
            style={{
              borderColor: rocketEntryMeta.primaryColor,
              boxShadow: `0 0 32px ${rocketEntryMeta.glowRgba}`,
            }}
          >
            <VideoVipFrame
              src={entry.avatarUrl}
              name={entry.username}
              svipLevel={entry.svipLevel}
              vipLevel={entry.vipLevel}
              selectedFrameId={entry.equippedFrame || `frame_rocket_${rocketEntryTier}`}
              equippedFrame={entry.equippedFrame || `frame_rocket_${rocketEntryTier}`}
              frameEquipped={true}
              size="sm"
              showBadge={false}
            />
            <div className="min-w-0 flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-sm sm:text-base font-black text-white drop-shadow truncate max-w-[140px] sm:max-w-[200px]">
                  {entry.username}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full bg-gradient-to-r ${rocketEntryMeta.accentGradient} text-black text-[10px] font-black whitespace-nowrap shrink-0 flex items-center gap-1`}
                >
                  <Rocket className="w-2.5 h-2.5" />
                  LV{rocketEntryTier} ROCKET
                </span>
              </div>
              <span className="text-[10px] font-bold text-amber-200/90 truncate">
                {rocketEntryMeta.name} · {rocketEntryMeta.subtitle}
              </span>
            </div>
            {soundEnabled && !soundBlocked ? (
              <Volume2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
          </div>
        ) : (
          <>
            {(getSvipCardTopAsset(resolvedLevel) || getVipWingBannerAsset(resolvedLevel)) && (
              <img
                src={getSvipCardTopAsset(resolvedLevel) || getVipWingBannerAsset(resolvedLevel) || undefined}
                alt={`SVIP ${resolvedLevel} Entry Crest`}
                className="pointer-events-none w-[210px] sm:w-[245px] h-auto max-h-[76px] object-contain -mb-2 drop-shadow-[0_6px_16px_rgba(0,0,0,0.75)]"
              />
            )}
            <div className="relative z-20 px-4 py-2 rounded-full bg-gradient-to-r from-black/85 via-[#240d3d]/92 to-black/85 backdrop-blur-md border border-amber-300/65 shadow-[0_6px_30px_rgba(251,191,36,0.45)] flex items-center gap-2.5 max-w-[92vw]">
              <VideoVipFrame
                src={entry.avatarUrl}
                name={entry.username}
                svipLevel={entry.svipLevel}
                vipLevel={entry.vipLevel}
                equippedFrame={entry.equippedFrame}
                frameEquipped={entry.frameEquipped}
                size="xs"
                showBadge={false}
              />
              <img
                src={getVipEmblemAsset(resolvedLevel).url}
                alt={getVipEmblemAsset(resolvedLevel).title}
                className="w-6 h-6 rounded-full object-contain bg-black/45 border border-amber-300/45 p-0.5 shrink-0"
              />
              <div className="min-w-0 flex items-center gap-2">
                <span className="font-display text-sm sm:text-base font-black bg-gradient-to-r from-amber-100 via-yellow-300 to-orange-400 bg-clip-text text-transparent drop-shadow-[0_1px_6px_rgba(251,191,36,0.65)] truncate max-w-[130px] sm:max-w-[190px]">
                  {entry.username}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full bg-gradient-to-r ${themeMeta.accentGradient} text-black text-[10px] font-black whitespace-nowrap shrink-0 flex items-center gap-1`}
                >
                  <Crown className="w-2.5 h-2.5" />
                  {!config.soundUrl ? config.entryName : themeMeta.shortTitle}
                </span>
                {soundEnabled && !soundBlocked ? (
                  <Volume2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Synchronized Audio Element (only mounted when a separate audio track URL is configured) */}
      {!rocketEntryTier && config.soundUrl && config.soundUrl.trim() ? (
        <audio
          ref={audioRef}
          key={`${entry.id}_${config.soundUrl}`}
          src={config.soundUrl.trim()}
          preload="auto"
          onError={() => setSoundBlocked(true)}
        />
      ) : null}
    </div>
  );
};

