let sharedCtx: AudioContext | null = null;
const decodedVideoAudioCache = new Map<string, AudioBuffer | null>();
const decodedVideoAudioInFlight = new Map<string, Promise<AudioBuffer | null>>();

let activeVideoAudioSource: AudioBufferSourceNode | null = null;
let activeVideoAudioGain: GainNode | null = null;
let activeVideoAudioToken = 0;

function getCtx(): AudioContext | null {
  try {
    if (!sharedCtx || sharedCtx.state === 'closed') {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctor) sharedCtx = new Ctor({ latencyHint: 'interactive' });
    }
    if (sharedCtx && sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => undefined);
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function unlockArcadeAudio() {
  const ctx = getCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => undefined);
  }
}

export function isArcadeAudioUnlocked(): boolean {
  return Boolean(sharedCtx && sharedCtx.state === 'running');
}

export function stopVideoGiftRealAudio() {
  activeVideoAudioToken += 1;
  if (activeVideoAudioSource) {
    try {
      activeVideoAudioSource.onended = null;
      activeVideoAudioSource.stop();
      activeVideoAudioSource.disconnect();
    } catch {
      // ignore
    }
    activeVideoAudioSource = null;
  }
  if (activeVideoAudioGain) {
    try {
      activeVideoAudioGain.disconnect();
    } catch {
      // ignore
    }
    activeVideoAudioGain = null;
  }
}

async function fetchAndDecodeVideoAudio(url: string, ctx: AudioContext): Promise<AudioBuffer | null> {
  if (decodedVideoAudioCache.has(url)) {
    return decodedVideoAudioCache.get(url) ?? null;
  }
  const existing = decodedVideoAudioInFlight.get(url);
  if (existing) return existing;

  const task = (async (): Promise<AudioBuffer | null> => {
    try {
      const resp = await fetch(url, { credentials: 'same-origin' });
      if (!resp.ok) return null;
      const buf = await resp.arrayBuffer();
      if (!buf || buf.byteLength < 512) return null;
      const decoded = await ctx.decodeAudioData(buf.slice(0));
      // Keep cache bounded to 14 clips so browser memory stays lean
      if (decodedVideoAudioCache.size >= 14) {
        const oldestKey = decodedVideoAudioCache.keys().next().value;
        if (oldestKey) decodedVideoAudioCache.delete(oldestKey);
      }
      decodedVideoAudioCache.set(url, decoded);
      return decoded;
    } catch {
      decodedVideoAudioCache.set(url, null);
      return null;
    } finally {
      decodedVideoAudioInFlight.delete(url);
    }
  })();

  decodedVideoAudioInFlight.set(url, task);
  return task;
}

function measureAudioBufferLoudness(buffer: AudioBuffer): { peak: number; rms: number } {
  const channels = Math.min(2, buffer.numberOfChannels);
  if (channels <= 0 || buffer.length <= 0) return { peak: 0, rms: 0 };
  // Sample cleanly across up to 8 seconds with stride so analysis takes < 1ms
  const maxSamples = Math.min(buffer.length, Math.floor(buffer.sampleRate * 8));
  const step = Math.max(1, Math.floor(maxSamples / 16000));
  let peak = 0;
  let sumSq = 0;
  let count = 0;
  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < maxSamples; i += step) {
      const v = Math.abs(data[i]);
      if (v > peak) peak = v;
      sumSq += v * v;
      count += 1;
    }
  }
  return { peak, rms: count > 0 ? Math.sqrt(sumSq / count) : 0 };
}

/**
 * Decodes and plays the REAL original audio track from a video gift MP4 through
 * the pre-unlocked Web Audio engine with broadcast loudness normalization.
 * - Never blocked by mobile/desktop autoplay policy once user interacted anywhere.
 * - Automatically boosts quiet MP4 tracks (-28 dB .. -20 dB) cleanly via compressor.
 * - Automatically plays cinematic signature SFX if an MP4's audio track is completely silent.
 * Returns true if Web Audio handled playback (caller should keep <video muted={true}>),
 * or false if AudioContext is still locked (caller should try native unmuted <video>).
 */
