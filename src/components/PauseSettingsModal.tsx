import React from 'react';
import { HardDrive, Monitor, Play, Sliders, Volume2, X } from 'lucide-react';
import { GraphicsSettings } from '../types/game';

interface PauseSettingsModalProps {
  settings: GraphicsSettings;
  onUpdateSettings: (partial: Partial<GraphicsSettings>) => void;
  onOpenDrive: () => void;
  onResume: () => void;
}

export const PauseSettingsModal: React.FC<PauseSettingsModalProps> = ({
  settings,
  onUpdateSettings,
  onOpenDrive,
  onResume,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-xl border border-white/15 bg-stone-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold tracking-wider text-stone-100">
              PAUSED · SYSTEM & GRAPHICS
            </h2>
            <p className="text-xs text-stone-400">Adjust rendering quality, camera FOV, audio, and review controls</p>
          </div>
          <button
            onClick={onResume}
            className="flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-stone-950 transition-colors hover:bg-amber-400"
          >
            <Play className="h-3.5 w-3.5" />
            Resume
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-2">
          {/* Graphics & Audio Settings */}
          <div className="space-y-4">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
              <Monitor className="h-4 w-4" />
              Graphics & Performance
            </h3>

            <div className="space-y-3 rounded-lg border border-white/10 bg-stone-900/80 p-4 text-xs">
              <div>
                <div className="mb-1.5 text-stone-300">Graphics Style</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'low-poly', label: 'Low-Poly' },
                      { id: 'realistic', label: 'Realistic' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => onUpdateSettings({ renderStyle: opt.id })}
                      className={`rounded py-1.5 text-xs font-medium transition-colors ${
                        settings.renderStyle === opt.id
                          ? 'bg-amber-500 text-stone-950'
                          : 'bg-stone-950 text-stone-300 hover:bg-stone-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between">
                <span className="text-stone-200">Dynamic Sun Shadows</span>
                <input
                  type="checkbox"
                  checked={settings.shadows}
                  onChange={(e) => onUpdateSettings({ shadows: e.target.checked })}
                  className="h-4 w-4 accent-amber-500"
                />
              </label>

              <label className="flex items-center justify-between">
                <span className="text-stone-200">Desert Heat Haze Shimmer</span>
                <input
                  type="checkbox"
                  checked={settings.heatHaze}
                  onChange={(e) => onUpdateSettings({ heatHaze: e.target.checked })}
                  className="h-4 w-4 accent-amber-500"
                />
              </label>

              <div>
                <div className="mb-1.5 text-stone-300">Horizon View Distance</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['medium', 'high', 'ultra'] as const).map((level) => (
                    <button
                      key={level}
                      onClick={() => onUpdateSettings({ viewDistance: level })}
                      className={`rounded py-1.5 text-xs font-medium capitalize transition-colors ${
                        settings.viewDistance === level
                          ? 'bg-amber-500 text-stone-950'
                          : 'bg-stone-950 text-stone-300 hover:bg-stone-800'
                      }`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-stone-300">Sand & Dust Particles</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['low', 'medium', 'high'] as const).map((level) => (
                    <button
                      key={level}
                      onClick={() => onUpdateSettings({ particleDensity: level })}
                      className={`rounded py-1.5 text-xs font-medium capitalize transition-colors ${
                        settings.particleDensity === level
                          ? 'bg-amber-500 text-stone-950'
                          : 'bg-stone-950 text-stone-300 hover:bg-stone-800'
                      }`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <h3 className="flex items-center gap-2 pt-1 text-xs font-semibold uppercase tracking-wider text-amber-400">
              <Sliders className="h-4 w-4" />
              Camera & Audio
            </h3>

            <div className="space-y-3 rounded-lg border border-white/10 bg-stone-900/80 p-4 text-xs">
              <div>
                <div className="mb-1 flex justify-between text-stone-300">
                  <span>Field of View</span>
                  <span className="font-mono-num">{settings.fov}°</span>
                </div>
                <input
                  type="range"
                  min={55}
                  max={95}
                  value={settings.fov}
                  onChange={(e) => onUpdateSettings({ fov: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-stone-300">
                  <span>Mouse Sensitivity</span>
                  <span className="font-mono-num">{settings.mouseSensitivity.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.1}
                  value={settings.mouseSensitivity}
                  onChange={(e) => onUpdateSettings({ mouseSensitivity: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-stone-300">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="h-3.5 w-3.5" /> Master Volume
                  </span>
                  <span className="font-mono-num">{Math.round(settings.masterVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.masterVolume}
                  onChange={(e) => onUpdateSettings({ masterVolume: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>
            </div>
          </div>

          {/* Controls Guide */}
          <div className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Controls Reference
            </h3>
            <div className="rounded-lg border border-white/10 bg-stone-900/80 p-4 text-xs">
              <div className="space-y-2.5">
                {[
                  ['W A S D / Arrows', 'Walk / Drive Vehicle'],
                  ['Shift', 'Sprint (On Foot)'],
                  ['Space', 'Jump / Vehicle Brake'],
                  ['Mouse / Drag', 'Aim & Look Around'],
                  ['Left-Click / F', 'Fire Weapon / Melee Strike'],
                  ['Right-Click / Q', 'Activate Deflector Shield'],
                  ['E', 'Pick Object / Load Pickup Basket / Mount Part / Drive'],
                  ['Double-Click', 'Open Store in Hand Bag (Max 12) / Remove from Bag'],
                  ['R', 'Detach Aimed Car Part'],
                  ['G / B', 'Place Anywhere (or Basket) / Store in Hand Bag'],
                  ['V', 'Toggle 1st / 3rd Person Camera'],
                  ['L / H', 'Vehicle Headlights / Horn'],
                  ['1 / 2 / 3', 'Switch Weapons'],
                  ['I / U / M / O', 'Bag / Garage / Map / Google Drive'],
                  ['Esc / P', 'Pause Menu'],
                ].map(([key, action]) => (
                  <div key={key} className="flex items-center justify-between border-b border-white/5 pb-2 last:border-0 last:pb-0">
                    <span className="font-mono-num font-semibold text-amber-300">{key}</span>
                    <span className="text-stone-300">{action}</span>
                  </div>
                ))}
              </div>
            </div>

            <button
              onClick={onOpenDrive}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-sky-400/35 bg-sky-500/15 py-2.5 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/25"
            >
              <HardDrive className="h-3.5 w-3.5 text-sky-300" />
              Google Drive Cloud Saves & Browser
            </button>

            <button
              onClick={onResume}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-stone-900 py-2.5 text-xs font-medium text-stone-200 transition-colors hover:bg-stone-800"
            >
              <X className="h-3.5 w-3.5" />
              Close Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
