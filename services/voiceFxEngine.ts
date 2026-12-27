export type VoiceFxId =
  | 'normal'
  | 'chipmunk'
  | 'robot'
  | 'deep'
  | 'alien'
  | 'studio'
  | 'radio';

export interface VoiceFxSettings {
  id: VoiceFxId;
  pitch: number; // -12 to +12 semitones
  robotMix: number; // 0 to 1
  reverbMix: number; // 0 to 1
  freqShift: number; // Hz for ring-modulation / sci-fi shift
}

export interface VoiceFxPreset extends VoiceFxSettings {
  name: string;
  icon: string;
  tagline: string;
  filterType: BiquadFilterType;
  filterFreq: number;
  filterQ: number;
  distortion: number;
  accent: string;
}

export const VOICE_FX_PRESETS: VoiceFxPreset[] = [
  {
    id: 'normal',
    name: 'Normal',
    icon: '🎙️',
    tagline: 'Natural crystal-clear HD voice',
    pitch: 0,
    robotMix: 0,
    reverbMix: 0,
    freqShift: 0,
    filterType: 'allpass',
    filterFreq: 1200,
    filterQ: 0.7,
    distortion: 0,
    accent: 'from-slate-500/30 to-slate-700/30 border-white/20 text-slate-100',
  },
  {
    id: 'chipmunk',
    name: 'Chipmunk',
    icon: '🐿️',
    tagline: 'Playful +7 semitone high pitch',
    pitch: 7,
    robotMix: 0,
    reverbMix: 0.08,
    freqShift: 0,
    filterType: 'highshelf',
    filterFreq: 2400,
    filterQ: 0.8,
    distortion: 0,
    accent: 'from-amber-400/30 to-orange-500/30 border-amber-400/50 text-amber-200',
  },
  {
    id: 'robot',
    name: 'Robot',
    icon: '🤖',
    tagline: 'Metallic vocoder & comb resonance',
    pitch: -2,
    robotMix: 0.82,
    reverbMix: 0.16,
    freqShift: 42,
    filterType: 'bandpass',
    filterFreq: 1400,
    filterQ: 1.4,
    distortion: 0.25,
    accent: 'from-cyan-500/30 to-blue-600/30 border-cyan-400/50 text-cyan-200',
  },
  {
    id: 'deep',
    name: 'Deep Boss',
    icon: '👹',
    tagline: 'Commanding -6 semitone bass voice',
    pitch: -6,
    robotMix: 0.1,
    reverbMix: 0.22,
    freqShift: 0,
    filterType: 'lowshelf',
    filterFreq: 320,
    filterQ: 0.8,
    distortion: 0.06,
    accent: 'from-rose-500/30 to-red-700/30 border-rose-400/50 text-rose-200',
  },
  {
    id: 'alien',
    name: 'Sci-Fi Alien',
    icon: '🛸',
    tagline: 'Cosmic frequency warp & echo',
    pitch: 3,
    robotMix: 0.35,
    reverbMix: 0.42,
    freqShift: 78,
    filterType: 'allpass',
    filterFreq: 1600,
    filterQ: 1,
    distortion: 0.1,
    accent: 'from-emerald-500/30 to-teal-600/30 border-emerald-400/50 text-emerald-200',
  },
  {
    id: 'studio',
    name: 'Studio Hall',
    icon: '🎵',
    tagline: 'Lush concert hall vocal reverb',
    pitch: 0,
    robotMix: 0,
    reverbMix: 0.55,
    freqShift: 0,
    filterType: 'highshelf',
    filterFreq: 3500,
    filterQ: 0.7,
    distortion: 0,
    accent: 'from-fuchsia-500/30 to-purple-600/30 border-fuchsia-400/50 text-fuchsia-200',
  },
  {
    id: 'radio',
    name: 'Vintage Radio',
    icon: '📻',
    tagline: 'Crisp walkie-talkie broadcast EQ',
    pitch: 1,
    robotMix: 0.15,
    reverbMix: 0.06,
    freqShift: 0,
    filterType: 'bandpass',
    filterFreq: 1250,
    filterQ: 2.1,
    distortion: 0.22,
    accent: 'from-yellow-500/30 to-amber-700/30 border-yellow-400/50 text-yellow-200',
  },
];