export async function playVideoGiftRealAudio(
  videoUrl: string,
  enabled: boolean,
  options?: {
    giftId?: string;
    giftName?: string;
    coinPrice?: number;
    offsetSec?: number;
    volume?: number;
  }
): Promise<boolean> {
  stopVideoGiftRealAudio();
  if (!enabled || !videoUrl) return true;

  const ctx = getCtx();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // still locked
    }
  }
  if (ctx.state !== 'running') {
    return false;
  }

  const myToken = activeVideoAudioToken;
  const decoded = await fetchAndDecodeVideoAudio(videoUrl, ctx);
  if (myToken !== activeVideoAudioToken) {
    // Superseded or stopped while decoding
    return true;
  }

  if (!decoded) {
    // Fallback to realistic cinematic gift SFX so gift is NEVER silent
    playGiftSignatureSound(
      options?.giftId || 'video_gift',
      options?.giftName || 'Luxury Gift',
      Number(options?.coinPrice || 2000000),
      true
    );
    return true;
  }

  const { peak, rms } = measureAudioBufferLoudness(decoded);
  if (peak < 0.004 || rms < 0.0008) {
    // Video MP4 has a completely silent/empty audio track — play rich real gift SFX instead!
    playGiftSignatureSound(
      options?.giftId || 'video_gift',
      options?.giftName || 'Luxury Gift',
      Number(options?.coinPrice || 2000000),
      true
    );
    return true;
  }

  try {
    const now = ctx.currentTime;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, now);
    compressor.knee.setValueAtTime(10, now);
    compressor.ratio.setValueAtTime(6, now);
    compressor.attack.setValueAtTime(0.003, now);
    compressor.release.setValueAtTime(0.15, now);
    compressor.connect(ctx.destination);

    // Keep gift sound crisp yet clearly softer than live room voices (never ducks or drowns out speakers)
    const targetRms = 0.085;
    const autoBoost = Math.max(0.45, Math.min(1.5, targetRms / Math.max(0.025, rms)));
    const userVol = Math.max(0, Math.min(0.42, options?.volume ?? 0.34));

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(autoBoost * userVol, now);
    gain.connect(compressor);

    const src = ctx.createBufferSource();
    src.buffer = decoded;
    src.connect(gain);

    const safeOffset = Math.max(0, Math.min(Math.max(0, decoded.duration - 0.15), options?.offsetSec || 0));
    activeVideoAudioSource = src;
    activeVideoAudioGain = gain;
    src.onended = () => {
      if (activeVideoAudioSource === src) {
        activeVideoAudioSource = null;
        activeVideoAudioGain = null;
      }
    };
    src.start(now, safeOffset);
    return true;
  } catch {
    return false;
  }
}

export function playArcadeTone(
  enabled: boolean,
  freq: number,
  dur = 0.08,
  type: OscillatorType = 'triangle',
  volume = 0.06
) {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch {
    // ignore
  }
}

