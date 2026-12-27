import React from 'react';

interface PartyVisualizerOverlayProps {
  enabled: boolean;
  audioActive: boolean;
  bands: number[];
  intensity: number;
}

const BAR_GRADIENTS = [
  'from-cyan-400 via-sky-400 to-indigo-500',
  'from-fuchsia-500 via-purple-400 to-cyan-300',
  'from-amber-400 via-rose-500 to-fuchsia-500',
  'from-emerald-400 via-cyan-400 to-sky-500',
];

export const PartyVisualizerOverlay: React.FC<PartyVisualizerOverlayProps> = ({
  enabled,
  audioActive,
  bands,
  intensity,
}) => {
  if (!enabled) return null;

  const clampedIntensity = Math.max(0, Math.min(1, intensity));
  const safeBands = bands.length >= 12 ? bands : new Array(12).fill(0);
  // Mirror 12 bands into 24 symmetric bars for a balanced stage spectrum
  const mirroredBands = [...[...safeBands].reverse(), ...safeBands];

  const bassEnergy =
    safeBands.slice(0, 4).reduce((acc, v) => acc + v, 0) / 4;
  const highEnergy =
    safeBands.slice(8, 12).reduce((acc, v) => acc + v, 0) / 4;

  const glowScale = audioActive ? 1 + clampedIntensity * 0.16 : 0.92;
  const haloScale = audioActive ? 0.95 + bassEnergy * 0.32 : 0.85;
  const upperGlowScale = audioActive ? 0.95 + highEnergy * 0.28 : 0.85;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-[5] overflow-hidden transition-opacity duration-300 ${
        audioActive ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Dynamic top stage aurora wash */}
      <div
        className="absolute -top-20 left-1/2 -translate-x-1/2 w-[125%] h-64 rounded-full blur-3xl transition-transform duration-100 ease-out"
        style={{
          background:
            'radial-gradient(circle, rgba(217,70,239,0.42) 0%, rgba(56,189,248,0.28) 45%, transparent 72%)',
          transform: `translate(-50%, 0) scale(${glowScale})`,
          opacity: audioActive ? 0.45 + clampedIntensity * 0.55 : 0,
        }}
      />

      {/* Side beat aura orbs reacting to bass & treble bands */}
      <div
        className="absolute top-1/3 -left-20 w-56 h-56 rounded-full blur-3xl transition-transform duration-100 ease-out"
        style={{
          background:
            'radial-gradient(circle, rgba(251,191,36,0.42) 0%, rgba(244,63,94,0.22) 55%, transparent 75%)',
          transform: `scale(${haloScale})`,
          opacity: audioActive ? 0.35 + bassEnergy * 0.6 : 0,
        }}
      />
      <div
        className="absolute top-1/3 -right-20 w-56 h-56 rounded-full blur-3xl transition-transform duration-100 ease-out"
        style={{
          background:
            'radial-gradient(circle, rgba(34,211,238,0.42) 0%, rgba(168,85,247,0.22) 55%, transparent 75%)',
          transform: `scale(${upperGlowScale})`,
          opacity: audioActive ? 0.35 + highEnergy * 0.6 : 0,
        }}
      />

      {/* Concentric stage pulse ring behind the mic grid */}
      <div className="absolute top-28 left-1/2 -translate-x-1/2 w-80 h-80 flex items-center justify-center">
        <div
          className="w-60 h-60 rounded-full border border-fuchsia-400/35 shadow-[0_0_45px_rgba(217,70,239,0.25)] transition-transform duration-100 ease-out"
          style={{
            transform: `scale(${0.85 + bassEnergy * 0.45})`,
            opacity: audioActive ? 0.25 + bassEnergy * 0.55 : 0,
          }}
        />
        <div
          className="absolute w-44 h-44 rounded-full border border-amber-300/35 shadow-[0_0_32px_rgba(251,191,36,0.22)] transition-transform duration-100 ease-out"
          style={{
            transform: `scale(${0.88 + clampedIntensity * 0.38})`,
            opacity: audioActive ? 0.25 + clampedIntensity * 0.55 : 0,
          }}
        />
      </div>

      {/* Bottom Frequency Spectrum Bar Overlay above the action footer */}
      <div className="absolute inset-x-0 bottom-14 px-4 flex justify-center">
        <div className="max-w-2xl w-full flex items-end justify-between gap-1 h-20 px-2 pb-1">
          {mirroredBands.map((val, idx) => {
            const norm = audioActive ? Math.max(0.08, Math.min(1, val)) : 0.04;
            const gradient = BAR_GRADIENTS[idx % BAR_GRADIENTS.length];
            return (
              <div
                key={idx}
                className="flex-1 h-full flex items-end justify-center"
              >
                <div
                  className={`w-full max-w-[10px] h-full rounded-t-full bg-gradient-to-t ${gradient} origin-bottom transition-transform duration-75 ease-out shadow-[0_0_12px_rgba(217,70,239,0.35)]`}
                  style={{
                    transform: `scaleY(${norm})`,
                    opacity: audioActive ? 0.45 + norm * 0.5 : 0,
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