export function getVoiceFxPreset(id?: string): VoiceFxPreset {
  return VOICE_FX_PRESETS.find((p) => p.id === id) || VOICE_FX_PRESETS[0];
}

function createAudioContext(): AudioContext | null {
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  return new Ctor({ latencyHint: 'interactive' });
}

function createDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = Math.max(0, amount) * 80;
  const samples = 512;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  if (k <= 0.01) {
    for (let i = 0; i < samples; i++) {
      curve[i] = (i * 2) / samples - 1;
    }
    return curve;
  }
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

function createReverbImpulse(ctx: AudioContext, duration = 1.6, decay = 2.4): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * duration));
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      channelData[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

class VoiceFxEngine {
  private active = false;
  private fxChainBuilt = false;

  private nativeCtx: AudioContext | null = null;
  private nativeSource: MediaStreamAudioSourceNode | null = null;
  private nativeAnalyser: AnalyserNode | null = null;
  private nativeBins: Uint8Array<ArrayBuffer> | null = null;
  private nativeMonitorGain: GainNode | null = null;

  // Native Web Audio FX graph nodes
  private fxSource: MediaStreamAudioSourceNode | null = null;
  private inputGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private formantFilter: BiquadFilterNode | null = null;

  // Pitch shift via dual-tap modulated delay line
  private pitchDry: GainNode | null = null;
  private pitchWet: GainNode | null = null;
  private pitchDelayA: DelayNode | null = null;
  private pitchDelayB: DelayNode | null = null;
  private pitchLfoA: OscillatorNode | null = null;
  private pitchLfoB: OscillatorNode | null = null;
  private pitchLfoDepthA: GainNode | null = null;
  private pitchLfoDepthB: GainNode | null = null;
  private pitchOut: GainNode | null = null;

  // Ring-modulation / sci-fi frequency warp
  private ringDry: GainNode | null = null;
  private ringWet: GainNode | null = null;
  private ringOsc: OscillatorNode | null = null;
  private ringModGain: GainNode | null = null;
  private ringOut: GainNode | null = null;

  // Robot metallic comb feedback delay
  private robotDry: GainNode | null = null;
  private robotWet: GainNode | null = null;
  private robotDelay: DelayNode | null = null;
  private robotFeedback: GainNode | null = null;
  private robotOut: GainNode | null = null;

  // Distortion
  private distDry: GainNode | null = null;
  private distWet: GainNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private distOut: GainNode | null = null;

  // Convolver reverb
  private revDry: GainNode | null = null;
  private revWet: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private revOut: GainNode | null = null;

  // Output stages
  private compressor: DynamicsCompressorNode | null = null;
  private fxAnalyser: AnalyserNode | null = null;
  private fxBins: Uint8Array<ArrayBuffer> | null = null;
  private monitorGain: GainNode | null = null;
  private processedDest: MediaStreamAudioDestinationNode | null = null;

  private rawStream: MediaStream | null = null;
  private monitorEnabled = false;
  private currentSettings: VoiceFxSettings = {
    id: 'normal',
    pitch: 0,
    robotMix: 0,
    reverbMix: 0,
    freqShift: 0,
  };

  isRunning() {
    return this.active;
  }

  private settingsNeedFx(settings: VoiceFxSettings): boolean {
    return (
      settings.id !== 'normal' ||
      Math.abs(settings.pitch) > 0.05 ||
      settings.robotMix > 0.02 ||
      settings.reverbMix > 0.06 ||
      Math.abs(settings.freqShift) > 1
    );
  }

  isUsingFx(): boolean {
    return this.settingsNeedFx(this.currentSettings);
  }

  getProcessedStream(): MediaStream | null {
    return this.processedDest?.stream || null;
  }

  getBroadcastStream(): MediaStream | null {
    // Always transmit pure zero-jitter rawStream when Normal voice is active
    if (!this.isUsingFx() && this.rawStream) {
      return this.rawStream;
    }
    return this.processedDest?.stream || this.rawStream;
  }

  async resumeContext() {
    try {
      if (this.nativeCtx && this.nativeCtx.state === 'suspended') {
        await this.nativeCtx.resume();
      }
    } catch {
      // ignore if waiting for user gesture (Android WebView / iOS Safari)
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.nativeCtx || this.nativeCtx.state === 'closed') {
      this.nativeCtx = createAudioContext();
    }
    if (this.nativeCtx && this.nativeCtx.state === 'suspended') {
      void this.nativeCtx.resume().catch(() => {});
    }
    return this.nativeCtx;
  }

  private ensureNativeMeter(stream: MediaStream, monitor: boolean) {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      this.nativeSource = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.55;
      const gain = ctx.createGain();
      gain.gain.value = monitor ? 0.75 : 0;
      this.nativeSource.connect(analyser);
      this.nativeSource.connect(gain);
      gain.connect(ctx.destination);
      this.nativeAnalyser = analyser;
      this.nativeBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.nativeMonitorGain = gain;
      this.active = true;
    } catch {
      this.active = false;
    }
  }

  private buildFxChain(stream: MediaStream, settings: VoiceFxSettings, monitor: boolean) {
    if (this.fxChainBuilt) return;
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const fxSource = ctx.createMediaStreamSource(stream);
      const inputGain = ctx.createGain();
      inputGain.gain.value = 1.08;

      const filter = ctx.createBiquadFilter();
      filter.type = 'allpass';
      filter.frequency.value = 1200;
      filter.Q.value = 0.7;

      const formantFilter = ctx.createBiquadFilter();
      formantFilter.type = 'peaking';
      formantFilter.frequency.value = 1200;
      formantFilter.Q.value = 1.0;
      formantFilter.gain.value = 0;

      // 1. Modulated dual-delay pitch/chorus stage
      const pitchDry = ctx.createGain();
      const pitchWet = ctx.createGain();
      const pitchOut = ctx.createGain();
      const pitchDelayA = ctx.createDelay(0.2);
      const pitchDelayB = ctx.createDelay(0.2);
      pitchDelayA.delayTime.value = 0.032;
      pitchDelayB.delayTime.value = 0.056;

      const pitchLfoA = ctx.createOscillator();
      const pitchLfoB = ctx.createOscillator();
      pitchLfoA.type = 'sawtooth';
      pitchLfoB.type = 'sawtooth';
      pitchLfoA.frequency.value = 3.5;
      pitchLfoB.frequency.value = 3.5;

      const pitchLfoDepthA = ctx.createGain();
      const pitchLfoDepthB = ctx.createGain();
      pitchLfoDepthA.gain.value = 0;
      pitchLfoDepthB.gain.value = 0;

      pitchLfoA.connect(pitchLfoDepthA).connect(pitchDelayA.delayTime);
      pitchLfoB.connect(pitchLfoDepthB).connect(pitchDelayB.delayTime);
      pitchLfoA.start();
      pitchLfoB.start();

      // 2. Ring-modulation stage (frequency warp / alien / robot)
      const ringDry = ctx.createGain();
      const ringWet = ctx.createGain();
      const ringOut = ctx.createGain();
      const ringModGain = ctx.createGain();
      ringModGain.gain.value = 0;
      const ringOsc = ctx.createOscillator();
      ringOsc.type = 'sine';
      ringOsc.frequency.value = 45;
      ringOsc.connect(ringModGain.gain);
      ringOsc.start();

      // 3. Metallic comb feedback delay (robotic resonance)
      const robotDry = ctx.createGain();
      const robotWet = ctx.createGain();
      const robotOut = ctx.createGain();
      const robotDelay = ctx.createDelay(0.1);
      robotDelay.delayTime.value = 0.014;
      const robotFeedback = ctx.createGain();
      robotFeedback.gain.value = 0.52;
      robotDelay.connect(robotFeedback);
      robotFeedback.connect(robotDelay);

      // 4. WaveShaper distortion
      const distDry = ctx.createGain();
      const distWet = ctx.createGain();
      const distOut = ctx.createGain();
      const shaper = ctx.createWaveShaper();
      shaper.curve = createDistortionCurve(0.2);
      shaper.oversample = '2x';

      // 5. Studio hall reverb (ConvolverNode)
      const revDry = ctx.createGain();
      const revWet = ctx.createGain();
      const revOut = ctx.createGain();
      const convolver = ctx.createConvolver();
      convolver.buffer = createReverbImpulse(ctx, 1.65, 2.3);

      // 6. Dynamics compressor + analyser + broadcast destination
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.12;

      const fxAnalyser = ctx.createAnalyser();
      fxAnalyser.fftSize = 64;
      fxAnalyser.smoothingTimeConstant = 0.55;

      const monitorGain = ctx.createGain();
      monitorGain.gain.value = monitor ? 0.85 : 0;
      const processedDest = ctx.createMediaStreamDestination();

      // Wire chain
      fxSource.connect(inputGain);
      inputGain.connect(filter);
      filter.connect(formantFilter);

      // Pitch stage
      formantFilter.connect(pitchDry);
      formantFilter.connect(pitchDelayA);
      formantFilter.connect(pitchDelayB);
      pitchDelayA.connect(pitchWet);
      pitchDelayB.connect(pitchWet);
      pitchDry.connect(pitchOut);
      pitchWet.connect(pitchOut);

      // Ring-mod stage
      pitchOut.connect(ringDry);
      pitchOut.connect(ringModGain);
      ringModGain.connect(ringWet);
      ringDry.connect(ringOut);
      ringWet.connect(ringOut);

      // Robot comb stage
      ringOut.connect(robotDry);
      ringOut.connect(robotDelay);
      robotDelay.connect(robotWet);
      robotDry.connect(robotOut);
      robotWet.connect(robotOut);

      // Distortion stage
      robotOut.connect(distDry);
      robotOut.connect(shaper);
      shaper.connect(distWet);
      distDry.connect(distOut);
      distWet.connect(distOut);

      // Reverb stage
      distOut.connect(revDry);
      distOut.connect(convolver);
      convolver.connect(revWet);
      revDry.connect(revOut);
      revWet.connect(revOut);

      // Output
      revOut.connect(compressor);
      compressor.connect(fxAnalyser);
      compressor.connect(monitorGain);
      monitorGain.connect(ctx.destination);
      compressor.connect(processedDest);

      if (this.nativeMonitorGain) {
        this.nativeMonitorGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      }

      this.fxSource = fxSource;
      this.inputGain = inputGain;
      this.filter = filter;
      this.formantFilter = formantFilter;
      this.pitchDry = pitchDry;
      this.pitchWet = pitchWet;
      this.pitchDelayA = pitchDelayA;
      this.pitchDelayB = pitchDelayB;
      this.pitchLfoA = pitchLfoA;
      this.pitchLfoB = pitchLfoB;
      this.pitchLfoDepthA = pitchLfoDepthA;
      this.pitchLfoDepthB = pitchLfoDepthB;
      this.pitchOut = pitchOut;
      this.ringDry = ringDry;
      this.ringWet = ringWet;
      this.ringOsc = ringOsc;
      this.ringModGain = ringModGain;
      this.ringOut = ringOut;
      this.robotDry = robotDry;
      this.robotWet = robotWet;
      this.robotDelay = robotDelay;
      this.robotFeedback = robotFeedback;
      this.robotOut = robotOut;
      this.distDry = distDry;
      this.distWet = distWet;
      this.shaper = shaper;
      this.distOut = distOut;
      this.revDry = revDry;
      this.revWet = revWet;
      this.convolver = convolver;
      this.revOut = revOut;
      this.compressor = compressor;
      this.fxAnalyser = fxAnalyser;
      this.fxBins = new Uint8Array(new ArrayBuffer(fxAnalyser.frequencyBinCount));
      this.monitorGain = monitorGain;
      this.processedDest = processedDest;
      this.fxChainBuilt = true;
      this.active = true;

      this.applyFxParams(settings);
    } catch {
      this.fxChainBuilt = false;
    }
  }

  async start(stream: MediaStream, settings?: VoiceFxSettings, monitor = false) {
    this.stopNodesOnly();
    this.rawStream = stream;
    this.monitorEnabled = monitor;
    if (settings) {
      this.currentSettings = { ...settings };
    }

    // Always attach lightweight zero-latency native analyser so Normal voice has zero cutting/jitter
    this.ensureNativeMeter(stream, monitor);

    // Only spin up full FX graph if a voice FX preset is explicitly selected
    if (this.settingsNeedFx(this.currentSettings)) {
      this.buildFxChain(stream, this.currentSettings, monitor);
    }
  }

  private applyFxParams(settings: VoiceFxSettings) {
    const preset = getVoiceFxPreset(settings.id);
    if (!this.fxChainBuilt || !this.nativeCtx) return;
    const now = this.nativeCtx.currentTime;
    const tc = 0.04;

    if (this.filter) {
      this.filter.type = preset.filterType;
      this.filter.frequency.setTargetAtTime(preset.filterFreq, now, tc);
      this.filter.Q.setTargetAtTime(preset.filterQ, now, tc);
    }

    const pitch = Math.max(-12, Math.min(12, settings.pitch));
    const pitchChanged = Math.abs(pitch) > 0.05;
    if (this.formantFilter) {
      if (pitch > 0.5) {
        this.formantFilter.type = 'highshelf';
        this.formantFilter.frequency.setTargetAtTime(1400 + pitch * 140, now, tc);
        this.formantFilter.gain.setTargetAtTime(Math.min(12, pitch * 1.4), now, tc);
      } else if (pitch < -0.5) {
        this.formantFilter.type = 'lowshelf';
        this.formantFilter.frequency.setTargetAtTime(Math.max(180, 460 + pitch * 25), now, tc);
        this.formantFilter.gain.setTargetAtTime(Math.min(12, Math.abs(pitch) * 1.5), now, tc);
      } else {
        this.formantFilter.gain.setTargetAtTime(0, now, tc);
      }
    }

    if (this.pitchDry && this.pitchWet && this.pitchLfoA && this.pitchLfoB && this.pitchLfoDepthA && this.pitchLfoDepthB) {
      const ratio = Math.pow(2, pitch / 12);
      const rateHz = Math.max(0.5, Math.min(22, Math.abs(1 - ratio) * 14));
      const depthSec = pitchChanged ? (pitch > 0 ? -0.012 : 0.012) : 0;
      this.pitchLfoA.frequency.setTargetAtTime(rateHz, now, tc);
      this.pitchLfoB.frequency.setTargetAtTime(rateHz * 1.03, now, tc);
      this.pitchLfoDepthA.gain.setTargetAtTime(depthSec, now, tc);
      this.pitchLfoDepthB.gain.setTargetAtTime(depthSec * 0.85, now, tc);
      this.pitchWet.gain.setTargetAtTime(pitchChanged ? 0.65 : 0, now, tc);
      this.pitchDry.gain.setTargetAtTime(pitchChanged ? 0.35 : 1, now, tc);
    }

    if (this.ringOsc && this.ringDry && this.ringWet) {
      const hasShift = Math.abs(settings.freqShift) > 1;
      const ringMix = hasShift ? Math.min(0.85, 0.38 + settings.robotMix * 0.4) : 0;
      this.ringOsc.frequency.setTargetAtTime(Math.max(8, Math.abs(settings.freqShift)), now, tc);
      this.ringWet.gain.setTargetAtTime(ringMix, now, tc);
      this.ringDry.gain.setTargetAtTime(1 - ringMix * 0.65, now, tc);
    }

    if (this.robotDry && this.robotWet) {
      const robotWet = Math.max(0, Math.min(0.85, settings.robotMix * 0.72));
      this.robotWet.gain.setTargetAtTime(robotWet, now, tc);
      this.robotDry.gain.setTargetAtTime(1 - robotWet * 0.4, now, tc);
    }

    if (this.shaper && this.distDry && this.distWet) {
      const distAmount = Math.max(0.05, preset.distortion || settings.robotMix * 0.3);
      this.shaper.curve = createDistortionCurve(distAmount);
      const distWet =
        preset.id === 'radio'
          ? 0.45
          : settings.robotMix > 0.05
          ? Math.min(0.45, settings.robotMix * 0.35)
          : 0;
      this.distWet.gain.setTargetAtTime(distWet, now, tc);
      this.distDry.gain.setTargetAtTime(1 - distWet * 0.5, now, tc);
    }

    if (this.revDry && this.revWet) {
      const revWet = Math.max(0, Math.min(0.9, settings.reverbMix));
      this.revWet.gain.setTargetAtTime(revWet, now, tc);
      this.revDry.gain.setTargetAtTime(1 - revWet * 0.3, now, tc);
    }
  }

  applySettings(settings: VoiceFxSettings) {
    this.currentSettings = { ...settings };
    if (this.settingsNeedFx(settings) && !this.fxChainBuilt && this.rawStream) {
      this.buildFxChain(this.rawStream, settings, this.monitorEnabled);
      return;
    }
    if (this.fxChainBuilt) {
      this.applyFxParams(settings);
    }
  }

  setMonitor(enabled: boolean) {
    this.monitorEnabled = enabled;
    const now = this.nativeCtx?.currentTime ?? 0;
    if (this.nativeMonitorGain && this.nativeCtx) {
      try {
        this.nativeMonitorGain.gain.setTargetAtTime(
          enabled && !this.fxChainBuilt ? 0.75 : 0,
          now,
          0.03
        );
      } catch {
        // ignore
      }
    }
    if (this.monitorGain && this.fxChainBuilt && this.nativeCtx) {
      try {
        this.monitorGain.gain.setTargetAtTime(enabled ? 0.85 : 0, now, 0.04);
      } catch {
        // ignore
      }
    }
  }

  isMonitorEnabled() {
    return this.monitorEnabled;
  }

  getMetrics(): { level: number; speaking: boolean; bands: number[] } {
    if (!this.active) {
      return { level: 0, speaking: false, bands: new Array(12).fill(0) };
    }

    const activeAnalyser =
      this.fxChainBuilt && this.fxAnalyser && this.isUsingFx()
        ? this.fxAnalyser
        : this.nativeAnalyser;
    const activeBins =
      this.fxChainBuilt && this.fxBins && this.isUsingFx()
        ? this.fxBins
        : this.nativeBins;

    if (activeAnalyser && activeBins) {
      activeAnalyser.getByteFrequencyData(activeBins);
      const bands: number[] = [];
      const usable = Math.min(activeBins.length, 24);
      const step = Math.max(1, Math.floor(usable / 12));
      let sum = 0;
      for (let i = 0; i < 12; i++) {
        const idx = Math.min(activeBins.length - 1, i * step);
        const norm = Math.max(0, Math.min(1, activeBins[idx] / 210));
        bands.push(norm);
        sum += norm;
      }
      const level = sum / 12;
      return { level, speaking: level > 0.08, bands };
    }

    return { level: 0, speaking: false, bands: new Array(12).fill(0) };
  }

  async playPreviewSample(settings: VoiceFxSettings) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const semitoneFactor = Math.pow(2, (settings.pitch || 0) / 12);
    const notes = [261.63, 329.63, 392.0]; // C4, E4, G4

    const master = ctx.createGain();
    master.gain.value = 0.22;

    let lastNode: AudioNode = master;
    if (settings.robotMix > 0.1) {
      const delay = ctx.createDelay(0.05);
      delay.delayTime.value = 0.014;
      const fb = ctx.createGain();
      fb.gain.value = Math.min(0.65, settings.robotMix * 0.6);
      delay.connect(fb).connect(delay);
      lastNode.connect(delay);
      delay.connect(ctx.destination);
    }

    if (settings.reverbMix > 0.1) {
      const rev = ctx.createConvolver();
      rev.buffer = createReverbImpulse(ctx, 1.2, 2.5);
      const revGain = ctx.createGain();
      revGain.gain.value = Math.min(0.8, settings.reverbMix);
      lastNode.connect(rev).connect(revGain).connect(ctx.destination);
    }

    lastNode.connect(ctx.destination);

    notes.forEach((baseFreq, i) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      const freq = Math.max(80, Math.min(2400, baseFreq * semitoneFactor + (settings.freqShift || 0)));
      osc.frequency.setValueAtTime(freq, now + i * 0.12);

      env.gain.setValueAtTime(0.0001, now + i * 0.12);
      env.gain.linearRampToValueAtTime(0.85, now + i * 0.12 + 0.03);
      env.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + (i === 2 ? 0.45 : 0.22));

      osc.connect(env).connect(master);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.55);
    });
  }

  private stopNodesOnly() {
    this.active = false;
    this.fxChainBuilt = false;

    const oscillators = [this.pitchLfoA, this.pitchLfoB, this.ringOsc];
    for (const osc of oscillators) {
      try {
        osc?.stop();
        osc?.disconnect();
      } catch {
        // ignore
      }
    }

    const audioNodes: Array<AudioNode | null> = [
      this.nativeSource,
      this.nativeAnalyser,
      this.nativeMonitorGain,
      this.fxSource,
      this.inputGain,
      this.filter,
      this.formantFilter,
      this.pitchDry,
      this.pitchWet,
      this.pitchDelayA,
      this.pitchDelayB,
      this.pitchLfoDepthA,
      this.pitchLfoDepthB,
      this.pitchOut,
      this.ringDry,
      this.ringWet,
      this.ringModGain,
      this.ringOut,
      this.robotDry,
      this.robotWet,
      this.robotDelay,
      this.robotFeedback,
      this.robotOut,
      this.distDry,
      this.distWet,
      this.shaper,
      this.distOut,
      this.revDry,
      this.revWet,
      this.convolver,
      this.revOut,
      this.compressor,
      this.fxAnalyser,
      this.monitorGain,
    ];
    for (const node of audioNodes) {
      try {
        node?.disconnect();
      } catch {
        // ignore
      }
    }

    this.nativeSource = null;
    this.nativeAnalyser = null;
    this.nativeBins = null;
    this.nativeMonitorGain = null;
    this.fxSource = null;
    this.inputGain = null;
    this.filter = null;
    this.formantFilter = null;
    this.pitchDry = null;
    this.pitchWet = null;
    this.pitchDelayA = null;
    this.pitchDelayB = null;
    this.pitchLfoA = null;
    this.pitchLfoB = null;
    this.pitchLfoDepthA = null;
    this.pitchLfoDepthB = null;
    this.pitchOut = null;
    this.ringDry = null;
    this.ringWet = null;
    this.ringOsc = null;
    this.ringModGain = null;
    this.ringOut = null;
    this.robotDry = null;
    this.robotWet = null;
    this.robotDelay = null;
    this.robotFeedback = null;
    this.robotOut = null;
    this.distDry = null;
    this.distWet = null;
    this.shaper = null;
    this.distOut = null;
    this.revDry = null;
    this.revWet = null;
    this.convolver = null;
    this.revOut = null;
    this.compressor = null;
    this.fxAnalyser = null;
    this.fxBins = null;
    this.monitorGain = null;
    this.processedDest = null;
    this.rawStream = null;
  }

  stop() {
    this.stopNodesOnly();
  }
}

export const voiceFxEngine = new VoiceFxEngine();