export function playGiftSignatureSound(
  giftId: string,
  giftName: string,
  coinPrice = 1000,
  enabled = true
) {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const key = `${giftId}:${giftName}`.toLowerCase();
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }

  try {
    const now = ctx.currentTime;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, now);
    compressor.knee.setValueAtTime(10, now);
    compressor.ratio.setValueAtTime(6, now);
    compressor.connect(ctx.destination);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.32, now);
    master.connect(compressor);

    const isTrainOrFestive = /train|new_year|new year|santa|christmas|firework/.test(key);
    const isRide = /car|bike|lambo|yacht|chopper|helicopter|porsche|mustang|rolls|ship|express/.test(key);
    const isMythic = /dragon|phoenix|whale|lion|tiger|galaxy|castle|throne|crown|palace|president/.test(key);
    const isRomantic = /rose|love|heart|ring|teddy|panda|bestie|flag|pakistan/.test(key);

    if (isTrainOrFestive) {
      // Rich celebratory firework burst + dual-tone royal horn + sparkling chimes
      const dur = 1.6;
      const noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (Math.random() < 0.015 ? 1.0 : 0.25);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1900, now);
      bp.Q.setValueAtTime(0.7, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.01, now);
      ng.gain.linearRampToValueAtTime(0.28, now + 0.08);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(master);
      noise.start(now);
      noise.stop(now + dur);

      [311.13, 392.0, 466.16, 622.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx < 2 ? 'sawtooth' : 'triangle';
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1600, now);
        osc.frequency.setValueAtTime(freq, now + idx * 0.09);
        g.gain.setValueAtTime(0.001, now + idx * 0.09);
        g.gain.linearRampToValueAtTime(idx < 2 ? 0.14 : 0.18, now + idx * 0.09 + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.55);
        osc.connect(lp);
        lp.connect(g);
        g.connect(master);
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.6);
      });
      return;
    }

    if (isRide) {
      // Throaty V10 supercar/bike engine roar + turbo whoosh + metallic victory ping
      const engine1 = ctx.createOscillator();
      const engine2 = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      engine1.type = 'sawtooth';
      engine2.type = 'triangle';
      const baseFreq = 78 + (hash % 32);
      engine1.frequency.setValueAtTime(baseFreq, now);
      engine1.frequency.exponentialRampToValueAtTime(baseFreq * 3.1, now + 0.42);
      engine1.frequency.exponentialRampToValueAtTime(baseFreq * 1.85, now + 0.95);
      engine2.frequency.setValueAtTime(baseFreq * 1.5, now);
      engine2.frequency.exponentialRampToValueAtTime(baseFreq * 4.5, now + 0.42);
      engine2.frequency.exponentialRampToValueAtTime(baseFreq * 2.6, now + 0.95);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, now);
      lp.frequency.exponentialRampToValueAtTime(2200, now + 0.42);
      lp.frequency.exponentialRampToValueAtTime(700, now + 0.95);
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      engine1.connect(lp);
      engine2.connect(lp);
      lp.connect(gain);
      gain.connect(master);
      engine1.start(now);
      engine2.start(now);
      engine1.stop(now + 1.02);
      engine2.stop(now + 1.02);
      window.setTimeout(() => playArcadeTone(true, 660 + (hash % 240), 0.2, 'triangle', 0.14), 220);
      return;
    }

    if (isMythic || coinPrice >= 400000) {
      // Deep cinema bass impact + royal brass/bell orchestral fanfare
      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(118, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.65);
      subG.gain.setValueAtTime(0.45, now);
      subG.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
      sub.connect(subG);
      subG.connect(master);
      sub.start(now);
      sub.stop(now + 0.72);

      const scales = [
        [392.0, 493.88, 587.33, 783.99, 987.77],
        [440.0, 554.37, 659.25, 880.0, 1108.73],
        [349.23, 440.0, 523.25, 698.46, 880.0],
        [493.88, 622.25, 739.99, 987.77, 1244.51],
      ];
      const notes = scales[hash % scales.length];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        const startAt = now + idx * 0.085;
        osc.frequency.setValueAtTime(f, startAt);
        g.gain.setValueAtTime(0.001, startAt);
        g.gain.linearRampToValueAtTime(0.18, startAt + 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, startAt + (idx === notes.length - 1 ? 0.62 : 0.28));
        osc.connect(g);
        g.connect(master);
        osc.start(startAt);
        osc.stop(startAt + 0.66);
      });
      return;
    }

    if (isRomantic) {
      // Crystal harp arpeggio with warm shimmer
      const start = 523.25 + (hash % 180);
      [start, start * 1.25, start * 1.5, start * 2].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const startAt = now + idx * 0.075;
        osc.frequency.setValueAtTime(f, startAt);
        g.gain.setValueAtTime(0.001, startAt);
        g.gain.linearRampToValueAtTime(0.16, startAt + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, startAt + 0.36);
        osc.connect(g);
        g.connect(master);
        osc.start(startAt);
        osc.stop(startAt + 0.38);
      });
      return;
    }

    // Crisp bright gift chime per gift hash
    const root = 420 + (hash % 280);
    const interval = hash % 3 === 0 ? 1.25 : hash % 3 === 1 ? 1.33 : 1.5;
    [root, root * interval, root * 2].forEach((f, idx) => {
      window.setTimeout(() => playArcadeTone(true, f, 0.18, 'triangle', 0.12), idx * 65);
    });
  } catch {
    // ignore Web Audio autoplay restrictions
  }
}

export function playWinFanfare(enabled: boolean) {
  if (!enabled) return;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
    window.setTimeout(() => playArcadeTone(true, freq, 0.14, 'triangle', 0.07), idx * 70);
  });
}

export function playCrashBoom(enabled: boolean) {
  if (!enabled) return;
  playArcadeTone(true, 110, 0.28, 'sawtooth', 0.08);
  window.setTimeout(() => playArcadeTone(true, 75, 0.25, 'square', 0.05), 60);
}

