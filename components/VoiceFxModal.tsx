import React from 'react';
import {
  X,
  Mic,
  MicOff,
  Sliders,
  Headphones,
  RotateCcw,
  Volume2,
  Sparkles,
} from 'lucide-react';
import {
  VOICE_FX_PRESETS,
  VoiceFxId,
  VoiceFxSettings,
  getVoiceFxPreset,
  voiceFxEngine,
} from '../services/voiceFxEngine';

interface VoiceFxModalProps {
  micEnabled: boolean;
  fxSettings: VoiceFxSettings;
  monitorEnabled: boolean;
  bands: number[];
  onToggleMic: () => void;
  onChangeFx: (next: VoiceFxSettings) => void;
  onToggleMonitor: (enabled: boolean) => void;
  onClose: () => void;
}

export const VoiceFxModal: React.FC<VoiceFxModalProps> = ({
  micEnabled,
  fxSettings,
  monitorEnabled,
  bands,
  onToggleMic,
  onChangeFx,
  onToggleMonitor,
  onClose,
}) => {
  const activePreset = getVoiceFxPreset(fxSettings.id);

  const selectPreset = (id: VoiceFxId) => {
    const p = getVoiceFxPreset(id);
    onChangeFx({
      id: p.id,
      pitch: p.pitch,
      robotMix: p.robotMix,
      reverbMix: p.reverbMix,
      freqShift: p.freqShift,
    });
  };

  const resetCurrentPreset = () => {
    selectPreset(fxSettings.id);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="animate-sheet-up max-w-lg w-full rounded-t-3xl sm:rounded-3xl bg-[#130a26] border border-fuchsia-400/35 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <header className="px-4 py-3.5 bg-[#1b0e35] border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-fuchsia-500/30 to-amber-400/30 border border-fuchsia-400/40 flex items-center justify-center text-lg">
              {activePreset.icon}
            </div>
            <div>
              <h2 className="font-display text-sm font-extrabold text-white flex items-center gap-1.5">
                Voice FX Studio
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-black uppercase">
                  Live DSP
                </span>
              </h2>
              <p className="text-[10px] text-slate-400">
                Real-time Tone.js microphone filter &amp; pitch engine
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/10 text-slate-300 hover:text-white"
            aria-label="Close Voice FX Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Live Equalizer + Mic Activation Card */}
          <div className="rounded-2xl bg-gradient-to-br from-[#1f103d] to-[#120826] border border-white/15 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    micEnabled ? 'bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]' : 'bg-slate-500'
                  }`}
                />
                <span className="text-xs font-extrabold text-white">
                  {micEnabled ? `Active: ${activePreset.icon} ${activePreset.name}` : 'Microphone is Paused'}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void voiceFxEngine.playPreviewSample(fxSettings)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 text-[10px] font-bold text-amber-200 flex items-center gap-1"
                  title="Play short preview chime through active effect"
                >
                  <Volume2 className="w-3 h-3" /> Test FX
                </button>
                <button
                  type="button"
                  onClick={onToggleMic}
                  className={`px-3 py-1 rounded-full text-[10px] font-extrabold flex items-center gap-1 transition ${
                    micEnabled
                      ? 'bg-rose-500/25 border border-rose-400/40 text-rose-200'
                      : 'bg-emerald-400 text-black'
                  }`}
                >
                  {micEnabled ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                  {micEnabled ? 'Mute' : 'Enable Mic'}
                </button>
              </div>
            </div>

            {/* 12-band Live Spectrum Visualizer */}
            <div className="h-12 rounded-xl bg-black/45 border border-white/10 px-3 flex items-end justify-between gap-1.5 py-2">
              {bands.map((b, idx) => {
                const heightPct = micEnabled ? Math.max(12, Math.round(b * 100)) : 12;
                return (
                  <div
                    key={idx}
                    className="flex-1 rounded-full bg-gradient-to-t from-fuchsia-500 via-amber-400 to-emerald-300 transition-all duration-75"
                    style={{ height: `${heightPct}%`, opacity: micEnabled ? 0.95 : 0.25 }}
                  />
                );
              })}
            </div>

            {/* Headphone Monitor Toggle */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <Headphones className="w-4 h-4 text-sky-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-slate-100">Hear My Voice (Monitor)</div>
                  <div className="text-[9px] text-slate-400 truncate">
                    Use headphones to preview your filtered voice live without echo
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={monitorEnabled}
                onClick={() => onToggleMonitor(!monitorEnabled)}
                className={`w-11 h-6 rounded-full transition relative shrink-0 ${
                  monitorEnabled ? 'bg-emerald-500' : 'bg-white/15'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    monitorEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* 7 Voice Filter Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                Choose Voice Filter
              </span>
              <span className="text-[10px] text-slate-400">Applies instantly while speaking</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {VOICE_FX_PRESETS.map((preset) => {
                const selected = fxSettings.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => selectPreset(preset.id)}
                    className={`rounded-2xl p-2.5 text-left border transition flex flex-col gap-1 ${
                      selected
                        ? `bg-gradient-to-br ${preset.accent} ring-2 ring-amber-400 shadow-lg`
                        : 'bg-white/5 border-white/10 hover:bg-white/10 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xl">{preset.icon}</span>
                      {selected && (
                        <span className="px-1.5 py-0.2 rounded bg-amber-400 text-black text-[9px] font-black">
                          ON
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-extrabold text-white">{preset.name}</div>
                    <div className="text-[9px] text-slate-300/85 line-clamp-2 leading-snug">
                      {preset.tagline}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Real-Time Fine-Tuning Sliders */}
          <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-fuchsia-300" />
                Fine-Tune Voice Parameters
              </div>
              <button
                type="button"
                onClick={resetCurrentPreset}
                className="text-[10px] font-bold text-amber-300 hover:underline flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>

            {/* Pitch Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 font-semibold">Pitch Shift</span>
                <span className="text-amber-300 font-extrabold tabular-nums">
                  {fxSettings.pitch > 0 ? `+${fxSettings.pitch}` : fxSettings.pitch} st
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={fxSettings.pitch}
                onChange={(e) =>
                  onChangeFx({ ...fxSettings, pitch: Number(e.target.value) })
                }
                className="w-full accent-amber-400"
              />
            </div>

            {/* Robot Metallic Mix Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 font-semibold">Robot / Metallic Resonance</span>
                <span className="text-cyan-300 font-extrabold tabular-nums">
                  {Math.round(fxSettings.robotMix * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={2}
                value={Math.round(fxSettings.robotMix * 100)}
                onChange={(e) =>
                  onChangeFx({ ...fxSettings, robotMix: Number(e.target.value) / 100 })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            {/* Frequency Warp Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 font-semibold">Sci-Fi Frequency Warp</span>
                <span className="text-emerald-300 font-extrabold tabular-nums">
                  {Math.round(fxSettings.freqShift)} Hz
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={140}
                step={2}
                value={Math.round(fxSettings.freqShift)}
                onChange={(e) =>
                  onChangeFx({ ...fxSettings, freqShift: Number(e.target.value) })
                }
                className="w-full accent-emerald-400"
              />
            </div>

            {/* Reverb / Echo Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 font-semibold">Hall Reverb &amp; Echo</span>
                <span className="text-fuchsia-300 font-extrabold tabular-nums">
                  {Math.round(fxSettings.reverbMix * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={90}
                step={2}
                value={Math.round(fxSettings.reverbMix * 100)}
                onChange={(e) =>
                  onChangeFx({ ...fxSettings, reverbMix: Number(e.target.value) / 100 })
                }
                className="w-full accent-fuchsia-400"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