export function playRocketCountdownTick(enabled: boolean, digit: number) {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const isFinalDigit = digit <= 1;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, now);
    compressor.knee.setValueAtTime(12, now);
    compressor.ratio.setValueAtTime(6, now);
    compressor.connect(ctx.destination);

    // Deep launchpad sub-thump (louder & tighter)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(isFinalDigit ? 128 : 96, now);
    subOsc.frequency.exponentialRampToValueAtTime(34, now + 0.25);
    subGain.gain.setValueAtTime(isFinalDigit ? 0.62 : 0.45, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    subOsc.connect(subGain);
    subGain.connect(compressor);
    subOsc.start(now);
    subOsc.stop(now + 0.29);

    // Crisp mission-control confirmation ping
    const pingOsc = ctx.createOscillator();
    const pingGain = ctx.createGain();
    pingOsc.type = 'triangle';
    pingOsc.frequency.setValueAtTime(isFinalDigit ? 920 : 560 + (4 - digit) * 75, now);
    pingGain.gain.setValueAtTime(isFinalDigit ? 0.26 : 0.18, now);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + (isFinalDigit ? 0.26 : 0.17));
    pingOsc.connect(pingGain);
    pingGain.connect(compressor);
    pingOsc.start(now);
    pingOsc.stop(now + 0.28);
  } catch {
    // ignore Web Audio autoplay restrictions
  }
}

export function playRocketLaunchSound(enabled: boolean, durationSec = 4.8) {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const duration = Math.max(2.5, Math.min(8, Number(durationSec) || 4.8));
    const sampleRate = ctx.sampleRate;
    const bufferSize = Math.floor(sampleRate * duration);

    // Real DynamicsCompressorNode + high-headroom master bus so rocket roar hits hard & loud with zero clipping
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, now);
    compressor.knee.setValueAtTime(10, now);
    compressor.ratio.setValueAtTime(8, now);
    compressor.attack.setValueAtTime(0.004, now);
    compressor.release.setValueAtTime(0.18, now);
    compressor.connect(ctx.destination);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1.85, now);
    masterGain.connect(compressor);

    // 1. Deep brown-noise combustion rumble (heavy booster thrust)
    const brownBuffer = ctx.createBuffer(1, bufferSize, sampleRate);
    const brownData = brownBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.05 * white) / 1.05;
      brownData[i] = Math.max(-1, Math.min(1, lastOut * 4.4));
    }
    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = brownBuffer;

    const brownFilter = ctx.createBiquadFilter();
    brownFilter.type = 'lowpass';
    brownFilter.frequency.setValueAtTime(220, now);
    brownFilter.frequency.linearRampToValueAtTime(560, now + 0.75);
    brownFilter.frequency.linearRampToValueAtTime(420, now + duration * 0.72);
    brownFilter.frequency.exponentialRampToValueAtTime(130, now + duration);

    const brownGain = ctx.createGain();
    brownGain.gain.setValueAtTime(0.02, now);
    brownGain.gain.linearRampToValueAtTime(0.95, now + 0.14);
    brownGain.gain.linearRampToValueAtTime(1.05, now + 1.0);
    brownGain.gain.setValueAtTime(0.88, now + duration * 0.7);
    brownGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    brownSrc.connect(brownFilter);
    brownFilter.connect(brownGain);
    brownGain.connect(masterGain);
    brownSrc.start(now);
    brownSrc.stop(now + duration);

    // 2. Turbulent broadband exhaust roar with natural rocket pressure flutter
    const roarBuffer = ctx.createBuffer(1, bufferSize, sampleRate);
    const roarData = roarBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / sampleRate;
      const flutter = 0.78 + 0.22 * Math.sin(t * 58) * Math.cos(t * 23);
      roarData[i] = (Math.random() * 2 - 1) * flutter;
    }
    const roarSrc = ctx.createBufferSource();
    roarSrc.buffer = roarBuffer;

    const roarFilter = ctx.createBiquadFilter();
    roarFilter.type = 'bandpass';
    roarFilter.frequency.setValueAtTime(340, now);
    roarFilter.frequency.exponentialRampToValueAtTime(1250, now + 1.1);
    roarFilter.frequency.exponentialRampToValueAtTime(640, now + duration * 0.75);
    roarFilter.frequency.exponentialRampToValueAtTime(240, now + duration);
    roarFilter.Q.setValueAtTime(0.55, now);

    const roarGain = ctx.createGain();
    roarGain.gain.setValueAtTime(0.02, now);
    roarGain.gain.linearRampToValueAtTime(0.62, now + 0.28);
    roarGain.gain.linearRampToValueAtTime(0.75, now + 1.3);
    roarGain.gain.setValueAtTime(0.58, now + duration * 0.72);
    roarGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    roarSrc.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(masterGain);
    roarSrc.start(now);
    roarSrc.stop(now + duration);

    // 3. Real supersonic flame crackle (high-energy shock-diamond pops)
    const crackleBuffer = ctx.createBuffer(1, bufferSize, sampleRate);
    const crackleData = crackleBuffer.getChannelData(0);
    let burstHold = 0;
    for (let i = 0; i < bufferSize; i++) {
      if (Math.random() < 0.0046) {
        burstHold = 0.72 + Math.random() * 0.28;
      } else {
        burstHold *= 0.985;
      }
      crackleData[i] = (Math.random() * 2 - 1) * (0.2 + burstHold);
    }
    const crackleSrc = ctx.createBufferSource();
    crackleSrc.buffer = crackleBuffer;

    const crackleFilter = ctx.createBiquadFilter();
    crackleFilter.type = 'bandpass';
    crackleFilter.frequency.setValueAtTime(2350, now);
    crackleFilter.frequency.linearRampToValueAtTime(1500, now + duration);
    crackleFilter.Q.setValueAtTime(0.8, now);

    const crackleGain = ctx.createGain();
    crackleGain.gain.setValueAtTime(0.01, now);
    crackleGain.gain.linearRampToValueAtTime(0.38, now + 0.4);
    crackleGain.gain.setValueAtTime(0.32, now + duration * 0.7);
    crackleGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    crackleSrc.connect(crackleFilter);
    crackleFilter.connect(crackleGain);
    crackleGain.connect(masterGain);
    crackleSrc.start(now);
    crackleSrc.stop(now + duration);

    // 4. Initial main-engine ignition boom + sustained low-end rocket turbine growl
    const boomOsc = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boomOsc.type = 'sine';
    boomOsc.frequency.setValueAtTime(92, now);
    boomOsc.frequency.exponentialRampToValueAtTime(28, now + 1.05);
    boomGain.gain.setValueAtTime(0.78, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    boomOsc.connect(boomGain);
    boomGain.connect(masterGain);
    boomOsc.start(now);
    boomOsc.stop(now + 1.18);

    const turbineOsc = ctx.createOscillator();
    const turbineFilter = ctx.createBiquadFilter();
    const turbineGain = ctx.createGain();
    turbineOsc.type = 'sawtooth';
    turbineOsc.frequency.setValueAtTime(52, now);
    turbineOsc.frequency.linearRampToValueAtTime(76, now + 1.2);
    turbineOsc.frequency.exponentialRampToValueAtTime(42, now + duration);
    turbineFilter.type = 'lowpass';
    turbineFilter.frequency.setValueAtTime(260, now);
    turbineGain.gain.setValueAtTime(0.01, now);
    turbineGain.gain.linearRampToValueAtTime(0.28, now + 0.25);
    turbineGain.gain.setValueAtTime(0.22, now + duration * 0.65);
    turbineGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    turbineOsc.connect(turbineFilter);
    turbineFilter.connect(turbineGain);
    turbineGain.connect(masterGain);
    turbineOsc.start(now);
    turbineOsc.stop(now + duration);
  } catch {
    // ignore Web Audio autoplay restrictions
  }
}

export function playRocketEntryWhoosh(enabled: boolean, tier = 1) {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const duration = 2.6;
    const sampleRate = ctx.sampleRate;
    const bufferSize = Math.floor(sampleRate * duration);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, now);
    compressor.ratio.setValueAtTime(6, now);
    compressor.connect(ctx.destination);

    const master = ctx.createGain();
    master.gain.setValueAtTime(1.15, now);
    master.connect(compressor);

    const noiseBuf = ctx.createBuffer(1, bufferSize, sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(220, now);
    bp.frequency.exponentialRampToValueAtTime(1400 + tier * 140, now + 0.7);
    bp.frequency.exponentialRampToValueAtTime(260, now + duration);
    bp.Q.setValueAtTime(0.9, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.55, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(master);
    src.start(now);
    src.stop(now + duration);

    // Bright arrival chime chord
    const baseFreq = 440 + Math.min(5, Math.max(1, tier)) * 45;
    [baseFreq, baseFreq * 1.25, baseFreq * 1.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + 0.55 + idx * 0.08);
      g.gain.setValueAtTime(0.001, now + 0.55 + idx * 0.08);
      g.gain.linearRampToValueAtTime(0.14, now + 0.62 + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.5 + idx * 0.1);
      osc.connect(g);
      g.connect(master);
      osc.start(now + 0.55 + idx * 0.08);
      osc.stop(now + 1.65 + idx * 0.1);
    });
  } catch {
    // ignore Web Audio restrictions
  }
}

export function playRocketRewardChime(enabled: boolean) {
  if (!enabled) return;
  [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, idx) => {
    window.setTimeout(() => playArcadeTone(true, freq, 0.18, 'triangle', 0.11), idx * 65);
  });
}
